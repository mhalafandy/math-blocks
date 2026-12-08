//! Reading and writing Word documents chosen by the user in a file dialog (MathType conversion).
//! Restricted to .docx files; the original document is never overwritten by the app.

use std::path::Path;

fn check_docx(path: &str) -> Result<(), String> {
    let ext = Path::new(path).extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "docx" | "docm" => Ok(()),
        "doc" => Err("Old .doc files are not supported. Open the file in Word, save it as .docx (File → Save As), then convert that.".into()),
        _ => Err("Please choose a Word document (.docx)".into()),
    }
}

fn check_export(path: &str) -> Result<(), String> {
    let ext = Path::new(path).extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    match ext.as_str() {
        "svg" | "png" | "tex" | "mml" | "html" | "txt" | "json" | "zip" => Ok(()),
        _ => Err("Exports are saved as .svg, .png, .tex, .mml, .html, .txt, .json or .zip".into()),
    }
}

/// Saves an export (image, LaTeX…) to a path chosen in a save dialog. Body = content, path in `x-path`.
#[tauri::command]
pub fn export_write(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let path = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .map(urlencoding_decode)
        .ok_or("Missing target path")?;
    check_export(&path)?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected file content".into());
    };
    std::fs::write(&path, bytes).map_err(|e| format!("Could not save {path}: {e}"))
}

#[tauri::command]
pub fn document_read(path: String) -> Result<tauri::ipc::Response, String> {
    check_docx(&path)?;
    let bytes = std::fs::read(&path).map_err(|e| format!("Could not read {path}: {e}"))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// The body is the file content; the target path comes in the `x-path` header (URI-encoded).
#[tauri::command]
pub fn document_write(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let path = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .map(urlencoding_decode)
        .ok_or("Missing target path")?;
    check_docx(&path)?;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected file content".into());
    };
    // Write next to the target first, then rename: a failure never leaves a half-written file.
    let tmp = format!("{path}.mathblocks-tmp");
    std::fs::write(&tmp, bytes).map_err(|e| format!("Could not write {path}: {e}"))?;
    std::fs::rename(&tmp, &path).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        if e.kind() == std::io::ErrorKind::PermissionDenied {
            format!("Could not save {path}: the file is open in Word or read-only. Close it and try again.")
        } else {
            format!("Could not save {path}: {e}")
        }
    })
}

