import { create } from 'zustand';
import { open } from '@tauri-apps/plugin-dialog';
import { ipc, events, type FileEntry, type GraphData, type TagCount } from '../lib/ipc';

interface VaultState {
  vaultPath: string | null;
  fileTree: FileEntry | null;
  graphData: GraphData | null;
  tags: TagCount[];
  activeFilePath: string | null;
  activeFileContent: string;
  isDirty: boolean;

  openVaultDialog: () => Promise<void>;
  openVault: (path: string) => Promise<void>;
  setActiveFile: (path: string) => Promise<void>;
  saveFile: (path: string, content: string) => Promise<void>;
  setContent: (content: string) => void;
  createNote: (name: string) => Promise<void>;
  refreshGraphData: () => Promise<void>;
  subscribeToFileChanges: () => Promise<() => void>;
}

export const useVaultStore = create<VaultState>((set, get) => ({
  vaultPath: null,
  fileTree: null,
  graphData: null,
  tags: [],
  activeFilePath: null,
  activeFileContent: '',
  isDirty: false,

  openVaultDialog: async () => {
    const selected = await open({ directory: true, multiple: false });
    if (selected && typeof selected === 'string') {
      await get().openVault(selected);
    }
  },

  openVault: async (path: string) => {
    const fileTree = await ipc.openVault(path);
    const [graphData, tags] = await Promise.all([
      ipc.getGraphData(),
      ipc.getAllTags(),
    ]);
    set({ vaultPath: path, fileTree, graphData, tags, activeFilePath: null, activeFileContent: '' });
  },

  setActiveFile: async (path: string) => {
    const content = await ipc.readFile(path);
    set({ activeFilePath: path, activeFileContent: content, isDirty: false });
  },

  saveFile: async (path: string, content: string) => {
    await ipc.writeFile(path, content);
    const [graphData, tags] = await Promise.all([
      ipc.getGraphData(),
      ipc.getAllTags(),
    ]);
    set({ isDirty: false, graphData, tags });
  },

  setContent: (content: string) => {
    set({ activeFileContent: content, isDirty: true });
  },

  createNote: async (name: string) => {
    const { vaultPath } = get();
    if (!vaultPath) return;

    const trimmed = name.trim().replace(/\.md$/, '');
    if (!trimmed) return;

    const path = `${vaultPath}/${trimmed}.md`;
    const initialContent = `# ${trimmed}\n`;

    await ipc.writeFile(path, initialContent);

    // Refresh file tree without re-indexing the whole vault
    const fileTree = await ipc.getFileTree();
    set({ fileTree, activeFilePath: path, activeFileContent: initialContent, isDirty: false });
  },

  refreshGraphData: async () => {
    const [graphData, tags] = await Promise.all([
      ipc.getGraphData(),
      ipc.getAllTags(),
    ]);
    set({ graphData, tags });
  },

  subscribeToFileChanges: async () => {
    const unlistenFile = await events.onFileIndexed(async (_changedPath) => {
      const [fileTree, graphData, tags] = await Promise.all([
        ipc.getFileTree(),
        ipc.getGraphData(),
        ipc.getAllTags(),
      ]);
      set({ fileTree, graphData, tags });
    });

    const unlistenTree = await events.onFileTreeChanged(async () => {
      const fileTree = await ipc.getFileTree();
      set({ fileTree });
    });

    return () => {
      unlistenFile();
      unlistenTree();
    };
  },
}));
