import { create } from 'zustand';
import { open } from '@tauri-apps/plugin-dialog';
import { ipc, events, type FileEntry, type GraphData, type TagCount } from '../lib/ipc';
import { useTabStore } from './tabStore';

const SAVED_VAULTS_STORAGE_KEY = 'saved_vault_paths';
const MAX_SAVED_VAULTS = 12;

function readSavedVaults(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_VAULTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
  } catch {
    return [];
  }
}

function writeSavedVaults(paths: string[]) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SAVED_VAULTS_STORAGE_KEY, JSON.stringify(paths));
}

function rememberVault(path: string, current: string[]) {
  const next = [path, ...current.filter((existing) => existing !== path)].slice(0, MAX_SAVED_VAULTS);
  writeSavedVaults(next);
  return next;
}

interface VaultState {
  vaultPath: string | null;
  savedVaults: string[];
  fileTree: FileEntry | null;
  graphData: GraphData | null;
  tags: TagCount[];
  activeFilePath: string | null;
  activeFileContent: string;
  isDirty: boolean;

  openVaultDialog: () => Promise<void>;
  openVault: (path: string) => Promise<void>;
  openSavedVault: (path: string) => Promise<void>;
  removeSavedVault: (path: string) => void;
  setActiveFile: (path: string) => Promise<void>;
  saveFile: (path: string, content: string) => Promise<void>;
  setContent: (content: string) => void;
  createNote: (name: string) => Promise<void>;
  createNoteIn: (dir: string, name: string) => Promise<void>;
  createFolderIn: (dir: string, name: string) => Promise<void>;
  renameFile: (oldPath: string, newName: string, isDir: boolean) => Promise<void>;
  deleteFile: (path: string) => Promise<void>;
  duplicateFile: (path: string) => Promise<void>;
  refreshGraphData: () => Promise<void>;
  subscribeToFileChanges: () => Promise<() => void>;
}

export const useVaultStore = create<VaultState>((set, get) => ({
  vaultPath: null,
  savedVaults: readSavedVaults(),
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
    const currentState = get();
    if (currentState.isDirty && currentState.activeFilePath) {
      await currentState.saveFile(currentState.activeFilePath, currentState.activeFileContent);
    }

    const fileTree = await ipc.openVault(path);
    const [graphData, tags] = await Promise.all([
      ipc.getGraphData(),
      ipc.getAllTags(),
    ]);
    const savedVaults = rememberVault(path, get().savedVaults);
    useTabStore.getState().resetTabs();
    set({
      vaultPath: path,
      savedVaults,
      fileTree,
      graphData,
      tags,
      activeFilePath: null,
      activeFileContent: '',
      isDirty: false,
    });
  },

  openSavedVault: async (path: string) => {
    await get().openVault(path);
  },

  removeSavedVault: (path: string) => {
    const next = get().savedVaults.filter((saved) => saved !== path);
    writeSavedVaults(next);
    set({ savedVaults: next });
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

  createNoteIn: async (dir: string, name: string) => {
    const trimmed = name.trim().replace(/\.md$/, '');
    if (!trimmed) return;
    const path = `${dir}/${trimmed}.md`;
    const initialContent = `# ${trimmed}\n`;
    await ipc.writeFile(path, initialContent);
    const fileTree = await ipc.getFileTree();
    set({ fileTree, activeFilePath: path, activeFileContent: initialContent, isDirty: false });
  },

  createFolderIn: async (dir: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await ipc.createFolder(`${dir}/${trimmed}`);
    const fileTree = await ipc.getFileTree();
    set({ fileTree });
  },

  renameFile: async (oldPath: string, newName: string, isDir: boolean) => {
    const dir = oldPath.substring(0, oldPath.lastIndexOf('/'));
    const oldName = oldPath.substring(oldPath.lastIndexOf('/') + 1);

    let newPath: string;
    if (isDir) {
      newPath = `${dir}/${newName}`;
    } else {
      // Preserve the extension from the old name
      const ext = oldName.includes('.') ? oldName.substring(oldName.lastIndexOf('.')) : '';
      const newBase = newName.endsWith(ext) ? newName : `${newName}${ext}`;
      newPath = `${dir}/${newBase}`;
    }

    await ipc.renameFile(oldPath, newPath);

    const { activeFilePath } = get();
    const fileTree = await ipc.getFileTree();

    // If we just renamed the active file, update its path
    if (activeFilePath === oldPath) {
      const content = await ipc.readFile(newPath);
      set({ fileTree, activeFilePath: newPath, activeFileContent: content });
    } else {
      set({ fileTree });
    }
  },

  deleteFile: async (path: string) => {
    await ipc.deleteFile(path);
    const { activeFilePath } = get();
    const fileTree = await ipc.getFileTree();

    if (activeFilePath === path || activeFilePath?.startsWith(path + '/')) {
      set({ fileTree, activeFilePath: null, activeFileContent: '' });
    } else {
      set({ fileTree });
    }
  },

  duplicateFile: async (path: string) => {
    const content = await ipc.readFile(path);
    const lastSlash = path.lastIndexOf('/');
    const dir = path.substring(0, lastSlash);
    const name = path.substring(lastSlash + 1);
    const dotIdx = name.lastIndexOf('.');
    const base = dotIdx >= 0 ? name.substring(0, dotIdx) : name;
    const ext = dotIdx >= 0 ? name.substring(dotIdx) : '';
    const newPath = `${dir}/${base} copy${ext}`;

    await ipc.writeFile(newPath, content);
    const fileTree = await ipc.getFileTree();
    set({ fileTree });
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
