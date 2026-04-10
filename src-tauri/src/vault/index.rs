use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;

use super::indexer::FileNode;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultIndex {
    /// All indexed file nodes, keyed by absolute path
    pub nodes: HashMap<PathBuf, FileNode>,
    /// Backlinks: for each file, which files link TO it
    pub backlinks: HashMap<PathBuf, Vec<PathBuf>>,
    /// Tag index: tag name → list of file paths with that tag
    pub tags: HashMap<String, Vec<PathBuf>>,
}

impl VaultIndex {
    pub fn new() -> Self {
        VaultIndex {
            nodes: HashMap::new(),
            backlinks: HashMap::new(),
            tags: HashMap::new(),
        }
    }

    pub fn insert(&mut self, node: FileNode) {
        self.nodes.insert(node.path.clone(), node);
    }

    pub fn remove(&mut self, path: &PathBuf) {
        self.nodes.remove(path);
    }

    /// Rebuild backlinks and tag index from the current set of nodes.
    /// Call this after all files are indexed or after individual file updates.
    pub fn recompute(&mut self) {
        self.backlinks.clear();
        self.tags.clear();

        // Pre-populate all paths as keys so orphan nodes appear in backlinks map
        for path in self.nodes.keys() {
            self.backlinks.entry(path.clone()).or_default();
        }

        // Build a lookup: lowercase filename stem → canonical path
        let stem_map = self.build_stem_map();

        for node in self.nodes.values() {
            // Resolve and register backlinks
            for link_target in &node.outlinks {
                if let Some(resolved) = self.resolve_link(link_target, &node.path, &stem_map) {
                    self.backlinks
                        .entry(resolved)
                        .or_default()
                        .push(node.path.clone());
                }
            }

            // Register tags
            for tag in &node.tags {
                self.tags
                    .entry(tag.clone())
                    .or_default()
                    .push(node.path.clone());
            }
        }
    }

    /// Build a map from lowercase filename stem → Vec of paths (handles collisions)
    fn build_stem_map(&self) -> HashMap<String, Vec<PathBuf>> {
        let mut map: HashMap<String, Vec<PathBuf>> = HashMap::new();
        for path in self.nodes.keys() {
            if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                map.entry(stem.to_lowercase()).or_default().push(path.clone());
            }
        }
        map
    }

    /// Resolve a wiki-link target to an absolute path.
    /// Prefers a file in the same folder as the linking document.
    fn resolve_link(
        &self,
        target: &str,
        from: &PathBuf,
        stem_map: &HashMap<String, Vec<PathBuf>>,
    ) -> Option<PathBuf> {
        let key = target.to_lowercase();
        let candidates = stem_map.get(&key)?;
        if candidates.is_empty() {
            return None;
        }
        if candidates.len() == 1 {
            return Some(candidates[0].clone());
        }
        // Prefer same folder
        let from_dir = from.parent();
        for candidate in candidates {
            if candidate.parent() == from_dir {
                return Some(candidate.clone());
            }
        }
        // Fall back to first match
        Some(candidates[0].clone())
    }

    /// Serializable graph data for the frontend
    pub fn to_graph_data(&self) -> GraphData {
        let stem_map = self.build_stem_map();

        let nodes: Vec<GraphNode> = self.nodes.values().map(|n| GraphNode {
            id: path_to_id(&n.path),
            path: n.path.to_string_lossy().to_string(),
            title: n.title.clone(),
            tags: n.tags.clone(),
            link_count: self.backlinks
                .get(&n.path)
                .map(|v| v.len())
                .unwrap_or(0)
                + n.outlinks.len(),
        }).collect();

        let mut edges: Vec<GraphEdge> = Vec::new();
        for node in self.nodes.values() {
            for link_target in &node.outlinks {
                if let Some(resolved) = self.resolve_link(link_target, &node.path, &stem_map) {
                    edges.push(GraphEdge {
                        source: path_to_id(&node.path),
                        target: path_to_id(&resolved),
                    });
                }
            }
        }

        GraphData { nodes, edges }
    }

    /// Get backlinks for a specific file path
    pub fn get_backlinks(&self, path: &PathBuf) -> Vec<BacklinkEntry> {
        self.backlinks
            .get(path)
            .map(|paths| {
                paths.iter().filter_map(|p| {
                    self.nodes.get(p).map(|n| BacklinkEntry {
                        path: p.to_string_lossy().to_string(),
                        title: n.title.clone(),
                    })
                }).collect()
            })
            .unwrap_or_default()
    }
}

fn path_to_id(path: &PathBuf) -> String {
    path.to_string_lossy().to_string()
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GraphData {
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GraphNode {
    pub id: String,
    pub path: String,
    pub title: String,
    pub tags: Vec<String>,
    pub link_count: usize,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GraphEdge {
    pub source: String,
    pub target: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BacklinkEntry {
    pub path: String,
    pub title: String,
}
