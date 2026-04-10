import { useEffect, useState } from 'react';
import { useVaultStore } from '../../stores/vaultStore';
import Sidebar from './Sidebar';
import EditorPane from '../Editor/EditorPane';
import GraphView from '../Graph/GraphView';
import './AppShell.css';

type View = 'editor' | 'graph';

export default function AppShell() {
  const { vaultPath, subscribeToFileChanges } = useVaultStore();
  const [activeView, setActiveView] = useState<View>('editor');

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    subscribeToFileChanges().then((fn) => { cleanup = fn; });
    return () => cleanup?.();
  }, [subscribeToFileChanges]);

  return (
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
            </div>
            <div className="view-content">
              {activeView === 'editor' ? <EditorPane /> : <GraphView />}
            </div>
          </>
        ) : (
          <Welcome />
        )}
      </div>
    </div>
  );
}

function Welcome() {
  const { openVaultDialog } = useVaultStore();
  return (
    <div className="welcome">
      <h1>Markdown Graph</h1>
      <p>Open a folder of markdown files to get started.</p>
      <button onClick={openVaultDialog}>Open Vault</button>
    </div>
  );
}
