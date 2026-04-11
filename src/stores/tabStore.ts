import { create } from 'zustand';

export type TabType = 'note' | 'graph';

export interface Tab {
  id: string;
  type: TabType;
  /** Absolute file path — only present for note tabs */
  filePath?: string;
  title: string;
}

interface TabStoreState {
  tabs: Tab[];
  activeTabId: string | null;
  /** Open or focus an existing note tab for the given file */
  openNoteTab: (filePath: string, title: string) => void;
  /** Open or focus the single graph tab */
  openGraphTab: () => void;
  /** Remove a tab; activates an adjacent tab if it was active */
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  /** Remove any note tab that has the given file path */
  closeTabForPath: (filePath: string) => void;
  /** Update the path + title of a note tab (used after file rename) */
  renameTabPath: (oldPath: string, newPath: string, newTitle: string) => void;
  resetTabs: () => void;
}

export const useTabStore = create<TabStoreState>((set, get) => ({
  tabs: [],
  activeTabId: null,

  openNoteTab: (filePath, title) => {
    const { tabs } = get();
    const existing = tabs.find((t) => t.type === 'note' && t.filePath === filePath);
    if (existing) {
      set({ activeTabId: existing.id });
      return;
    }
    const id = crypto.randomUUID();
    set((s) => ({
      tabs: [...s.tabs, { id, type: 'note', filePath, title }],
      activeTabId: id,
    }));
  },

  openGraphTab: () => {
    const { tabs } = get();
    const existing = tabs.find((t) => t.type === 'graph');
    if (existing) {
      set({ activeTabId: existing.id });
      return;
    }
    const id = crypto.randomUUID();
    set((s) => ({
      tabs: [...s.tabs, { id, type: 'graph', title: 'Graph' }],
      activeTabId: id,
    }));
  },

  closeTab: (id) => {
    set((s) => {
      const tabs = s.tabs.filter((t) => t.id !== id);
      let { activeTabId } = s;
      if (activeTabId === id) {
        const idx = s.tabs.findIndex((t) => t.id === id);
        const next = tabs[idx] ?? tabs[idx - 1] ?? null;
        activeTabId = next?.id ?? null;
      }
      return { tabs, activeTabId };
    });
  },

  setActiveTab: (id) => set({ activeTabId: id }),

  closeTabForPath: (filePath) => {
    const { tabs, closeTab } = get();
    const tab = tabs.find((t) => t.type === 'note' && t.filePath === filePath);
    if (tab) closeTab(tab.id);
  },

  renameTabPath: (oldPath, newPath, newTitle) => {
    set((s) => ({
      tabs: s.tabs.map((t) =>
        t.type === 'note' && t.filePath === oldPath
          ? { ...t, filePath: newPath, title: newTitle }
          : t
      ),
    }));
  },

  resetTabs: () => {
    set({ tabs: [], activeTabId: null });
  },
}));
