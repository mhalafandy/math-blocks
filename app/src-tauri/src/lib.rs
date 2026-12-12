//! MathBlocks desktop shell.
//!
//! Deliberately thin: the application logic lives in the TypeScript core. The Rust side owns
//! things a web view cannot do itself: the named pipe to the Word connector, and (from M4)
//! the SQLite database and file-system access.

mod blocks;
mod connector_install;
mod documents;
mod fonts;
mod library;
mod pipe;
mod shortcuts;
mod updates;

#[tauri::command]
fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // One MathBlocks at a time: a second start (Start menu, Word's add-in, a restart after an update while
        // the old one is still closing) hands over to the running one, which comes to the front; the second
        // exits before it registers anything (two processes would fight over the Word shortcuts).
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            use tauri::Manager;
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(pipe::PipeState::default())
        .manage(connector_install::InstallState::default())
        .manage(library::LibraryState::default())
        .manage(updates::UpdateState::default())
        .invoke_handler(tauri::generate_handler![
            app_version,
            shortcuts::set_word_shortcuts,
            shortcuts::held_word_shortcuts,
            shortcuts::probe_word_shortcuts,
            updates::update_check,
            updates::update_download,
            updates::update_install,
            pipe::connector_send,
            pipe::connector_status,
            connector_install::connector_install_status,
            library::library_list,
            library::library_create_folder,
            library::library_rename_folder,
            library::library_move_folder,
            library::library_delete_folder,
            library::library_save,
            library::library_set_favorite,
            library::library_move_equation,
            library::library_mark_used,
            library::library_delete,
            library::library_duplicate,
            library::library_versions,
            library::library_restore_version,
            library::library_save_draft,
            library::library_load_draft,
            library::library_export,
            library::library_import,
            blocks::blocks_list,
            blocks::blocks_save,
            blocks::blocks_delete,
            blocks::blocks_mark_used,
            blocks::blocks_reorder,
            blocks::blocks_group_save,
            blocks::blocks_group_delete,
            documents::document_read,
            documents::document_write,
            documents::document_open,
            documents::backups_open,
            documents::document_backup,
            documents::export_write,
            documents::system_font,
            documents::connector_log
        ])
        .setup(|app| {
            pipe::start(app.handle().clone());
            connector_install::start(app.handle().clone());
            // The Word shortcuts are registered by the app's main window only (shortcuts::set_word_shortcuts), once
            // it has read Settings; the shell only puts back a keyboard layout a stopped probe left behind.
            shortcuts::restore_layout_after_stop();
            // The math fonts for large operators: installed again for the user if one is missing.
            {
                let handle = app.handle().clone();
                std::thread::spawn(move || fonts::ensure_math_fonts(&handle));
            }
            {
                use tauri::Manager;
                let opened = app
                    .path()
                    .app_data_dir()
                    .map_err(|e| e.to_string())
                    .and_then(|dir| library::open_for_app(&dir));
                match opened {
                    Ok(lib) => *app.state::<library::LibraryState>().0.lock().unwrap() = Some(lib),
                    Err(err) => eprintln!("[library] could not open: {err}"),
                }
            }
            Ok(())
        })
        // Closing the main window quits MathBlocks. The hidden floating editor and Word preview windows would
        // otherwise keep the process alive with no main window: a second start, Word's Open MathBlocks and the
        // Word shortcuts all need it, so nothing could bring the app back (and a downloaded update never installs).
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                use tauri::Manager;
                window.app_handle().exit(0);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running MathBlocks");
}
