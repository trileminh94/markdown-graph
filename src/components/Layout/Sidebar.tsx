import { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { useVaultStore } from '../../stores/vaultStore';
import { usePluginRegistry } from '../../plugins/PluginManagerContext';
import type { FileEntry } from '../../lib/ipc';
import './Sidebar.css';

export default function Sidebar() {
  const { fileTree, vaultPath, activeFilePath, setActiveFile, openVaultDialog, tags, createNote } = useVaultStore();
  const { sidebarPanels } = usePluginRegistry();
  const [activeTab, setActiveTab] = useState<'files' | 'tags' | string>('files');
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when it appears
  useEffect(() => {
    if (isCreating) inputRef.current?.focus();
  }, [isCreating]);

  const handleCreate = async () => {
    const name = newName.trim();
    if (name) await createNote(name);
    setIsCreating(false);
    setNewName('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleCreate();
    if (e.key === 'Escape') {
      setIsCreating(false);
      setNewName('');
    }
  };

  return (
    <div className="sidebar-inner">
      <div className="sidebar-header">
        <button className="open-vault-btn" onClick={openVaultDialog} title="Open Vault">
          {vaultPath ? truncatePath(vaultPath) : 'Open Vault'}
        </button>
        {vaultPath && (
          <button
            className="new-note-btn"
            onClick={() => { setActiveTab('files'); setIsCreating(true); }}
            title="New Note"
          >
            +
          </button>
        )}
      </div>

      {isCreating && (
        <div className="new-note-input-row">
          <input
            ref={inputRef}
            className="new-note-input"
            placeholder="Note name…"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              // Small delay so a click on confirm still fires
              setTimeout(() => { setIsCreating(false); setNewName(''); }, 150);
            }}
          />
          <button className="new-note-confirm" onMouseDown={handleCreate} title="Create">↵</button>
        </div>
      )}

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
        {sidebarPanels.map((panel) => (
          <button
            key={panel.id}
            className={activeTab === panel.id ? 'active' : ''}
            onClick={() => setActiveTab(panel.id)}
            title={panel.title}
          >
            {panel.icon ?? panel.title}
          </button>
        ))}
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
        ) : activeTab === 'tags' ? (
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
        ) : (
          (() => {
            const panel = sidebarPanels.find((p) => p.id === activeTab);
            return panel ? <panel.component /> : null;
          })()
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
