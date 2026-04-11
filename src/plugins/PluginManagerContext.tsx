import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { PluginManager } from './PluginManager';
import type { PluginRegistry } from './PluginContext';
import { useSettingsStore } from '../stores/settingsStore';

// Built-in plugins
import { wikiLinksPlugin } from './builtin/wiki-links';
import { backlinksPlugin } from './builtin/backlinks';
import { graphPlugin } from './builtin/graph';

const BUILTINS = [wikiLinksPlugin, backlinksPlugin, graphPlugin];

interface PluginManagerContextValue {
  manager: PluginManager;
  registry: PluginRegistry;
}

const PluginManagerContext = createContext<PluginManagerContextValue | null>(null);

export function PluginManagerProvider({ children }: { children: React.ReactNode }) {
  const [, forceUpdate] = useState(0);

  const managerRef = useRef<PluginManager | null>(null);
  if (!managerRef.current) {
    managerRef.current = new PluginManager(() => forceUpdate((n) => n + 1));
  }
  const manager = managerRef.current;

  const { appDataDir, enabledPlugins, loaded } = useSettingsStore();

  // Load built-in plugins once on mount
  const builtinsLoaded = useRef(false);
  useEffect(() => {
    if (builtinsLoaded.current) return;
    builtinsLoaded.current = true;
    for (const plugin of BUILTINS) {
      manager.loadBuiltin(plugin);
    }
  }, [manager]);

  // Load user plugins once settings are ready
  const userPluginsLoaded = useRef(false);
  useEffect(() => {
    if (!loaded || !appDataDir || userPluginsLoaded.current) return;
    userPluginsLoaded.current = true;
    manager.initialize(appDataDir, enabledPlugins);
  }, [loaded, appDataDir, enabledPlugins, manager]);

  return (
    <PluginManagerContext.Provider value={{ manager, registry: manager.registry }}>
      {children}
    </PluginManagerContext.Provider>
  );
}

export function usePluginManager() {
  const ctx = useContext(PluginManagerContext);
  if (!ctx) throw new Error('usePluginManager must be used within PluginManagerProvider');
  return ctx;
}

export function usePluginRegistry() {
  return usePluginManager().registry;
}
