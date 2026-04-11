import type { BuiltinPlugin, PluginContext } from '../../types';
import { wikiLinkPlugin, wikiLinkTheme } from '../../../components/Editor/extensions/wikiLink';

export const wikiLinksPlugin: BuiltinPlugin = {
  manifest: {
    id: 'wiki-links',
    name: 'Wiki Links',
    version: '1.0.0',
    description: 'Adds [[wiki-link]] syntax highlighting and navigation in the editor.',
    author: 'Built-in',
  },

  async onLoad(context: PluginContext) {
    context.registerEditorExtension(wikiLinkPlugin);
    context.registerEditorExtension(wikiLinkTheme);
  },

  async onUnload() {
    // Extensions are removed when the editor remounts after unload
  },
};
