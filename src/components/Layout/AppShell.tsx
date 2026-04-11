import { useEffect, useState, useCallback } from 'react';
import { useVaultStore } from '../../stores/vaultStore';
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

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === 'p' && !e.shiftKey) {
      e.preventDefault();
      setCommandPaletteOpen(true);
    }
    if (mod && e.key === ',') {
      e.preventDefault();
      setSettingsOpen(true);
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
