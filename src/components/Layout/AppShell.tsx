import { useEffect, useState, useCallback } from 'react';
import { useVaultStore } from '../../stores/vaultStore';
import { useCommandStore } from '../../stores/commandStore';
import { useDefaultCommands } from '../../hooks/useDefaultCommands';
import { PluginManagerProvider } from '../../plugins/PluginManagerContext';
import Sidebar from './Sidebar';
import EditorPane from '../Editor/EditorPane';
import GraphView from '../Graph/GraphView';
import CommandPalette from '../CommandPalette/CommandPalette';
import SettingsModal from '../Settings/SettingsModal';
import './AppShell.css';

type View = 'editor' | 'graph';

export default function AppShell() {
  const { vaultPath, subscribeToFileChanges } = useVaultStore();
  const [activeView, setActiveView] = useState<View>('editor');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    subscribeToFileChanges().then((fn) => { cleanup = fn; });
    return () => cleanup?.();
  }, [subscribeToFileChanges]);

  useDefaultCommands({ setSettingsOpen, setActiveView });

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;

    // Command palette toggle is handled directly — it can't live in the command
    // store because the palette itself is what you'd use to run commands.
    if (mod && e.key === 'p' && !e.shiftKey) {
      e.preventDefault();
      setCommandPaletteOpen((open) => !open);
      return;
    }

    // Dispatch all other registered keybindings through the command store.
    const commands = Object.values(useCommandStore.getState().commands);
    for (const cmd of commands) {
      if (cmd.keybinding && matchesKeybinding(e, cmd.keybinding)) {
        e.preventDefault();
        Promise.resolve(cmd.callback()).catch(console.error);
        return;
      }
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <PluginManagerProvider>
      <div className="app-shell">
        <div className="sidebar">
          <Sidebar />
        </div>
        <div className="main-area">
          {vaultPath ? (
            <>
              <div className="view-tabs">
                <button
                  className={activeView === 'editor' ? 'active' : ''}
                  onClick={() => setActiveView('editor')}
                >
                  Editor
                </button>
                <button
                  className={activeView === 'graph' ? 'active' : ''}
                  onClick={() => setActiveView('graph')}
                >
                  Graph
                </button>
                <div className="view-tabs-spacer" />
                <button
                  className="settings-btn"
                  onClick={() => setSettingsOpen(true)}
                  title="Settings (⌘,)"
                >
                  ⚙
                </button>
              </div>
              <div className="view-content">
                {activeView === 'editor' ? <EditorPane /> : <GraphView />}
              </div>
            </>
          ) : (
            <Welcome onSettings={() => setSettingsOpen(true)} />
          )}
        </div>
      </div>

      {commandPaletteOpen && (
        <CommandPalette onClose={() => setCommandPaletteOpen(false)} />
      )}
      {settingsOpen && (
        <SettingsModal onClose={() => setSettingsOpen(false)} />
      )}
    </PluginManagerProvider>
  );
}

function Welcome({ onSettings }: { onSettings: () => void }) {
  const { openVaultDialog } = useVaultStore();
  return (
    <div className="welcome">
      <h1>Markdown Graph</h1>
      <p>Open a folder of markdown files to get started.</p>
      <button onClick={openVaultDialog}>Open Vault</button>
      <button className="welcome-settings" onClick={onSettings}>Settings</button>
    </div>
  );
}

/**
 * Returns true when a KeyboardEvent matches a keybinding string.
 *
 * Format: modifiers joined with "+", followed by a key name (case-insensitive).
 * Supported modifiers: mod (Cmd/Ctrl), shift, alt.
 * Special key names: comma, period, slash, space, enter, escape, backspace,
 *   tab, up, down, left, right. All other values are matched against e.key.
 *
 * Examples: "mod+s", "mod+shift+p", "mod+comma"
 */
function matchesKeybinding(e: KeyboardEvent, keybinding: string): boolean {
  const parts = keybinding.toLowerCase().split('+');
  const key = parts[parts.length - 1];
  const needsMod = parts.includes('mod');
  const needsShift = parts.includes('shift');
  const needsAlt = parts.includes('alt');

  const mod = e.metaKey || e.ctrlKey;
  if (needsMod !== mod) return false;
  if (needsShift !== e.shiftKey) return false;
  if (needsAlt !== e.altKey) return false;

  const KEY_MAP: Record<string, string> = {
    comma: ',',
    period: '.',
    slash: '/',
    space: ' ',
    enter: 'enter',
    escape: 'escape',
    backspace: 'backspace',
    tab: 'tab',
    up: 'arrowup',
    down: 'arrowdown',
    left: 'arrowleft',
    right: 'arrowright',
  };

  const expected = KEY_MAP[key] ?? key;
  return e.key.toLowerCase() === expected;
}
