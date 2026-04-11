import { useEffect, useState, useCallback, useRef, type MouseEvent as ReactMouseEvent } from 'react';
import { useVaultStore } from '../../stores/vaultStore';
import { useCommandStore } from '../../stores/commandStore';
import { useTabStore } from '../../stores/tabStore';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useDefaultCommands } from '../../hooks/useDefaultCommands';
import { PluginManagerProvider } from '../../plugins/PluginManagerContext';
import ActivityBar from '../ActivityBar/ActivityBar';
import Sidebar from './Sidebar';
import EditorPane from '../Editor/EditorPane';
import GraphView from '../Graph/GraphView';
import CommandPalette from '../CommandPalette/CommandPalette';
import SettingsModal from '../Settings/SettingsModal';
import QuickOpen from '../QuickOpen/QuickOpen';
import type { Tab } from '../../stores/tabStore';
import './AppShell.css';

export default function AppShell() {
  const { vaultPath, subscribeToFileChanges, activeFilePath, activeFileContent } = useVaultStore();
  const { tabs, activeTabId, openGraphTab, closeTab, setActiveTab } = useTabStore();
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickOpenOpen, setQuickOpenOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isOutlineOpen, setIsOutlineOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(240);
  const [outlineWidth, setOutlineWidth] = useState(280);
  const sidebarDragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const outlineDragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    subscribeToFileChanges().then((fn) => { cleanup = fn; });
    return () => cleanup?.();
  }, [subscribeToFileChanges]);

  // When the active tab switches to a note, save the previous file (if dirty)
  // then load the new file into vaultStore.
  const prevTabIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevTabIdRef.current === activeTabId) return;
    prevTabIdRef.current = activeTabId;

    const vs = useVaultStore.getState();

    // Save unsaved changes before switching away
    if (vs.isDirty && vs.activeFilePath) {
      vs.saveFile(vs.activeFilePath, vs.activeFileContent);
    }

    if (activeTab?.type === 'note' && activeTab.filePath) {
      if (vs.activeFilePath !== activeTab.filePath) {
        vs.setActiveFile(activeTab.filePath);
      }
    }
  }, [activeTabId, activeTab]);

  useDefaultCommands({ setSettingsOpen, setQuickOpenOpen });

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;

    if (mod && e.key === 'p' && !e.shiftKey) {
      e.preventDefault();
      setCommandPaletteOpen((open) => !open);
      return;
    }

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

  useEffect(() => {
    if (activeTab?.type !== 'note') {
      setIsOutlineOpen(false);
    }
  }, [activeTab?.type]);

  const handleSidebarResizeStart = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    sidebarDragRef.current = { startX: e.clientX, startWidth: sidebarWidth };
    const onMove = (ev: globalThis.MouseEvent) => {
      if (!sidebarDragRef.current) return;
      const delta = ev.clientX - sidebarDragRef.current.startX;
      setSidebarWidth(Math.max(160, Math.min(500, sidebarDragRef.current.startWidth + delta)));
    };
    const onUp = () => {
      sidebarDragRef.current = null;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [sidebarWidth]);

  const handleOutlineResizeStart = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    outlineDragRef.current = { startX: e.clientX, startWidth: outlineWidth };
    const onMove = (ev: globalThis.MouseEvent) => {
      if (!outlineDragRef.current) return;
      const delta = outlineDragRef.current.startX - ev.clientX;
      setOutlineWidth(Math.max(160, Math.min(500, outlineDragRef.current.startWidth + delta)));
    };
    const onUp = () => {
      outlineDragRef.current = null;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [outlineWidth]);

  const handleTitleBarMouseDown = useCallback((e: ReactMouseEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('input') ||
      target.closest('textarea') ||
      target.closest('select') ||
      target.closest('a') ||
      target.closest('.tab-item')
    ) {
      return;
    }
    e.preventDefault();
    getCurrentWindow().startDragging().catch(() => undefined);
  }, []);

  return (
    <PluginManagerProvider>
      <div className="app-shell">
        <div className="title-bar-row" onMouseDown={handleTitleBarMouseDown}>
          <div className="traffic-lights-spacer" data-tauri-drag-region onMouseDown={handleTitleBarMouseDown} />
          {vaultPath && (
            <button
              className={`title-bar-icon-btn ${isSidebarCollapsed ? 'active' : ''}`}
              onClick={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
              title={isSidebarCollapsed ? 'Expand vault folder view' : 'Collapse vault folder view'}
            >
              ☰
            </button>
          )}
          {vaultPath && (
            <TabBar
              tabs={tabs}
              activeTabId={activeTabId}
              onActivate={setActiveTab}
              onClose={closeTab}
              onNew={() => setQuickOpenOpen(true)}
            />
          )}
          <div className="title-bar-drag" data-tauri-drag-region onMouseDown={handleTitleBarMouseDown} />
          {vaultPath && activeTab?.type === 'note' && (
            <button
              className={`title-bar-icon-btn ${isOutlineOpen ? 'active' : ''}`}
              onClick={() => setIsOutlineOpen((open) => !open)}
              title={isOutlineOpen ? 'Hide outline' : 'Show outline'}
            >
              Outline
            </button>
          )}
        </div>
        <div className="shell-body">
          <ActivityBar
            onSearch={() => setQuickOpenOpen(true)}
            onGraph={() => openGraphTab()}
            onCommandPalette={() => setCommandPaletteOpen(true)}
            onSettings={() => setSettingsOpen(true)}
          />
          {!isSidebarCollapsed && (
            <>
              <div className="sidebar" style={{ width: sidebarWidth }}>
                <Sidebar />
              </div>
              <div className="resize-handle resize-handle--col" onMouseDown={handleSidebarResizeStart} />
            </>
          )}
          <div className="main-area">
            {vaultPath ? (
              <div className="view-content">
                {activeTab?.type === 'graph' ? (
                  <GraphView />
                ) : activeTab?.type === 'note' ? (
                  <EditorPane />
                ) : (
                  <EmptyArea onOpenFile={() => setQuickOpenOpen(true)} />
                )}
              </div>
            ) : (
              <Welcome
                onSettings={() => setSettingsOpen(true)}
              />
            )}
          </div>
          {isOutlineOpen && activeTab?.type === 'note' && (
            <>
              <div className="resize-handle resize-handle--col" onMouseDown={handleOutlineResizeStart} />
              <div className="outline-shell" style={{ width: outlineWidth }}>
                <OutlinePanel filePath={activeFilePath} content={activeFileContent} />
              </div>
            </>
          )}
        </div>
      </div>

      {commandPaletteOpen && (
        <CommandPalette onClose={() => setCommandPaletteOpen(false)} />
      )}
      {settingsOpen && (
        <SettingsModal onClose={() => setSettingsOpen(false)} />
      )}
      {quickOpenOpen && (
        <QuickOpen onClose={() => setQuickOpenOpen(false)} />
      )}
    </PluginManagerProvider>
  );
}

