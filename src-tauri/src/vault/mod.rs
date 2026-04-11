pub mod index;
pub mod indexer;
pub mod watcher;

use index::{BacklinkEntry, GraphData, VaultIndex};
use indexer::index_file;
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;
use tauri::{AppHandle, Emitter};

pub type SharedIndex = Arc<Mutex<VaultIndex>>;
pub type InFlightWrites = Arc<Mutex<HashSet<PathBuf>>>;

#[derive(serde::Serialize, serde::Deserialize, Clone, Debug)]
pub struct FileEntry {
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub children: Vec<FileEntry>,
}

pub struct VaultManager {
    pub index: SharedIndex,
    pub in_flight: InFlightWrites,
    pub vault_path: Mutex<Option<PathBuf>>,
}

impl VaultManager {
    pub fn new() -> Self {
        VaultManager {
            index: Arc::new(Mutex::new(VaultIndex::new())),
            in_flight: Arc::new(Mutex::new(HashSet::new())),
            vault_path: Mutex::new(None),
        }
    }

    /// Open a vault directory: walk all .md files, index them, start file watcher.
    pub fn open_vault(&self, vault_path: PathBuf, app: AppHandle) -> Result<FileEntry, String> {
        // Store vault path for later use
        {
            let mut vp = self.vault_path.lock().unwrap();
            *vp = Some(vault_path.clone());
        }

        // Reset index
        {
            let mut idx = self.index.lock().unwrap();
            *idx = VaultIndex::new();
        }

        // Walk and index all .md files
        let md_files = walk_md_files(&vault_path)?;
        {
            let mut idx = self.index.lock().unwrap();
            for path in &md_files {
                if let Ok(content) = fs::read_to_string(path) {
                    let node = index_file(path, &content);
                    idx.insert(node);
                }
            }
            idx.recompute();
        }

        // Start file watcher in background thread
        let index_clone = Arc::clone(&self.index);
        let in_flight_clone = Arc::clone(&self.in_flight);
        let vault_path_clone = vault_path.clone();
        let app_clone = app.clone();

        thread::spawn(move || {
            let (tx, rx) = std::sync::mpsc::channel();
            // VaultWatcher::start already calls watcher().watch() internally
            let _watcher_holder = match watcher::VaultWatcher::start(vault_path_clone, tx) {
                Ok(w) => w,
                Err(e) => {
                    eprintln!("Failed to start watcher: {}", e);
                    return;
                }
            };

            for changed_paths in rx {
                let mut tree_changed = false;

                for path in changed_paths {
                    // Skip app-originated writes
                    {
                        let mut in_flight = in_flight_clone.lock().unwrap();
                        if in_flight.remove(&path) {
                            continue;
                        }
                    }

                    let is_md = path
                        .extension()
                        .and_then(|e| e.to_str())
                        .map(|e| e == "md")
                        .unwrap_or(false);

                    if is_md {
                        let node = if path.exists() {
                            fs::read_to_string(&path)
                                .ok()
                                .map(|content| index_file(&path, &content))
                        } else {
                            None
                        };

                        {
                            let mut idx = index_clone.lock().unwrap();
                            match node {
                                Some(n) => idx.insert(n),
                                None => idx.remove(&path),
                            }
                            idx.recompute();
                        }

                        let _ = app_clone.emit("file-indexed", path.to_string_lossy().to_string());
                        tree_changed = true;
                    } else {
                        // Directory renamed, created, or deleted
                        tree_changed = true;
                    }
                }

                if tree_changed {
                    let _ = app_clone.emit("file-tree-changed", ());
                }
            }
        });

        // Build and return the file tree
        build_file_tree(&vault_path)
    }

    pub fn read_file(&self, path: PathBuf) -> Result<String, String> {
        fs::read_to_string(&path).map_err(|e| e.to_string())
    }

    pub fn write_file(&self, path: PathBuf, content: String) -> Result<(), String> {
        // Mark as in-flight so watcher skips this change
        {
            let mut in_flight = self.in_flight.lock().unwrap();
            in_flight.insert(path.clone());
        }

        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&path, &content).map_err(|e| e.to_string())?;

        // Re-index the file after writing
        let node = index_file(&path, &content);
        {
            let mut idx = self.index.lock().unwrap();
            idx.insert(node);
            idx.recompute();
        }

