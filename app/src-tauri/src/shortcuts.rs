//! Keyboard shortcuts that work inside Word. Registered system-wide, they act only while Word is the active
//! window; the main window receives `shortcut://<name>`.
//!
//! Convention (0.1.170): at most two held modifiers, Ctrl+Alt, and a key under the right hand (Y U I O P H J K L
//! N M ; ' , . / [ ] \), only for the most frequent commands. No Alt+Shift or Ctrl+Shift base (they switch the
//! Windows input language) and no function keys. The app sends the set from Settings (`set_word_shortcuts`);
//! the defaults below apply until it does.

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// (name, keys): the default set. Checked against Word's own assignments by the self-test.
pub const DEFAULTS: &[(&str, &str)] = &[
    ("inline", "Ctrl+Alt+J"),     // new inline equation at the cursor
    ("display", "Ctrl+Alt+;"),    // new display equation at the cursor
    ("latex", "Ctrl+Alt+'"),      // Toggle LaTeX
    ("edit", "Ctrl+Alt+["),       // edit (Ctrl+Alt+K is Word's AutoFormat) the equation at the cursor (or a new one) in the floating editor
    ("reference", "Ctrl+Alt+,"),  // insert a reference to a numbered equation
    ("number", "Ctrl+Alt+/"),     // number / un-number the equation at the cursor
];

#[cfg(windows)]
fn word_is_active() -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetForegroundWindow};
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return false;
        }
        let mut buf = [0u16; 64];
        let n = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
        // Word's main window class.
        n > 0 && String::from_utf16_lossy(&buf[..n as usize]) == "OpusApp"
    }
}

#[cfg(not(windows))]
fn word_is_active() -> bool {
    false
}

/// The key of a shortcut's last part: a letter, a digit or one of ; ' , . / [ ] \ - =.
fn key_code(k: &str) -> Option<Code> {
    let up = k.to_ascii_uppercase();
    Some(match up.as_str() {
        "A" => Code::KeyA, "B" => Code::KeyB, "C" => Code::KeyC, "D" => Code::KeyD, "E" => Code::KeyE,
        "F" => Code::KeyF, "G" => Code::KeyG, "H" => Code::KeyH, "I" => Code::KeyI, "J" => Code::KeyJ,
        "K" => Code::KeyK, "L" => Code::KeyL, "M" => Code::KeyM, "N" => Code::KeyN, "O" => Code::KeyO,
        "P" => Code::KeyP, "Q" => Code::KeyQ, "R" => Code::KeyR, "S" => Code::KeyS, "T" => Code::KeyT,
        "U" => Code::KeyU, "V" => Code::KeyV, "W" => Code::KeyW, "X" => Code::KeyX, "Y" => Code::KeyY,
        "Z" => Code::KeyZ,
        "0" => Code::Digit0, "1" => Code::Digit1, "2" => Code::Digit2, "3" => Code::Digit3, "4" => Code::Digit4,
        "5" => Code::Digit5, "6" => Code::Digit6, "7" => Code::Digit7, "8" => Code::Digit8, "9" => Code::Digit9,
        ";" => Code::Semicolon, "'" => Code::Quote, "," => Code::Comma, "." => Code::Period, "/" => Code::Slash,
        "[" => Code::BracketLeft, "]" => Code::BracketRight, "\\" => Code::Backslash, "-" => Code::Minus,
        "=" => Code::Equal,
        _ => return None,
    })
}

/// "Ctrl+Alt+J" → the shortcut; None when it does not follow the convention (two modifiers at most, no Shift
/// base, a key from the table).
pub fn parse(keys: &str) -> Option<Shortcut> {
    let parts: Vec<&str> = keys.split('+').map(|p| p.trim()).collect();
    // "Ctrl+Alt++" is not allowed; the last part is the key ("Ctrl+Alt+," keeps its comma).
    let (key, mods) = parts.split_last()?;
    let mut m = Modifiers::empty();
    for p in mods {
        match p.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => m |= Modifiers::CONTROL,
            "alt" => m |= Modifiers::ALT,
            "shift" => m |= Modifiers::SHIFT,
            _ => return None,
        }
    }
    let count = [Modifiers::CONTROL, Modifiers::ALT, Modifiers::SHIFT].iter().filter(|x| m.contains(**x)).count();
    if count == 0 || count > 2 || m.contains(Modifiers::SHIFT) {
        return None;
    }
    Some(Shortcut::new(Some(m), key_code(key)?))
}

/// While the self-test probes the shortcuts: the names that fired (nothing is run).
static PROBE: std::sync::Mutex<Option<Vec<String>>> = std::sync::Mutex::new(None);

