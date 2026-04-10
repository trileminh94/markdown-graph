import { useEffect, useState } from 'react';
import { ipc, type BacklinkEntry } from '../../lib/ipc';
import { useVaultStore } from '../../stores/vaultStore';
import './BacklinkPanel.css';

interface BacklinkPanelProps {
  filePath: string;
}

export default function BacklinkPanel({ filePath }: BacklinkPanelProps) {
  const { setActiveFile } = useVaultStore();
  const [backlinks, setBacklinks] = useState<BacklinkEntry[]>([]);

  useEffect(() => {
    if (!filePath) return;
    ipc.getBacklinks(filePath).then(setBacklinks).catch(() => setBacklinks([]));
  }, [filePath]);

  if (backlinks.length === 0) return null;

  return (
    <div className="backlink-panel">
      <div className="backlink-header">
        Linked from ({backlinks.length})
      </div>
      <div className="backlink-list">
        {backlinks.map((entry) => (
          <button
            key={entry.path}
            className="backlink-item"
            onClick={() => setActiveFile(entry.path)}
            title={entry.path}
          >
            {entry.title}
          </button>
        ))}
      </div>
    </div>
  );
}
