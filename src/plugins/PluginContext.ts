import type { Extension } from '@codemirror/state';
import type {
  PluginContext,
  SidebarPanel,
  MarkdownProcessor,
} from './types';
import { ipc } from '../lib/ipc';
import { useCommandStore } from '../stores/commandStore';

export interface PluginRegistry {
  editorExtensions: Extension[];
  sidebarPanels: SidebarPanel[];
  markdownProcessors: MarkdownProcessor[];
}

/**
 * Creates a concrete PluginContext for a given plugin id.
 * Mutations are written into the shared `registry` object so that
 * React components can read from it reactively.
 */
export function createPluginContext(
  pluginId: string,
  appDataDir: string,
  registry: PluginRegistry,
  /** Callback to notify React that extensions have changed */
  onRegistryChange: () => void,
): PluginContext {
  return {
    registerEditorExtension(ext) {
      registry.editorExtensions.push(ext);
      onRegistryChange();
    },

    registerSidebarPanel(panel) {
      registry.sidebarPanels.push(panel);
      onRegistryChange();
    },

    registerCommand(cmd) {
      useCommandStore.getState().registerCommand(cmd);
    },

    registerMarkdownProcessor(proc) {
      registry.markdownProcessors.push(proc);
      onRegistryChange();
    },

    async loadData() {
      try {
        const { readTextFile, exists } = await import('@tauri-apps/plugin-fs');
        const path = `${appDataDir}/plugins/${pluginId}/data.json`;
        if (await exists(path)) {
          return JSON.parse(await readTextFile(path));
        }
      } catch {
        // ignore
      }
      return {};
    },

    async saveData(data) {
      try {
        const { writeTextFile, mkdir, exists } = await import('@tauri-apps/plugin-fs');
        const dir = `${appDataDir}/plugins/${pluginId}`;
        if (!(await exists(dir))) {
          await mkdir(dir, { recursive: true });
        }
        await writeTextFile(`${dir}/data.json`, JSON.stringify(data, null, 2));
      } catch (e) {
        console.error(`[plugin:${pluginId}] Failed to save data:`, e);
      }
    },

    vault: {
      read: (path) => ipc.readFile(path),
      getFiles: async () => {
        const tree = await ipc.getFileTree();
        return flattenTree(tree);
      },
    },
  };
}

function flattenTree(node: import('../lib/ipc').FileEntry): import('../lib/ipc').FileEntry[] {
  const result: import('../lib/ipc').FileEntry[] = [];
  if (!node.is_dir) result.push(node);
  for (const child of node.children) {
    result.push(...flattenTree(child));
  }
  return result;
}
