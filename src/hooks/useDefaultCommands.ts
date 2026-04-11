import { useEffect } from 'react';
import { useCommandStore } from '../stores/commandStore';
import { useVaultStore } from '../stores/vaultStore';
import { useTabStore } from '../stores/tabStore';
import type { Command } from '../plugins/types';

interface Options {
  setSettingsOpen: (open: boolean) => void;
  setQuickOpenOpen: (open: boolean) => void;
}

/**
 * Registers all built-in application commands into the command store.
 * Commands with a `keybinding` are automatically handled by AppShell's
 * global key handler. Commands are unregistered on unmount.
 */
export function useDefaultCommands({ setSettingsOpen, setQuickOpenOpen }: Options) {
  const registerCommand = useCommandStore((s) => s.registerCommand);
  const unregisterCommand = useCommandStore((s) => s.unregisterCommand);

  useEffect(() => {
    const defaults: Command[] = [
      {
        id: 'app.open-vault',
        name: 'Open Vault…',
        category: 'File',
        callback: () => useVaultStore.getState().openVaultDialog(),
      },
      {
        id: 'app.new-note',
        name: 'New Note',
        category: 'File',
        keybinding: 'mod+n',
        shortcut: '⌘N',
        callback: () =>
          window.dispatchEvent(new CustomEvent('app:trigger-new-note')),
      },
      {
        id: 'app.save-file',
        name: 'Save File',
        category: 'File',
        keybinding: 'mod+s',
        shortcut: '⌘S',
        callback: () => {
          const { activeFilePath, activeFileContent, saveFile } =
            useVaultStore.getState();
          if (activeFilePath) saveFile(activeFilePath, activeFileContent);
        },
      },
      {
        id: 'app.quick-open',
        name: 'Quick Open',
        category: 'File',
        keybinding: 'mod+o',
        shortcut: '⌘O',
        callback: () => setQuickOpenOpen(true),
      },
      {
        id: 'app.open-settings',
        name: 'Open Settings',
        category: 'App',
        keybinding: 'mod+comma',
        shortcut: '⌘,',
        callback: () => setSettingsOpen(true),
      },
      {
        id: 'app.open-graph',
        name: 'Open Graph',
        category: 'View',
        callback: () => useTabStore.getState().openGraphTab(),
      },
      {
        id: 'theme.select-app-ui',
        name: 'Theme: App UI Theme',
        category: 'Theme',
        callback: () => undefined,
      },
      {
        id: 'theme.select-editor',
        name: 'Theme: Editor Theme',
        category: 'Theme',
        callback: () => undefined,
      },
    ];

    for (const cmd of defaults) {
      registerCommand(cmd);
    }

    return () => {
      for (const cmd of defaults) {
        unregisterCommand(cmd.id);
      }
    };
    // setSettingsOpen and setQuickOpenOpen are stable useState setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerCommand, unregisterCommand]);
}