fn register_one(app: &AppHandle, name: &str, keys: &str) -> Result<(), String> {
    let shortcut = parse(keys).ok_or_else(|| format!("{name}: \"{keys}\" is not a Ctrl+Alt (or Ctrl / Alt) + key shortcut"))?;
    let name = name.to_string();
    let label = name.clone();
    app.global_shortcut()
        .on_shortcut(shortcut, move |app, _s, event| {
            if event.state() != ShortcutState::Pressed {
                return;
            }
            if let Ok(mut p) = PROBE.lock() {
                if let Some(hits) = p.as_mut() {
                    hits.push(name.clone());
                    return;
                }
            }
            if !word_is_active() {
                return;
            }
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.emit(&format!("shortcut://{name}"), ());
            }
        })
        .map_err(|e| format!("{label}: {keys} could not be registered ({e})"))
}

/// The shortcuts this process holds: name → (keys, shortcut). The one place that knows what is registered.
static HELD: std::sync::Mutex<Vec<(String, String, Shortcut)>> = std::sync::Mutex::new(Vec::new());

/// Why a shortcut could not be registered, for the app (it shows which key and, when another program holds it,
/// offers Retry). `taken` is true when Windows says the keys are already in use by another program.
#[derive(serde::Serialize, Clone)]
pub struct ShortcutFailure {
    name: String,
    keys: String,
    taken: bool,
    detail: String,
}

/// The set from Settings, registered by this process only: the same set again changes nothing; otherwise each
/// shortcut no longer wanted is released and each new one registered. Returns the ones that failed.
#[tauri::command]
pub fn set_word_shortcuts(app: AppHandle, shortcuts: Vec<(String, String)>) -> Vec<ShortcutFailure> {
    let wanted: Vec<(String, String)> = shortcuts.into_iter().filter(|(_, k)| !k.trim().is_empty()).collect();
    let Ok(mut held) = HELD.lock() else { return Vec::new() };
    if held.len() == wanted.len() && held.iter().all(|(n, k, _)| wanted.iter().any(|(wn, wk)| wn == n && wk == k)) {
        return Vec::new(); // already registered exactly so
    }
    // Release the ones that go or change (each on its own: one failure does not leave the others held).
    let gs = app.global_shortcut();
    held.retain(|(n, k, s)| {
        let keep = wanted.iter().any(|(wn, wk)| wn == n && wk == k);
        if !keep {
            if let Err(e) = gs.unregister(*s) {
                eprintln!("[shortcuts] releasing {k} ({n}): {e}");
            }
        }
        keep
    });
    let mut failed = Vec::new();
    for (name, keys) in wanted {
        if held.iter().any(|(n, k, _)| *n == name && *k == keys) {
            continue;
        }
        let Some(shortcut) = parse(&keys) else {
            failed.push(ShortcutFailure { name, keys: keys.clone(), taken: false, detail: format!("\"{keys}\" is not a Ctrl+Alt + key shortcut") });
            continue;
        };
        let mut result = register_one(&app, &name, &keys);
        if result.is_err() {
            // Held by this process from before (a registration Windows kept): released once, then registered again.
            let _ = gs.unregister(shortcut);
            result = register_one(&app, &name, &keys);
        }
        match result {
            Ok(()) => held.push((name, keys, shortcut)),
            Err(e) => {
                let taken = e.contains("already registered");
                eprintln!("[shortcuts] {e}");
                failed.push(ShortcutFailure { name, keys, taken, detail: e });
            }
        }
    }
    failed
}

/// Self-test: the shortcuts this process holds (name, keys), each once.
#[tauri::command]
pub fn held_word_shortcuts() -> Vec<(String, String)> {
    HELD.lock().map(|h| h.iter().map(|(n, k, _)| (n.clone(), k.clone())).collect()).unwrap_or_default()
}

/// One shortcut pressed during the probe.
#[derive(serde::Serialize)]
pub struct ProbeHit {
    name: String,
    keys: String,
    fired: bool,
    /// How long it took to arrive, or why it may not have (keys Windows refused, a modifier already down).
    detail: String,
}

#[derive(serde::Serialize)]
pub struct ProbeResult {
    /// The keyboard layout Word had while the keys were pressed (e.g. "0401" Arabic), as Windows reports it.
    layout: String,
    hits: Vec<ProbeHit>,
}

