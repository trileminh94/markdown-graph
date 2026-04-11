import type { BuiltinPlugin } from '../../types';

/**
 * The Backlinks panel is currently rendered directly inside EditorPane.
 * This plugin entry serves as its manifest and a hook point for future
 * extensibility (e.g., allowing other plugins to contribute backlink sources).
 */
export const backlinksPlugin: BuiltinPlugin = {
  manifest: {
    id: 'backlinks',
    name: 'Backlinks',
    version: '1.0.0',
    description: 'Shows all files that link to the currently open note.',
    author: 'Built-in',
  },

  async onLoad(_context) {
    // BacklinkPanel is rendered by EditorPane — no dynamic registration needed yet.
  },

  async onUnload() {},
};
