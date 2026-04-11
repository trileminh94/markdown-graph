import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useCommandStore } from '../../stores/commandStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { THEMES } from '../../themes';
import type { Command } from '../../plugins/types';
import './CommandPalette.css';

interface Props {
  onClose: () => void;
}

type ThemeMode = 'app' | 'editor' | null;

export default function CommandPalette({ onClose }: Props) {
  const commands = useCommandStore((s) => s.commands);
  const { appTheme, editorTheme, setAppTheme, setEditorTheme } = useSettingsStore();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [themeMode, setThemeMode] = useState<ThemeMode>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const originalThemeRef = useRef<string | null>(null);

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

  const filteredThemes = useMemo(() => {
    const q = query.toLowerCase();
    return THEMES.filter((theme) => theme.name.toLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [themeMode]);

  useEffect(() => {
    if (!themeMode) return;
    const selectedTheme = filteredThemes[selectedIndex];
    if (!selectedTheme) return;
    if (themeMode === 'app') {
      setAppTheme(selectedTheme.id);
    } else {
      setEditorTheme(selectedTheme.id);
    }
  }, [themeMode, filteredThemes, selectedIndex, setAppTheme, setEditorTheme]);

  const closePalette = useCallback(
    (commit: boolean) => {
      if (!commit && themeMode && originalThemeRef.current) {
        if (themeMode === 'app') {
          setAppTheme(originalThemeRef.current);
        } else {
          setEditorTheme(originalThemeRef.current);
        }
      }
      onClose();
    },
    [onClose, setAppTheme, setEditorTheme, themeMode]
  );

  const enterThemeMode = useCallback(
    (mode: Exclude<ThemeMode, null>) => {
      originalThemeRef.current = mode === 'app' ? appTheme : editorTheme;
      setThemeMode(mode);
      setQuery('');
      setSelectedIndex(0);
    },
    [appTheme, editorTheme]
  );

  const execute = useCallback(
    (index: number) => {
      if (themeMode) {
        const selectedTheme = filteredThemes[index];
        if (!selectedTheme) return;
        // Explicitly apply the selected theme before closing — the preview useEffect
        // runs asynchronously after paint, so it may not have fired yet if the user
        // clicked directly (especially for app theme where the preview is hidden
        // behind the palette backdrop).
        if (themeMode === 'app') {
          setAppTheme(selectedTheme.id);
        } else {
          setEditorTheme(selectedTheme.id);
        }
        closePalette(true);
        return;
      }
      const cmd = filtered[index];
      if (!cmd) return;
      if (cmd.id === 'theme.select-app-ui') {
        enterThemeMode('app');
        return;
      }
      if (cmd.id === 'theme.select-editor') {
        enterThemeMode('editor');
        return;
      }
      onClose();
      Promise.resolve(cmd.callback()).catch(console.error);
    },
    [closePalette, enterThemeMode, filtered, filteredThemes, onClose, setAppTheme, setEditorTheme, themeMode]
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const activeListLength = themeMode ? filteredThemes.length : filtered.length;
    if (e.key === 'Escape') {
      closePalette(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, Math.max(activeListLength - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      execute(selectedIndex);
    }
  };

  const groups = useMemo(() => {
    const map = new Map<string, Command[]>();
    for (const cmd of filtered) {
      const key = cmd.category ?? '';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(cmd);
    }
    return map;
  }, [filtered]);

  let flatIndex = 0;

  return (
    <div className="command-palette-backdrop" onClick={() => closePalette(false)}>
      <div
        className="command-palette"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <input
          ref={inputRef}
          className="command-palette-input"
          placeholder={themeMode ? 'Type a theme…' : 'Type a command…'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="command-palette-list">
          {themeMode ? (
            filteredThemes.length === 0 ? (
              <div className="command-palette-empty">No themes found</div>
            ) : (
              <div className="command-palette-group">
                <div className="command-palette-category">
                  {themeMode === 'app' ? 'App UI Theme' : 'Editor Theme'}
                </div>
                {filteredThemes.map((theme, index) => {
                  const isSelected = index === selectedIndex;
                  const isActive = (themeMode === 'app' ? appTheme : editorTheme) === theme.id;
                  return (
                    <button
                      key={theme.id}
                      ref={isSelected ? selectedRef : undefined}
                      className={`command-palette-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => execute(index)}
                      onMouseEnter={() => setSelectedIndex(index)}
                    >
                      <span className="command-name">{theme.name}</span>
                      {isActive && <span className="command-shortcut">Active</span>}
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            filtered.length === 0 ? (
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
            )
          )}
        </div>
      </div>
    </div>
  );
}
