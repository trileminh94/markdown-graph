import { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { useVaultStore } from '../../stores/vaultStore';
import { useTabStore } from '../../stores/tabStore';
import { usePluginRegistry } from '../../plugins/PluginManagerContext';
import { ipc } from '../../lib/ipc';
import type { FileEntry } from '../../lib/ipc';
import ContextMenu, { type ContextMenuEntry } from '../ContextMenu/ContextMenu';
import './Sidebar.css';

interface ContextMenuState {
  x: number;
  y: number;
  node: FileEntry;
}

function noteTitle(path: string) {
  const name = path.split('/').pop() ?? path;
  return name.replace(/\.md$/, '');
}

export default function Sidebar() {
  const {
    fileTree, vaultPath, activeFilePath, savedVaults,
    openVaultDialog, openSavedVault, tags, createNote,
    createNoteIn, createFolderIn, renameFile, deleteFile, duplicateFile,
  } = useVaultStore();
  const { openNoteTab, closeTabForPath, renameTabPath } = useTabStore();
  const { sidebarPanels } = usePluginRegistry();
  const [activeTab, setActiveTab] = useState<'files' | 'tags' | string>('files');
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [creatingIn, setCreatingIn] = useState<{ dir: string; type: 'note' | 'folder' } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isCreating) inputRef.current?.focus();
  }, [isCreating]);

  // Support triggering "New Note" from the command system (app.new-note)
  useEffect(() => {
    const handler = () => {
      setActiveTab('files');
      setIsCreating(true);
    };
    window.addEventListener('app:trigger-new-note', handler);
    return () => window.removeEventListener('app:trigger-new-note', handler);
  }, []);

  const handleCreate = async () => {
    const name = newName.trim();
    if (name) {
      await createNote(name);
      const { activeFilePath: newPath } = useVaultStore.getState();
      if (newPath) openNoteTab(newPath, noteTitle(newPath));
    }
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

  const handleContextMenu = (e: React.MouseEvent, node: FileEntry) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  };

  const buildContextMenuItems = (node: FileEntry): ContextMenuEntry[] => {
    const items: ContextMenuEntry[] = [];

    // Determine the target directory for creating new items
    const targetDir = node.is_dir
      ? node.path
      : node.path.substring(0, node.path.lastIndexOf('/'));

    items.push({
      label: 'New note',
      onClick: () => {
        setCreatingIn({ dir: targetDir, type: 'note' });
        setActiveTab('files');
      },
    });

    items.push({
      label: 'New folder',
      onClick: () => {
        setCreatingIn({ dir: targetDir, type: 'folder' });
        setActiveTab('files');
      },
    });

    items.push('separator');

    if (!node.is_dir) {
      items.push({
        label: 'Open in default app',
        onClick: () => ipc.openInDefaultApp(node.path),
      });
    }

    items.push({
      label: 'Reveal in Finder',
      onClick: () => ipc.revealInFinder(node.path),
    });

    items.push('separator');

    if (!node.is_dir) {
      items.push({
        label: 'Duplicate',
        onClick: () => duplicateFile(node.path),
      });
    }

    items.push({
      label: 'Move to…',
      onClick: () => handleMoveTo(node),
    });

    items.push('separator');

    items.push({
      label: 'Copy path',
      onClick: () => navigator.clipboard.writeText(node.path),
    });

    items.push('separator');

    items.push({
      label: 'Rename…',
      onClick: () => {
        setRenamingPath(node.path);
        setActiveTab('files');
      },
    });

    items.push({
      label: 'Delete',
      danger: true,
      onClick: () => handleDelete(node),
    });

    return items;
  };

  const handleMoveTo = async (node: FileEntry) => {
    const dest = await openDialog({ directory: true, multiple: false, title: 'Move to…' });
    if (!dest || typeof dest !== 'string') return;

    const name = node.path.substring(node.path.lastIndexOf('/') + 1);
    const newPath = `${dest}/${name}`;
    await ipc.renameFile(node.path, newPath);

    const fileTree = await ipc.getFileTree();
    useVaultStore.setState({ fileTree });
  };

  const handleDelete = async (node: FileEntry) => {
    const label = node.name + (node.is_dir ? ' and all its contents' : '');
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
    await deleteFile(node.path);
    closeTabForPath(node.path);
  };

  return (
    <div className="sidebar-inner">
      <div className="sidebar-header">
        <button className="open-vault-btn" onClick={openVaultDialog} title="Open a new vault">
          Open New Vault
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
              onSelect={(path) => openNoteTab(path, noteTitle(path))}
              onContextMenu={handleContextMenu}
              renamingPath={renamingPath}
              onRename={async (path, newName, isDir) => {
                setRenamingPath(null);
                if (!newName) return;
                await renameFile(path, newName, isDir);
                if (!isDir) {
                  // Compute new path the same way vaultStore does
                  const dir = path.substring(0, path.lastIndexOf('/'));
                  const oldName = path.substring(path.lastIndexOf('/') + 1);
                  const ext = oldName.includes('.') ? oldName.substring(oldName.lastIndexOf('.')) : '';
                  const newBase = newName.endsWith(ext) ? newName : `${newName}${ext}`;
                  const newPath = `${dir}/${newBase}`;
                  renameTabPath(path, newPath, newName.replace(/\.md$/, ''));
                }
              }}
              creatingIn={creatingIn}
              onCreationDone={async (dir, name, type) => {
                setCreatingIn(null);
                if (!name) return;
                if (type === 'note') {
                  await createNoteIn(dir, name);
                  const { activeFilePath: newPath } = useVaultStore.getState();
                  if (newPath) openNoteTab(newPath, noteTitle(newPath));
                } else {
                  await createFolderIn(dir, name);
                }
              }}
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
      {savedVaults.length > 0 && (
        <div className="vault-switch-row">
          <select
            className="vault-switch-select"
            value={vaultPath ?? ''}
            onChange={(e) => {
              const next = e.target.value;
              if (next && next !== vaultPath) {
                openSavedVault(next);
              }
            }}
            title="Switch vault"
          >
            {!vaultPath && <option value="">Switch vault…</option>}
            {savedVaults.map((path) => (
              <option key={path} value={path}>
                {truncatePath(path)}
              </option>
            ))}
          </select>
        </div>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={buildContextMenuItems(contextMenu.node)}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}

interface FileTreeProps {
  node: FileEntry;
  activeFilePath: string | null;
  onSelect: (path: string) => void;
  onContextMenu: (e: React.MouseEvent, node: FileEntry) => void;
  renamingPath: string | null;
  onRename: (path: string, newName: string | null, isDir: boolean) => void;
  creatingIn: { dir: string; type: 'note' | 'folder' } | null;
  onCreationDone: (dir: string, name: string | null, type: 'note' | 'folder') => void;
  isRoot?: boolean;
}

function FileTree({ node, activeFilePath, onSelect, onContextMenu, renamingPath, onRename, creatingIn, onCreationDone, isRoot }: FileTreeProps) {
  const [expanded, setExpanded] = useState(isRoot ?? false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const createInputRef = useRef<HTMLInputElement>(null);
  const isRenaming = renamingPath === node.path;
  const isCreatingHere = node.is_dir && creatingIn?.dir === node.path;

  useEffect(() => {
    if (isRenaming) renameInputRef.current?.focus();
  }, [isRenaming]);

  useEffect(() => {
    if (isCreatingHere) {
      setExpanded(true);
      // Focus after the tree re-renders with the input
      setTimeout(() => createInputRef.current?.focus(), 0);
    }
  }, [isCreatingHere]);

  const initialName = node.is_dir
    ? node.name
    : node.name.replace(/\.md$/, '');

  const handleRenameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') onRename(node.path, e.currentTarget.value.trim() || null, node.is_dir);
    if (e.key === 'Escape') onRename(node.path, null, node.is_dir);
  };

  if (node.is_dir) {
    return (
      <div className="tree-dir">
        {!isRoot && (
          isRenaming ? (
            <div className="tree-rename-row">
              <span className="tree-chevron">{expanded ? '▾' : '▸'}</span>
              <input
                ref={renameInputRef}
                className="tree-rename-input"
                defaultValue={initialName}
                onKeyDown={handleRenameKeyDown}
                onBlur={(e) => onRename(node.path, e.currentTarget.value.trim() || null, true)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          ) : (
            <button
              className="tree-dir-label"
              onClick={() => setExpanded((e) => !e)}
              onContextMenu={(e) => onContextMenu(e, node)}
            >
              <span className="tree-chevron">{expanded ? '▾' : '▸'}</span>
              {node.name}
            </button>
          )
        )}
        {(isRoot || expanded) && (
          <div className={isRoot ? 'tree-root-children' : 'tree-children'}>
            {isCreatingHere && (
              <div className="tree-file-rename-wrap">
                <input
                  ref={createInputRef}
                  className="tree-rename-input"
                  placeholder={creatingIn!.type === 'note' ? 'Note name…' : 'Folder name…'}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onCreationDone(node.path, e.currentTarget.value.trim() || null, creatingIn!.type);
                    if (e.key === 'Escape') onCreationDone(node.path, null, creatingIn!.type);
                  }}
                  onBlur={(e) => onCreationDone(node.path, e.currentTarget.value.trim() || null, creatingIn!.type)}
                />
              </div>
            )}
            {node.children.map((child) => (
              <FileTree
                key={child.path}
                node={child}
                activeFilePath={activeFilePath}
                onSelect={onSelect}
                onContextMenu={onContextMenu}
                renamingPath={renamingPath}
                onRename={onRename}
                creatingIn={creatingIn}
                onCreationDone={onCreationDone}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isActive = node.path === activeFilePath;
  const displayName = node.name.replace(/\.md$/, '');

  if (isRenaming) {
    return (
      <div className="tree-file-rename-wrap">
        <input
          ref={renameInputRef}
          className="tree-rename-input"
          defaultValue={displayName}
          onKeyDown={handleRenameKeyDown}
          onBlur={(e) => onRename(node.path, e.currentTarget.value.trim() || null, false)}
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    );
  }

  return (
    <button
      className={`tree-file ${isActive ? 'active' : ''}`}
      onClick={() => onSelect(node.path)}
      onContextMenu={(e) => onContextMenu(e, node)}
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