// ---------------------------------------------------------------------------
// Tab bar
// ---------------------------------------------------------------------------

interface TabBarProps {
  tabs: Tab[];
  activeTabId: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onNew: () => void;
}

function TabBar({ tabs, activeTabId, onActivate, onClose, onNew }: TabBarProps) {
  return (
    <div className="tab-bar">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={`tab-item ${tab.id === activeTabId ? 'active' : ''}`}
          onClick={() => onActivate(tab.id)}
          title={tab.type === 'note' ? tab.filePath : 'Graph view'}
        >
          <span className="tab-icon">{tab.type === 'graph' ? '◎' : '·'}</span>
          <span className="tab-title">{tab.title}</span>
          <button
            className="tab-close"
            onClick={(e) => {
              e.stopPropagation();
              onClose(tab.id);
            }}
            title="Close tab"
          >
            ×
          </button>
        </div>
      ))}
      <button className="tab-new" onClick={onNew} title="Open file (⌘O)">
        +
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty state (no tabs open)
// ---------------------------------------------------------------------------

function EmptyArea({ onOpenFile }: { onOpenFile: () => void }) {
  return (
    <div className="empty-area">
      <p>No file open</p>
      <button onClick={onOpenFile}>Open file</button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Welcome screen (no vault open)
// ---------------------------------------------------------------------------

function Welcome({ onSettings }: { onSettings: () => void }) {
  const { openVaultDialog, savedVaults, openSavedVault, removeSavedVault } = useVaultStore();
  return (
    <div className="welcome">
      <h1>Markdown Graph</h1>
      <p>Open a folder of markdown files to get started.</p>
      <button onClick={openVaultDialog}>Open New Vault</button>
      {savedVaults.length > 0 && (
        <div className="welcome-saved-vaults">
          <div className="welcome-saved-title">Saved vaults</div>
          {savedVaults.map((path) => (
            <div key={path} className="welcome-saved-item">
              <button
                className="welcome-saved-open"
                onClick={() => openSavedVault(path)}
                title={path}
              >
                {path.split('/').pop() || path}
              </button>
              <button
                className="welcome-saved-remove"
                onClick={() => removeSavedVault(path)}
                title="Remove from saved list"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <button className="welcome-settings" onClick={onSettings}>Settings</button>
    </div>
  );
}

interface OutlinePanelProps {
  filePath: string | null;
  content: string;
}

function OutlinePanel({ filePath, content }: OutlinePanelProps) {
  const headings = extractOutlineHeadings(content);

  return (
    <div className="outline-panel">
      <div className="outline-header">Outline</div>
      <div className="outline-content">
        {!filePath ? (
          <div className="outline-empty">No file selected</div>
        ) : headings.length === 0 ? (
          <div className="outline-empty">No headings in this file</div>
        ) : (
          headings.map((heading) => (
            <div
              key={`${heading.line}-${heading.text}`}
              className="outline-item"
              style={{ paddingLeft: `${10 + (heading.level - 1) * 12}px` }}
              title={heading.text}
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent('outline:navigate', {
                    detail: { line: heading.line, text: heading.text },
                  }),
                );
              }}
            >
              {heading.text}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface OutlineHeading {
  level: number;
  text: string;
  line: number;
}

function extractOutlineHeadings(content: string): OutlineHeading[] {
  const lines = content.split('\n');
  const headings: OutlineHeading[] = [];
  let inCodeBlock = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }

    if (inCodeBlock) continue;

    const match = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    if (!match) continue;

    headings.push({
      level: match[1].length,
      text: match[2].trim(),
      line: i + 1,
    });
  }

  return headings;
}

// ---------------------------------------------------------------------------
// Keybinding matcher
// ---------------------------------------------------------------------------

/**
 * Returns true when a KeyboardEvent matches a keybinding string.
 * Format: modifiers joined with "+", followed by a key name.
 * Modifiers: mod (Cmd/Ctrl), shift, alt.
 * Special key names: comma, period, slash, space, enter, escape,
 *   backspace, tab, up, down, left, right.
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
