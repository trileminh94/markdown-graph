mod commands;
mod vault;

use commands::*;
use vault::VaultManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(VaultManager::new())
        .invoke_handler(tauri::generate_handler![
            open_vault,
            read_file,
            write_file,
            get_graph_data,
            get_backlinks,
            get_all_tags,
            get_file_tree,
            get_app_data_dir,
            create_folder,
            rename_file,
            delete_file,
            reveal_in_finder,
            open_in_default_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