        Ok(())
    }

    pub fn get_graph_data(&self) -> GraphData {
        let idx = self.index.lock().unwrap();
        idx.to_graph_data()
    }

    pub fn get_backlinks(&self, path: PathBuf) -> Vec<BacklinkEntry> {
        let idx = self.index.lock().unwrap();
        idx.get_backlinks(&path)
    }

    pub fn get_all_tags(&self) -> Vec<TagCount> {
        let idx = self.index.lock().unwrap();
        idx.tags
            .iter()
            .map(|(tag, paths)| TagCount {
                tag: tag.clone(),
                count: paths.len(),
            })
            .collect()
    }

    pub fn rename_file(&self, old_path: PathBuf, new_path: PathBuf) -> Result<(), String> {
        if let Some(parent) = new_path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::rename(&old_path, &new_path).map_err(|e| e.to_string())?;

        // Eagerly update the index so the UI is consistent before the watcher fires
        {
            let mut idx = self.index.lock().unwrap();
            idx.remove(&old_path);
            if new_path.extension().and_then(|e| e.to_str()) == Some("md") {
                if let Ok(content) = fs::read_to_string(&new_path) {
                    let node = index_file(&new_path, &content);
                    idx.insert(node);
                }
            }
            idx.recompute();
        }

        Ok(())
    }

    pub fn delete_file(&self, path: PathBuf) -> Result<(), String> {
        let is_dir = path.is_dir();

        if is_dir {
            fs::remove_dir_all(&path).map_err(|e| e.to_string())?;
            let mut idx = self.index.lock().unwrap();
            let to_remove: Vec<PathBuf> = idx
                .nodes
                .keys()
                .filter(|p| p.starts_with(&path))
                .cloned()
                .collect();
            for p in to_remove {
                idx.nodes.remove(&p);
            }
            idx.recompute();
        } else {
            fs::remove_file(&path).map_err(|e| e.to_string())?;
            let mut idx = self.index.lock().unwrap();
            idx.remove(&path);
            idx.recompute();
        }

        Ok(())
    }

    /// Rebuild and return the file tree for the current vault (no re-indexing).
    pub fn get_file_tree(&self) -> Result<FileEntry, String> {
        let vp = self.vault_path.lock().unwrap();
        match vp.as_ref() {
            Some(path) => build_file_tree(path),
            None => Err("No vault open".to_string()),
        }
    }
}

#[derive(serde::Serialize, serde::Deserialize)]
pub struct TagCount {
    pub tag: String,
    pub count: usize,
}

fn walk_md_files(dir: &PathBuf) -> Result<Vec<PathBuf>, String> {
    let mut files = Vec::new();
    walk_dir(dir, &mut files)?;
    Ok(files)
}

fn walk_dir(dir: &PathBuf, files: &mut Vec<PathBuf>) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    for entry in entries {
        let entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path();
        // Skip hidden directories
        if path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.starts_with('.'))
            .unwrap_or(false)
        {
            continue;
        }
        if path.is_dir() {
            walk_dir(&path, files)?;
        } else if path.extension().and_then(|e| e.to_str()) == Some("md") {
            files.push(path);
        }
    }
    Ok(())
}

fn build_file_tree(dir: &PathBuf) -> Result<FileEntry, String> {
    let name = dir
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("/")
        .to_string();

    let mut children = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        let mut entry_list: Vec<_> = entries.filter_map(|e| e.ok()).collect();
        entry_list.sort_by(|a, b| {
            let a_is_dir = a.path().is_dir();
            let b_is_dir = b.path().is_dir();
            // Dirs first, then alphabetical
            b_is_dir
                .cmp(&a_is_dir)
                .then(a.file_name().cmp(&b.file_name()))
        });

        for entry in entry_list {
            let path = entry.path();
            let entry_name = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_string();

            // Skip hidden files/dirs
            if entry_name.starts_with('.') {
                continue;
            }

            if path.is_dir() {
                if let Ok(child) = build_file_tree(&path) {
                    children.push(child);
                }
            } else if path.extension().and_then(|e| e.to_str()) == Some("md") {
                children.push(FileEntry {
                    path: path.to_string_lossy().to_string(),
                    name: entry_name,
                    is_dir: false,
                    children: Vec::new(),
                });
            }
        }
    }

    Ok(FileEntry {
        path: dir.to_string_lossy().to_string(),
        name,
        is_dir: true,
        children,
    })
}