/// Opens a document with its default application (Word).
#[tauri::command]
pub fn document_open(path: String) -> Result<(), String> {
    check_docx(&path)?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(not(windows))]
    {
        std::process::Command::new("xdg-open").arg(&path).spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// The automatic document backups folder (%LOCALAPPDATA%\MathBlocks\backups), created if missing.
fn backups_dir() -> Result<std::path::PathBuf, String> {
    let base = std::env::var("LOCALAPPDATA").map_err(|_| "LOCALAPPDATA is not set".to_string())?;
    let dir = Path::new(&base).join("MathBlocks").join("backups");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Opens the folder with the automatic document backups.
#[tauri::command]
pub fn backups_open() -> Result<String, String> {
    let dir = backups_dir()?;
    #[cfg(windows)]
    {
        std::process::Command::new("explorer").arg(&dir).spawn().map_err(|e| e.to_string())?;
    }
    Ok(dir.to_string_lossy().into_owned())
}

/// "2026-12-09 14-05-33": the time a backup was made, as the add-in names its backups.
fn valid_stamp(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 19
        && b.iter().enumerate().all(|(i, c)| match i {
            4 | 7 | 13 | 16 => *c == b'-',
            10 => *c == b' ',
            _ => c.is_ascii_digit(),
        })
}

/// Copies a document into the backups folder before the app changes it on disk (chapter files not open in
/// Word). `stamp` is the local time from the app. Returns the backup's path.
#[tauri::command]
pub fn document_backup(path: String, stamp: String) -> Result<String, String> {
    check_docx(&path)?;
    if !valid_stamp(&stamp) {
        return Err("Invalid backup time".into());
    }
    let p = Path::new(&path);
    let stem = p.file_stem().and_then(|s| s.to_str()).ok_or("Invalid file name")?.to_string();
    let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("docx").to_ascii_lowercase();
    let dir = backups_dir()?;
    let target = dir.join(format!("{stem} {stamp}.{ext}"));
    std::fs::copy(&path, &target).map_err(|e| format!("Could not back up {path}: {e}"))?;
    prune_backups(&dir, &stem, &ext);
    Ok(target.to_string_lossy().into_owned())
}

/// Keeps a document's newest 20 backups and every backup younger than 30 days (as the add-in does).
fn prune_backups(dir: &Path, stem: &str, ext: &str) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    let prefix = format!("{stem} ");
    let suffix = format!(".{ext}");
    let mut files: Vec<(std::time::SystemTime, std::path::PathBuf)> = entries
        .filter_map(|e| e.ok())
        .filter(|e| {
            let n = e.file_name().to_string_lossy().into_owned();
            n.len() == prefix.len() + 19 + suffix.len() && n.starts_with(&prefix) && n.ends_with(&suffix) && valid_stamp(&n[prefix.len()..prefix.len() + 19])
        })
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let month = std::time::Duration::from_secs(30 * 24 * 3600);
    for (i, (time, path)) in files.iter().enumerate() {
        let young = time.elapsed().map(|d| d < month).unwrap_or(true);
        if i >= 20 && !young {
            let _ = std::fs::remove_file(path);
        }
    }
}

fn urlencoding_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            let hex = |c: u8| (c as char).to_digit(16);
            if let (Some(h), Some(l)) = (hex(b[i + 1]), hex(b[i + 2])) {
                out.push((h * 16 + l) as u8);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports() {
        assert!(check_export("C:\\x\\eq.SVG").is_ok());
        assert!(check_export("C:\\x\\eq.exe").is_err());
    }

    #[test]
    fn only_docx() {
        assert!(check_docx("C:\\a\\Thesis.DOCX").is_ok());
        assert!(check_docx("C:\\a\\old.doc").unwrap_err().contains("Save As"));
        assert!(check_docx("C:\\Windows\\system.ini").is_err());
    }

    #[test]
    fn backup_stamps() {
        assert!(valid_stamp("2026-12-09 14-05-33"));
        assert!(!valid_stamp("2026-12-09 14:05:33"));
        assert!(!valid_stamp("../../x"));
    }

    #[test]
    fn decodes_paths() {
        assert_eq!(urlencoding_decode("C%3A%5CUsers%5CM.H.%20Al-Afandy%5Cd%C3%A9j%C3%A0.docx"), "C:\\Users\\M.H. Al-Afandy\\déjà.docx");
    }
}

/// Fonts the typesetting engine may read from Windows (Classic style: MathType's own fonts).
const SYSTEM_FONTS: &[&str] = &["times.ttf", "timesi.ttf", "timesbd.ttf", "timesbi.ttf", "symbol.ttf", "mtextra.ttf"];

/// Bytes of a system font by file name (whitelisted), from the Windows or per-user font folder.
#[tauri::command]
pub fn system_font(name: String) -> Result<tauri::ipc::Response, String> {
    let lower = name.to_ascii_lowercase();
    if !SYSTEM_FONTS.contains(&lower.as_str()) {
        return Err(format!("Font {name} is not available to MathBlocks"));
    }
    let mut dirs: Vec<std::path::PathBuf> = Vec::new();
    if let Ok(w) = std::env::var("WINDIR") {
        dirs.push(Path::new(&w).join("Fonts"));
    }
    if let Ok(l) = std::env::var("LOCALAPPDATA") {
        dirs.push(Path::new(&l).join("Microsoft").join("Windows").join("Fonts"));
    }
    dirs.push("/usr/share/fonts/truetype/msttcorefonts".into());
    for d in dirs {
        let Ok(entries) = std::fs::read_dir(&d) else { continue };
        for e in entries.flatten() {
            if e.file_name().to_string_lossy().to_ascii_lowercase() == lower {
                let bytes = std::fs::read(e.path()).map_err(|err| err.to_string())?;
                return Ok(tauri::ipc::Response::new(bytes));
            }
        }
    }
    Err(format!("Font {name} is not installed"))
}

/// Report a problem: the Word add-in's log (the last 2 MB), empty when there is none.
#[tauri::command]
pub fn connector_log() -> Result<String, String> {
    let Some(base) = std::env::var_os("LOCALAPPDATA") else { return Ok(String::new()) };
    let path = Path::new(&base).join("MathBlocks").join("connector.log");
    let Ok(bytes) = std::fs::read(&path) else { return Ok(String::new()) };
    let start = bytes.len().saturating_sub(2 * 1024 * 1024);
    Ok(String::from_utf8_lossy(&bytes[start..]).into_owned())
}