/// Physical key (scan code, set 1) of a shortcut's key, as a keyboard sends it: the layout then decides which
/// virtual key it is, as when the user presses it.
fn scan_code(k: &str) -> Option<u16> {
    let up = k.to_ascii_uppercase();
    let row = |s: &str, first: u16| s.find(up.as_str()).map(|i| first + i as u16);
    if up.len() != 1 {
        return None;
    }
    row("QWERTYUIOP", 0x10)
        .or_else(|| row("ASDFGHJKL", 0x1E))
        .or_else(|| row("ZXCVBNM", 0x2C))
        .or_else(|| row("123456789", 0x02))
        .or(match up.as_str() {
            "0" => Some(0x0B),
            "-" => Some(0x0C),
            "=" => Some(0x0D),
            "[" => Some(0x1A),
            "]" => Some(0x1B),
            ";" => Some(0x27),
            "'" => Some(0x28),
            "\\" => Some(0x2B),
            "," => Some(0x33),
            "." => Some(0x34),
            "/" => Some(0x35),
            _ => None,
        })
}

/// Left/right modifier keys the probe checks before pressing: (virtual key, name, extended key).
const SIDE_MODIFIERS: [(u16, &str, bool); 8] = [
    (0xA0, "Shift", false),
    (0xA1, "Shift", false),
    (0xA2, "Ctrl", false),
    (0xA3, "Ctrl", true),
    (0xA4, "Alt", false),
    (0xA5, "Alt", true),
    (0x5B, "Win", true),
    (0x5C, "Win", true),
];

/// Key events that let go of modifiers already down (`down`: virtual keys from `SIDE_MODIFIERS`), as
/// (virtual key, key up, extended). An Alt or Win let go on its own opens Word's key tips or the Start menu, so an
/// unassigned key (0xE8) is pressed first, as Windows itself does.
fn release_events(down: &[u16]) -> Vec<(u16, bool, bool)> {
    let mut ev = Vec::new();
    if down.iter().any(|vk| matches!(vk, 0xA4 | 0xA5 | 0x5B | 0x5C)) {
        ev.push((0xE8, false, false));
        ev.push((0xE8, true, false));
    }
    for vk in down {
        if let Some((_, _, ext)) = SIDE_MODIFIERS.iter().find(|(v, _, _)| v == vk) {
            ev.push((*vk, true, *ext));
        }
    }
    ev
}

