import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useVaultStore } from '../../stores/vaultStore';
import { useTabStore } from '../../stores/tabStore';
import type { FileEntry } from '../../lib/ipc';
import './QuickOpen.css';

interface Props {
  onClose: () => void;
}

interface FileItem {
  path: string;
  title: string;
  /** Path relative to vault root, shown as a hint */
  relativePath: string;
}

function flattenFiles(node: FileEntry, vaultPath: string): FileItem[] {
  const result: FileItem[] = [];
  if (!node.is_dir && node.name.endsWith('.md')) {
    const title = node.name.replace(/\.md$/, '');
    const relativePath = node.path.startsWith(vaultPath + '/')
      ? node.path.slice(vaultPath.length + 1)
      : node.path;
    result.push({ path: node.path, title, relativePath });
  }
  for (const child of node.children) {
    result.push(...flattenFiles(child, vaultPath));
  }
  return result;
}

export default function QuickOpen({ onClose }: Props) {
  const { fileTree, vaultPath } = useVaultStore();
  const openNoteTab = useTabStore((s) => s.openNoteTab);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  const allFiles = useMemo<FileItem[]>(() => {
    if (!fileTree || !vaultPath) return [];
    return flattenFiles(fileTree, vaultPath);
  }, [fileTree, vaultPath]);

  const filtered = useMemo<FileItem[]>(() => {
    const q = query.toLowerCase();
    if (!q) return allFiles;
    return allFiles.filter(
      (f) => f.title.toLowerCase().includes(q) || f.relativePath.toLowerCase().includes(q)
    );
  }, [allFiles, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const open = useCallback(
    (index: number) => {
      const file = filtered[index];
      if (!file) return;
      onClose();
      openNoteTab(file.path, file.title);
    },
    [filtered, onClose, openNoteTab]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      open(selectedIndex);
    }
  };

  return (
    <div className="quick-open-backdrop" onClick={onClose}>
      <div
        className="quick-open"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <input
          ref={inputRef}
          className="quick-open-input"
          placeholder="Search notes…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="quick-open-list">
          {filtered.length === 0 ? (
            <div className="quick-open-empty">
              {allFiles.length === 0 ? 'No vault open' : 'No notes found'}
            </div>
          ) : (
            filtered.map((file, i) => {
              const isSelected = i === selectedIndex;
              return (
                <button
                  key={file.path}
                  ref={isSelected ? selectedRef : undefined}
                  className={`quick-open-item ${isSelected ? 'selected' : ''}`}
                  onClick={() => open(i)}
                  onMouseEnter={() => setSelectedIndex(i)}
                >
                  <span className="quick-open-title">{file.title}</span>
                  <span className="quick-open-path">{file.relativePath}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
