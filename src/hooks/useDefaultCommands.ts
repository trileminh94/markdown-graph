import { useEffect } from 'react';
import { useCommandStore } from '../stores/commandStore';
import { useVaultStore } from '../stores/vaultStore';
import type { Command } from '../plugins/types';

interface Options {
  setSettingsOpen: (open: boolean) => void;
  setActiveView: (view: 'editor' | 'graph') => void;
}

/**
 * Registers all built-in application commands into the command store.
 * Commands with a `keybinding` are automatically handled by AppShell's
 * global key handler. Commands are unregistered on unmount.
 */
export function useDefaultCommands({ setSettingsOpen, setActiveView }: Options) {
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
        id: 'app.open-settings',
        name: 'Open Settings',
        category: 'App',
        keybinding: 'mod+comma',
        shortcut: '⌘,',
        callback: () => setSettingsOpen(true),
      },
      {
        id: 'app.switch-to-editor',
        name: 'Switch to Editor View',
        category: 'View',
        callback: () => setActiveView('editor'),
      },
      {
        id: 'app.switch-to-graph',
        name: 'Switch to Graph View',
        category: 'View',
        callback: () => setActiveView('graph'),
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
  // setSettingsOpen and setActiveView are stable useState setters — won't retrigger
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registerCommand, unregisterCommand]);
}
