import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useCommandStore } from '../../stores/commandStore';
import type { Command } from '../../plugins/types';
import './CommandPalette.css';

interface Props {
  onClose: () => void;
}

export default function CommandPalette({ onClose }: Props) {
  const commands = useCommandStore((s) => s.commands);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  // Flat list of commands matching the current query, sorted by category then name
  const filtered = useMemo<Command[]>(() => {
    const q = query.toLowerCase();
    return Object.values(commands)
      .filter((cmd) => cmd.name.toLowerCase().includes(q) || cmd.category?.toLowerCase().includes(q))
      .sort((a, b) => {
        const ca = a.category ?? '';
        const cb = b.category ?? '';
        if (ca !== cb) return ca.localeCompare(cb);
        return a.name.localeCompare(b.name);
      });
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Keep selected item in view
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const execute = useCallback(
    (index: number) => {
      const cmd = filtered[index];
      if (!cmd) return;
      onClose();
      Promise.resolve(cmd.callback()).catch(console.error);
    },
    [filtered, onClose]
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
      execute(selectedIndex);
    }
  };

  // Build a grouped structure for rendering
  const groups = useMemo(() => {
    const map = new Map<string, Command[]>();
    for (const cmd of filtered) {
      const key = cmd.category ?? '';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(cmd);
    }
    return map;
  }, [filtered]);

  // Flat index → position within the filtered array (needed for selection state)
  let flatIndex = 0;

  return (
    <div className="command-palette-backdrop" onClick={onClose}>
      <div
        className="command-palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <input
          ref={inputRef}
          className="command-palette-input"
          placeholder="Type a command…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="command-palette-list">
          {filtered.length === 0 ? (
            <div className="command-palette-empty">No commands found</div>
          ) : (
            Array.from(groups.entries()).map(([category, cmds]) => (
              <div key={category || '__uncategorized'} className="command-palette-group">
                {category && (
                  <div className="command-palette-category">{category}</div>
                )}
                {cmds.map((cmd) => {
                  const index = flatIndex++;
                  const isSelected = index === selectedIndex;
                  return (
                    <button
                      key={cmd.id}
                      ref={isSelected ? selectedRef : undefined}
                      className={`command-palette-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => execute(index)}
                      onMouseEnter={() => setSelectedIndex(index)}
                    >
                      <span className="command-name">{cmd.name}</span>
                      {cmd.shortcut && (
                        <span className="command-shortcut">{cmd.shortcut}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
