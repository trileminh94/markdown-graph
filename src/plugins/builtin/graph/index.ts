import type { BuiltinPlugin } from '../../types';

/**
 * The Knowledge Graph view is currently rendered as a top-level view tab in AppShell.
 * This plugin entry provides its manifest. Future work can migrate it to register
 * itself as a view via a registerView() API on PluginContext.
 */
export const graphPlugin: BuiltinPlugin = {
  manifest: {
    id: 'graph',
    name: 'Knowledge Graph',
    version: '1.0.0',
    description: 'Visualizes connections between notes as a force-directed graph.',
    author: 'Built-in',
  },

  async onLoad(_context) {
    // GraphView is rendered by AppShell — no dynamic registration needed yet.
  },

  async onUnload() {},
};
