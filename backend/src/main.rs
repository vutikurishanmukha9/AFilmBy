#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    fs, io,
    io::Write,
    path::Path,
    sync::Mutex,
};
use tauri::{AppHandle, Manager, State};

#[derive(Default)]
struct WorkspaceLock(Mutex<()>);

fn read_optional(path: &Path) -> io::Result<Option<String>> {
    match fs::read_to_string(path) {
        Ok(contents) => Ok(Some(contents)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) if error.kind() == io::ErrorKind::InvalidData => Ok(Some(String::new())),
        Err(error) => Err(error),
    }
}

fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let directory = path.parent().expect("workspace file must have a parent directory");
    let mut staged = tempfile::NamedTempFile::new_in(directory)?;
    staged.write_all(bytes)?;
    staged.as_file().sync_all()?;
    staged.persist(path).map_err(|error| error.error)?;
    Ok(())
}

fn has_workspace_version(json: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(json).is_ok_and(|value| {
        value["version"].as_u64() == Some(1) && value["projects"].is_array()
    })
}

#[tauri::command]
fn load_workspace(app: AppHandle, lock: State<WorkspaceLock>) -> Result<(Option<String>, Option<String>), String> {
    let _guard = lock.0.lock().map_err(|error| error.to_string())?;
    let directory = app.path().app_data_dir().map_err(|error| error.to_string())?;
    let current = read_optional(&directory.join("workspace.json")).map_err(|error| error.to_string())?;
    let backup = read_optional(&directory.join("workspace.backup.json")).map_err(|error| error.to_string())?;
    Ok((current, backup))
}

#[tauri::command]
async fn save_workspace(app: AppHandle, payload: String, preserve_backup: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<WorkspaceLock>();
        let _guard = lock.0.lock().map_err(|error| error.to_string())?;
        if !has_workspace_version(&payload) {
            return Err("The workspace is invalid.".to_string());
        }
        let directory = app.path().app_data_dir().map_err(|error| error.to_string())?;
        fs::create_dir_all(&directory).map_err(|error| error.to_string())?;
        let current = directory.join("workspace.json");
        let previous = read_optional(&current).map_err(|error| error.to_string())?;
        if previous.as_deref() == Some(payload.as_str()) {
            return Ok(());
        }
        if let Some(previous) = previous.filter(|json| !preserve_backup && has_workspace_version(json)) {
            write_atomic(&directory.join("workspace.backup.json"), previous.as_bytes())
                .map_err(|error| error.to_string())?;
        }
        write_atomic(&current, payload.as_bytes()).map_err(|error| error.to_string())
    }).await.map_err(|error| error.to_string())?
}

fn main() {
    tauri::Builder::default()
        .manage(WorkspaceLock::default())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![load_workspace, save_workspace])
        .run(tauri::generate_context!())
        .expect("failed to start A FILM BY");
}
