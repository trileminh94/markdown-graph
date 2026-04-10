import { create } from 'zustand';

interface GraphFilter {
  selectedTags: string[];
  showOrphans: boolean;
  localDepth: number; // 0 = global graph
}

interface GraphStoreState {
  filters: GraphFilter;
  pinnedNodes: Set<string>;
  localNodeId: string | null; // when non-null, show local graph around this node

  setTagFilter: (tags: string[]) => void;
  toggleOrphans: () => void;
  setLocalDepth: (depth: number) => void;
  setLocalNode: (id: string | null) => void;
  pinNode: (id: string) => void;
  unpinNode: (id: string) => void;
  unpinAll: () => void;
}

export const useGraphStore = create<GraphStoreState>((set) => ({
  filters: {
    selectedTags: [],
    showOrphans: true,
    localDepth: 0,
  },
  pinnedNodes: new Set(),
  localNodeId: null,

  setTagFilter: (tags) =>
    set((s) => ({ filters: { ...s.filters, selectedTags: tags } })),

  toggleOrphans: () =>
    set((s) => ({
      filters: { ...s.filters, showOrphans: !s.filters.showOrphans },
    })),

  setLocalDepth: (depth) =>
    set((s) => ({ filters: { ...s.filters, localDepth: depth } })),

  setLocalNode: (id) => set({ localNodeId: id }),

  pinNode: (id) =>
    set((s) => {
      const next = new Set(s.pinnedNodes);
      next.add(id);
      return { pinnedNodes: next };
    }),

  unpinNode: (id) =>
    set((s) => {
      const next = new Set(s.pinnedNodes);
      next.delete(id);
      return { pinnedNodes: next };
    }),

  unpinAll: () => set({ pinnedNodes: new Set() }),
}));
