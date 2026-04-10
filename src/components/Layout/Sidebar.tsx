import { useState } from 'react';
import { useVaultStore } from '../../stores/vaultStore';
import type { FileEntry } from '../../lib/ipc';
import './Sidebar.css';

export default function Sidebar() {
  const { fileTree, vaultPath, activeFilePath, setActiveFile, openVaultDialog, tags } = useVaultStore();
  const [activeTab, setActiveTab] = useState<'files' | 'tags'>('files');

  return (
    <div className="sidebar-inner">
      <div className="sidebar-header">
        <button className="open-vault-btn" onClick={openVaultDialog} title="Open Vault">
          {vaultPath ? truncatePath(vaultPath) : 'Open Vault'}
        </button>
      </div>

      <div className="sidebar-tabs">
        <button
          className={activeTab === 'files' ? 'active' : ''}
          onClick={() => setActiveTab('files')}
        >
          Files
        </button>
        <button
          className={activeTab === 'tags' ? 'active' : ''}
          onClick={() => setActiveTab('tags')}
        >
          Tags
        </button>
      </div>

      <div className="sidebar-content">
        {activeTab === 'files' ? (
          fileTree ? (
            <FileTree
              node={fileTree}
              activeFilePath={activeFilePath}
              onSelect={setActiveFile}
              isRoot
            />
          ) : (
            <div className="sidebar-empty">No vault open</div>
          )
        ) : (
          <div className="tag-list">
            {tags.length === 0 ? (
              <div className="sidebar-empty">No tags found</div>
            ) : (
              tags
                .sort((a, b) => b.count - a.count)
                .map((t) => (
                  <div key={t.tag} className="tag-item">
                    <span className="tag-name">#{t.tag}</span>
                    <span className="tag-count">{t.count}</span>
                  </div>
                ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface FileTreeProps {
  node: FileEntry;
  activeFilePath: string | null;
  onSelect: (path: string) => void;
  isRoot?: boolean;
}

function FileTree({ node, activeFilePath, onSelect, isRoot }: FileTreeProps) {
  const [expanded, setExpanded] = useState(isRoot ?? false);

  if (node.is_dir) {
    return (
      <div className="tree-dir">
        {!isRoot && (
          <button
            className="tree-dir-label"
            onClick={() => setExpanded((e) => !e)}
          >
            <span className="tree-chevron">{expanded ? '▾' : '▸'}</span>
            {node.name}
          </button>
        )}
        {(isRoot || expanded) && (
          <div className={isRoot ? 'tree-root-children' : 'tree-children'}>
            {node.children.map((child) => (
              <FileTree
                key={child.path}
                node={child}
                activeFilePath={activeFilePath}
                onSelect={onSelect}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isActive = node.path === activeFilePath;
  const displayName = node.name.replace(/\.md$/, '');

  return (
    <button
      className={`tree-file ${isActive ? 'active' : ''}`}
      onClick={() => onSelect(node.path)}
      title={node.path}
    >
      {displayName}
    </button>
  );
}

function truncatePath(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || path;
}
