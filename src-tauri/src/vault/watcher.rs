use notify_debouncer_mini::{
    new_debouncer, notify::RecursiveMode, DebounceEventResult, Debouncer,
};
use std::path::PathBuf;
use std::sync::mpsc::Sender;
use std::time::Duration;

pub struct VaultWatcher {
    // Held alive to keep the watcher running; drop = stop watching
    #[allow(dead_code)]
    pub debouncer: Debouncer<notify_debouncer_mini::notify::RecommendedWatcher>,
}

impl VaultWatcher {
    /// Start watching `vault_path` recursively. Changed markdown paths are sent to `tx`.
    pub fn start(vault_path: PathBuf, tx: Sender<Vec<PathBuf>>) -> Result<Self, String> {
        let mut debouncer = new_debouncer(
            Duration::from_millis(300),
            move |result: DebounceEventResult| match result {
                Ok(events) => {
                    let paths: Vec<PathBuf> = events
                        .into_iter()
                        .map(|e| e.path)
                        .filter(|p| {
                            // Pass through .md files, directories, and deleted items
                            // (deleted items won't satisfy is_dir(), so check extension absence too)
                            p.is_dir()
                                || p.extension().is_none()
                                || p.extension()
                                    .and_then(|e| e.to_str())
                                    .map(|e| e == "md")
                                    .unwrap_or(false)
                        })
                        .collect();
                    if !paths.is_empty() {
                        let _ = tx.send(paths);
                    }
                }
                Err(e) => eprintln!("Watch error: {:?}", e),
            },
        )
        .map_err(|e| e.to_string())?;

        debouncer
            .watcher()
            .watch(&vault_path, RecursiveMode::Recursive)
            .map_err(|e| e.to_string())?;

        Ok(VaultWatcher { debouncer })
    }
}