#[cfg(windows)]
fn probe_blocking(shortcuts: Vec<(String, String)>, layout: String) -> Result<ProbeResult, String> {
    use std::{thread::sleep, time::Duration};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::*;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
    unsafe {
        let word = FindWindowW(wide("OpusApp").as_ptr(), std::ptr::null());
        if word.is_null() {
            return Err("Word's window was not found".into());
        }
        let before_fg = GetForegroundWindow();
        // Windows lets a background process take the foreground only while attached to the input of the window
        // in front (0.1.172: "Word could not be brought to the front" with the current layout). Tried 3 times.
        for _ in 0..3 {
            if GetForegroundWindow() == word {
                break;
            }
            let fg = GetForegroundWindow();
            let fg_thread = if fg.is_null() { 0 } else { GetWindowThreadProcessId(fg, std::ptr::null_mut()) };
            let me = windows_sys::Win32::System::Threading::GetCurrentThreadId();
            let attached = fg_thread != 0 && fg_thread != me && windows_sys::Win32::System::Threading::AttachThreadInput(me, fg_thread, 1) != 0;
            ShowWindow(word, SW_SHOW);
            BringWindowToTop(word);
            SetForegroundWindow(word);
            if attached {
                windows_sys::Win32::System::Threading::AttachThreadInput(me, fg_thread, 0);
            }
            sleep(Duration::from_millis(400));
        }
        if GetForegroundWindow() != word {
            return Err("Word could not be brought to the front".into());
        }
        let thread = GetWindowThreadProcessId(word, std::ptr::null_mut());
        let before_hkl = GetKeyboardLayout(thread);
        let mut loaded = std::ptr::null_mut();
        let mut unload = false;
        if !layout.is_empty() {
            let n = GetKeyboardLayoutList(0, std::ptr::null_mut());
            let mut list = vec![std::ptr::null_mut(); n.max(0) as usize];
            GetKeyboardLayoutList(n, list.as_mut_ptr());
            loaded = LoadKeyboardLayoutW(wide(&layout).as_ptr(), KLF_NOTELLSHELL);
            if loaded.is_null() {
                return Err(format!("keyboard layout {layout} could not be loaded"));
            }
            unload = !list.contains(&loaded);
            // If the app or Word stops before the layout is put back, the next start restores it (as with the
            // pagination flag).
            write_layout_flag(before_hkl as usize, loaded as usize, unload);
            PostMessageW(word, WM_INPUTLANGCHANGEREQUEST, 0, loaded as isize);
            sleep(Duration::from_millis(500));
        }
        let now = GetKeyboardLayout(thread);
        let active = format!("{:04X}", (now as usize) & 0xFFFF);
        let key = |sc: u16, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: 0, wScan: sc, dwFlags: KEYEVENTF_SCANCODE | if up { KEYEVENTF_KEYUP } else { 0 }, time: 0, dwExtraInfo: 0 } },
        };
        *PROBE.lock().map_err(|e| e.to_string())? = Some(Vec::new());
        let mut hits = Vec::new();
        for (name, keys) in shortcuts {
            let parts: Vec<&str> = keys.split('+').map(|p| p.trim()).collect();
            let Some((k, mods)) = parts.split_last() else { continue };
            let Some(sc) = scan_code(k) else {
                hits.push(ProbeHit { name, keys, fired: false, detail: "no physical key for it".into() });
                continue;
            };
            // A modifier already down (Shift, Win, or a Ctrl/Alt left pressed: 0.1.183 runs) makes Windows see
            // other keys, so it is let go first and reported.
            let is_down = |vk: u16| (GetAsyncKeyState(vk as i32) as u16 & 0x8000) != 0;
            let down_vks: Vec<u16> = SIDE_MODIFIERS.iter().map(|(vk, _, _)| *vk).filter(|vk| is_down(*vk)).collect();
            let mut down: Vec<&str> = Vec::new();
            for vk in &down_vks {
                let n = SIDE_MODIFIERS.iter().find(|(v, _, _)| v == vk).map(|(_, n, _)| *n).unwrap_or("?");
                if !down.contains(&n) {
                    down.push(n);
                }
            }
            let mut still_down = false;
            if !down_vks.is_empty() {
                let rel: Vec<INPUT> = release_events(&down_vks)
                    .into_iter()
                    .map(|(vk, up, ext)| INPUT {
                        r#type: INPUT_KEYBOARD,
                        Anonymous: INPUT_0 {
                            ki: KEYBDINPUT {
                                wVk: vk,
                                wScan: 0,
                                dwFlags: (if up { KEYEVENTF_KEYUP } else { 0 }) | (if ext { KEYEVENTF_EXTENDEDKEY } else { 0 }),
                                time: 0,
                                dwExtraInfo: 0,
                            },
                        },
                    })
                    .collect();
                SendInput(rel.len() as u32, rel.as_ptr(), std::mem::size_of::<INPUT>() as i32);
                sleep(Duration::from_millis(100));
                still_down = down_vks.iter().any(|vk| is_down(*vk));
            }
            let mut seq = Vec::new();
            let mods: Vec<u16> = mods
                .iter()
                .filter_map(|m| match m.to_ascii_lowercase().as_str() {
                    "ctrl" | "control" => Some(0x1D),
                    "alt" => Some(0x38),
                    _ => None,
                })
                .collect();
            for m in &mods {
                seq.push(key(*m, false));
            }
            seq.push(key(sc, false));
            seq.push(key(sc, true));
            for m in mods.iter().rev() {
                seq.push(key(*m, true));
            }
            let sent = SendInput(seq.len() as u32, seq.as_ptr(), std::mem::size_of::<INPUT>() as i32);
            let refused = if sent as usize != seq.len() { Some(windows_sys::Win32::Foundation::GetLastError()) } else { None };
            // Up to 1.5 s: the hotkey reaches the app's event loop, which may be busy (0.1.182 waited 300 ms).
            let clock = std::time::Instant::now();
            let mut fired = false;
            while clock.elapsed() < Duration::from_millis(1500) {
                sleep(Duration::from_millis(50));
                fired = PROBE.lock().map(|mut p| p.as_mut().map(|v| std::mem::take(v).contains(&name)).unwrap_or(false)).unwrap_or(false);
                if fired || refused.is_some() {
                    break;
                }
            }
            let mut detail = if fired { format!("{} ms", clock.elapsed().as_millis()) } else { "nothing within 1.5 s".to_string() };
            if let Some(e) = refused {
                detail = format!("Windows took {sent} of {} key events (error {e})", seq.len());
            }
            if !down.is_empty() {
                let what = if still_down { "could not be let go" } else { "let go first" };
                detail.push_str(&format!("; already down: {} ({what})", down.join("+")));
            }
            hits.push(ProbeHit { name, keys, fired, detail });
        }
        *PROBE.lock().map_err(|e| e.to_string())? = None;
        if !layout.is_empty() {
            PostMessageW(word, WM_INPUTLANGCHANGEREQUEST, 0, before_hkl as isize);
            sleep(Duration::from_millis(400));
            if unload {
                UnloadKeyboardLayout(loaded);
            }
            clear_layout_flag();
        }
        if !before_fg.is_null() {
            SetForegroundWindow(before_fg);
        }
        Ok(ProbeResult { layout: active, hits })
    }
}

