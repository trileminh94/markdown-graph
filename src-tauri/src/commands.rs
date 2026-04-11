use std::path::PathBuf;
use tauri::{Manager, State};

use crate::vault::index::{BacklinkEntry, GraphData};
use crate::vault::{FileEntry, TagCount, VaultManager};

#[tauri::command]
pub async fn open_vault(
    path: String,
    state: State<'_, VaultManager>,
    app: tauri::AppHandle,
) -> Result<FileEntry, String> {
    let vault_path = PathBuf::from(path);
    state.open_vault(vault_path, app)
}

#[tauri::command]
pub async fn read_file(
    path: String,
    state: State<'_, VaultManager>,
) -> Result<String, String> {
    state.read_file(PathBuf::from(path))
}

#[tauri::command]
pub async fn write_file(
    path: String,
    content: String,
    state: State<'_, VaultManager>,
) -> Result<(), String> {
    state.write_file(PathBuf::from(path), content)
}

#[tauri::command]
pub async fn get_graph_data(
    state: State<'_, VaultManager>,
) -> Result<GraphData, String> {
    Ok(state.get_graph_data())
}

#[tauri::command]
pub async fn get_backlinks(
    path: String,
    state: State<'_, VaultManager>,
) -> Result<Vec<BacklinkEntry>, String> {
    Ok(state.get_backlinks(PathBuf::from(path)))
}

#[tauri::command]
pub async fn get_all_tags(
    state: State<'_, VaultManager>,
) -> Result<Vec<TagCount>, String> {
    Ok(state.get_all_tags())
}

#[tauri::command]
pub async fn get_file_tree(
    state: State<'_, VaultManager>,
) -> Result<FileEntry, String> {
    state.get_file_tree()
}

#[tauri::command]
pub async fn get_app_data_dir(app: tauri::AppHandle) -> Result<String, String> {
    app.path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| e.to_string())
}
