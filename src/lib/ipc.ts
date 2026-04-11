import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export interface FileEntry {
  path: string;
  name: string;
  is_dir: boolean;
  children: FileEntry[];
}

export interface GraphNode {
  id: string;
  path: string;
  title: string;
  tags: string[];
  link_count: number;
}

export interface GraphEdge {
  source: string;
  target: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface BacklinkEntry {
  path: string;
  title: string;
}

export interface TagCount {
  tag: string;
  count: number;
}

export const ipc = {
  openVault: (path: string): Promise<FileEntry> =>
    invoke('open_vault', { path }),

  readFile: (path: string): Promise<string> =>
    invoke('read_file', { path }),

  writeFile: (path: string, content: string): Promise<void> =>
    invoke('write_file', { path, content }),

  getGraphData: (): Promise<GraphData> =>
    invoke('get_graph_data'),

  getBacklinks: (path: string): Promise<BacklinkEntry[]> =>
    invoke('get_backlinks', { path }),

  getAllTags: (): Promise<TagCount[]> =>
    invoke('get_all_tags'),

  getFileTree: (): Promise<FileEntry> =>
    invoke('get_file_tree'),

  getAppDataDir: (): Promise<string> =>
    invoke('get_app_data_dir'),
};

export const events = {
  onFileIndexed: (cb: (path: string) => void) =>
    listen<string>('file-indexed', (e) => cb(e.payload)),

  onFileTreeChanged: (cb: () => void) =>
    listen('file-tree-changed', () => cb()),
};