/// The flag file of a layout switch in progress: "before loaded unload" (hex handles).
fn layout_flag() -> Option<std::path::PathBuf> {
    std::env::var_os("LOCALAPPDATA").map(|b| std::path::Path::new(&b).join("MathBlocks").join("layout-probe.flag"))
}

#[cfg(windows)]
fn write_layout_flag(before: usize, loaded: usize, unload: bool) {
    if let Some(f) = layout_flag() {
        let _ = std::fs::create_dir_all(f.parent().unwrap());
        let _ = std::fs::write(f, format!("{before:x} {loaded:x} {}", unload as u8));
    }
}

#[cfg(windows)]
fn clear_layout_flag() {
    if let Some(f) = layout_flag() {
        let _ = std::fs::remove_file(f);
    }
}

/// At start: a layout switch the self-test did not finish (the app or Word stopped) is put back: Word's windows
/// get the layout they had, and a layout the probe loaded is unloaded.
#[cfg(windows)]
pub fn restore_layout_after_stop() {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::UnloadKeyboardLayout;
    use windows_sys::Win32::UI::WindowsAndMessaging::*;
    let Some(f) = layout_flag() else { return };
    let Ok(text) = std::fs::read_to_string(&f) else { return };
    let parts: Vec<usize> = text.split_whitespace().filter_map(|x| usize::from_str_radix(x, 16).ok()).collect();
    if let [before, loaded, unload] = parts[..] {
        unsafe {
            let word = FindWindowW("OpusApp\0".encode_utf16().collect::<Vec<u16>>().as_ptr(), std::ptr::null());
            if !word.is_null() {
                PostMessageW(word, WM_INPUTLANGCHANGEREQUEST, 0, before as isize);
            }
            if unload == 1 {
                std::thread::sleep(std::time::Duration::from_millis(300));
                UnloadKeyboardLayout(loaded as _);
            }
        }
        eprintln!("[shortcuts] keyboard layout put back after an interrupted self-test");
    }
    let _ = std::fs::remove_file(f);
}

#[cfg(not(windows))]
pub fn restore_layout_after_stop() {
    let _ = layout_flag();
}

#[cfg(not(windows))]
fn probe_blocking(_shortcuts: Vec<(String, String)>, _layout: String) -> Result<ProbeResult, String> {
    Err("only on Windows".into())
}

/// Self-test: presses each shortcut in Word (by physical key, with `layout` active in Word, e.g. "00000401"
/// Arabic (101); empty: the current one) and reports which fired. Nothing is run; the layout is put back.
#[tauri::command]
pub async fn probe_word_shortcuts(shortcuts: Vec<(String, String)>, layout: String) -> Result<ProbeResult, String> {
    tauri::async_runtime::spawn_blocking(move || probe_blocking(shortcuts, layout)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_the_convention() {
        assert!(parse("Ctrl+Alt+J").is_some());
        assert!(parse("Ctrl+Alt+,").is_some());
        assert!(parse("Ctrl+Alt+;").is_some());
        assert!(parse("Ctrl+Shift+J").is_none());
        assert!(parse("Alt+Shift+J").is_none());
        assert!(parse("Ctrl+Alt+Shift+L").is_none());
        assert!(parse("Ctrl+Alt+F5").is_none());
        for (_, k) in DEFAULTS {
            assert!(parse(k).is_some(), "{k}");
            assert!(scan_code(k.rsplit('+').next().unwrap()).is_some(), "{k}");
        }
        assert_eq!(scan_code(";"), Some(0x27));
        assert_eq!(scan_code("J"), Some(0x24));
        assert_eq!(scan_code("["), Some(0x1A));
        assert_eq!(scan_code("0"), Some(0x0B));
    }

    #[test]
    fn lets_go_of_modifiers_already_down() {
        assert!(release_events(&[]).is_empty());
        // Ctrl alone: just its key up (right Ctrl is an extended key).
        assert_eq!(release_events(&[0xA2]), vec![(0xA2, true, false)]);
        assert_eq!(release_events(&[0xA3]), vec![(0xA3, true, true)]);
        // Alt or Win: an unassigned key first, so no key tips or Start menu.
        assert_eq!(release_events(&[0xA2, 0xA4]), vec![(0xE8, false, false), (0xE8, true, false), (0xA2, true, false), (0xA4, true, false)]);
        assert_eq!(release_events(&[0x5B])[..2], [(0xE8, false, false), (0xE8, true, false)]);
    }
}
