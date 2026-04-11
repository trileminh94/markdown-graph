import type { Plugin, PluginManifest, BuiltinPlugin } from './types';
import { createPluginContext, type PluginRegistry } from './PluginContext';

/**
 * PluginManager handles:
 *  - Loading built-in plugins (bundled TypeScript modules)
 *  - Loading user-installed plugins from <app_data_dir>/plugins/
 *  - Providing a shared PluginRegistry that React components read from
 */
export class PluginManager {
  readonly registry: PluginRegistry = {
    editorExtensions: [],
    sidebarPanels: [],
    commands: [],
    markdownProcessors: [],
  };

  private loadedPlugins = new Map<string, Plugin>();
  private appDataDir = '';
  private onRegistryChange: () => void;

  constructor(onRegistryChange: () => void) {
    this.onRegistryChange = onRegistryChange;
  }

  async initialize(appDataDir: string, enabledPluginIds: string[]) {
    this.appDataDir = appDataDir;
    await this.loadUserPlugins(enabledPluginIds);
  }

  /** Load a built-in plugin (TypeScript module, always enabled) */
  async loadBuiltin(plugin: BuiltinPlugin) {
    if (this.loadedPlugins.has(plugin.manifest.id)) return;
    const ctx = this.createContext(plugin.manifest.id);
    try {
      await plugin.onLoad(ctx);
      this.loadedPlugins.set(plugin.manifest.id, plugin);
    } catch (e) {
      console.error(`[plugin:${plugin.manifest.id}] onLoad failed:`, e);
    }
  }

  /** Scan <app_data_dir>/plugins/ and load all enabled user plugins */
  private async loadUserPlugins(enabledIds: string[]) {
    if (!this.appDataDir || enabledIds.length === 0) return;

    for (const id of enabledIds) {
      await this.loadUserPlugin(id);
    }
  }

  async loadUserPlugin(id: string) {
    if (this.loadedPlugins.has(id)) return;

    try {
      const { readTextFile, exists } = await import('@tauri-apps/plugin-fs');
      const manifestPath = `${this.appDataDir}/plugins/${id}/manifest.json`;
      const mainPath = `${this.appDataDir}/plugins/${id}/main.js`;

      if (!(await exists(manifestPath)) || !(await exists(mainPath))) {
        console.warn(`[plugin:${id}] Missing manifest.json or main.js`);
        return;
      }

      const manifest: PluginManifest = JSON.parse(await readTextFile(manifestPath));
      const code = await readTextFile(mainPath);

      const plugin = executePluginCode(code, manifest);
      if (!plugin) {
        console.warn(`[plugin:${id}] main.js did not export a valid plugin`);
        return;
      }

      const ctx = this.createContext(id);
      await plugin.onLoad(ctx);
      this.loadedPlugins.set(id, plugin);
    } catch (e) {
      console.error(`[plugin:${id}] Failed to load:`, e);
    }
  }

  async unloadPlugin(id: string) {
    const plugin = this.loadedPlugins.get(id);
    if (!plugin) return;

    try {
      await plugin.onUnload();
    } catch (e) {
      console.error(`[plugin:${id}] onUnload failed:`, e);
    }

    this.loadedPlugins.delete(id);
    this.clearRegistryForPlugin(id);
    this.onRegistryChange();
  }

  /** Return manifests of all installed plugins (enabled or not) */
  async listInstalled(): Promise<PluginManifest[]> {
    if (!this.appDataDir) return [];
    try {
      const { readDir, readTextFile, exists } = await import('@tauri-apps/plugin-fs');
      const pluginsDir = `${this.appDataDir}/plugins`;
      if (!(await exists(pluginsDir))) return [];

      const entries = await readDir(pluginsDir);
      const manifests: PluginManifest[] = [];

      for (const entry of entries) {
        if (!entry.name) continue;
        const manifestPath = `${pluginsDir}/${entry.name}/manifest.json`;
        try {
          if (await exists(manifestPath)) {
            manifests.push(JSON.parse(await readTextFile(manifestPath)));
          }
        } catch {
          // skip malformed manifests
        }
      }

      return manifests;
    } catch {
      return [];
    }
  }

  isLoaded(id: string) {
    return this.loadedPlugins.has(id);
  }

  private createContext(id: string) {
    return createPluginContext(id, this.appDataDir, this.registry, this.onRegistryChange);
  }

  /**
   * Removes all registry entries contributed by a specific plugin.
   * This is a best-effort cleanup — plugins should also clean up in onUnload().
   */
  private clearRegistryForPlugin(_id: string) {
    // NOTE: because extensions don't carry plugin id tags, a full cleanup
    // requires the plugin's onUnload() to remove its own entries.
    // For now we rebuild from remaining loaded plugins on next full reload.
  }
}

/**
 * Execute user plugin code using the CommonJS module pattern.
 * The plugin's main.js should assign to module.exports or exports.default.
 */
function executePluginCode(code: string, manifest: PluginManifest): Plugin | null {
  try {
    const module = { exports: {} as Record<string, unknown> };
    const fn = new Function('module', 'exports', code);
    fn(module, module.exports);

    const exported = (module.exports as { default?: Plugin }) .default ?? module.exports as unknown as Plugin;

    if (typeof exported?.onLoad !== 'function') return null;

    return {
      manifest,
      onLoad: exported.onLoad.bind(exported),
      onUnload: exported.onUnload?.bind(exported) ?? (() => Promise.resolve()),
    };
  } catch (e) {
    console.error(`[plugin:${manifest.id}] Execution error:`, e);
    return null;
  }
}
