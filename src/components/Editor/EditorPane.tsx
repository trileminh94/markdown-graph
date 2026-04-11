import { useEffect, useRef, useCallback, useState } from 'react';
import type React from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { markdown } from '@codemirror/lang-markdown';
import { keymap } from '@codemirror/view';
import { defaultKeymap } from '@codemirror/commands';
import { Compartment } from '@codemirror/state';
import { useVaultStore } from '../../stores/vaultStore';
import { useTabStore } from '../../stores/tabStore';
import { WIKI_LINK_CLICK } from './extensions/wikiLink';
import { usePluginRegistry } from '../../plugins/PluginManagerContext';
import { useSettingsStore } from '../../stores/settingsStore';
import { getTheme } from '../../themes';
import BacklinkPanel from './BacklinkPanel';
import Preview from './Preview';
import './EditorPane.css';

import type { FileEntry } from '../../lib/ipc';

type ViewMode = 'editor' | 'preview' | 'split';

export default function EditorPane() {
  const { activeFilePath, activeFileContent, setContent, saveFile } = useVaultStore();
  const { editorTheme, editorFontSize, editorFontFamily } = useSettingsStore();
  const registry = usePluginRegistry();

  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pluginCompartment = useRef(new Compartment());
  const colorCompartment = useRef(new Compartment());
  const fontCompartment = useRef(new Compartment());
  const previewRef = useRef<HTMLDivElement>(null);
  const editorMainRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [splitPos, setSplitPos] = useState<number | null>(null);
  const splitDragRef = useRef<{ startX: number; startPos: number; containerWidth: number } | null>(null);

  // Auto-save after 1 second of inactivity
  const scheduleAutoSave = useCallback((path: string, content: string) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveFile(path, content);
    }, 1000);
  }, [saveFile]);

  // Mount / remount CodeMirror when active file changes
  useEffect(() => {
    if (!editorRef.current) return;

    if (viewRef.current) {
      viewRef.current.destroy();
      viewRef.current = null;
    }

    if (!activeFilePath) return;

    const view = new EditorView({
      doc: activeFileContent,
      extensions: [
        basicSetup,
        markdown(),
        pluginCompartment.current.of(registry.editorExtensions),
        colorCompartment.current.of(buildEditorTheme(editorTheme)),
        fontCompartment.current.of(buildFontTheme(editorFontSize, editorFontFamily)),
        keymap.of([
          ...defaultKeymap,
          {
            key: 'Mod-s',
            run: (v) => {
              const content = v.state.doc.toString();
              if (activeFilePath) saveFile(activeFilePath, content);
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const content = update.state.doc.toString();
            setContent(content);
            if (activeFilePath) scheduleAutoSave(activeFilePath, content);
          }
        }),
      ],
      parent: editorRef.current,
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilePath]);

  // Reconfigure plugin extensions without remounting the editor
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: pluginCompartment.current.reconfigure(registry.editorExtensions),
    });
  }, [registry.editorExtensions]);

  // Reconfigure color theme without remounting the editor
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: colorCompartment.current.reconfigure(buildEditorTheme(editorTheme)),
    });
  }, [editorTheme]);

  // Reconfigure font settings without remounting the editor
  useEffect(() => {
    if (!viewRef.current) return;
    viewRef.current.dispatch({
      effects: fontCompartment.current.reconfigure(buildFontTheme(editorFontSize, editorFontFamily)),
    });
  }, [editorFontSize, editorFontFamily]);

  // Handle wiki-link clicks on the editor DOM
  useEffect(() => {
    const container = editorRef.current;
    if (!container) return;
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ target: string }>;
      navigateToWikiLink(custom.detail.target);
    };
    container.addEventListener(WIKI_LINK_CLICK, handler);
    return () => container.removeEventListener(WIKI_LINK_CLICK, handler);
  }, []);

  // Handle outline panel navigation
  useEffect(() => {
    const handler = (e: Event) => {
      const { line, text } = (e as CustomEvent<{ line: number; text: string }>).detail;

      // Scroll CodeMirror editor to the heading line
      const view = viewRef.current;
      if (view && viewMode !== 'preview') {
        const lineInfo = view.state.doc.line(line);
        view.dispatch({
          effects: EditorView.scrollIntoView(lineInfo.from, { y: 'start', yMargin: 20 }),
          selection: { anchor: lineInfo.from },
        });
        if (viewMode === 'editor') view.focus();
      }

      // Scroll preview to the matching heading element
      const preview = previewRef.current;
      if (preview && viewMode !== 'editor') {
        const headings = preview.querySelectorAll('h1,h2,h3,h4,h5,h6');
        for (const heading of headings) {
          if (heading.textContent?.trim() === text.trim()) {
            heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
            break;
          }
        }
      }
    };
    window.addEventListener('outline:navigate', handler);
    return () => window.removeEventListener('outline:navigate', handler);
  }, [viewMode]);

  const handleSplitResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const container = editorMainRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const currentPos = splitPos ?? rect.width / 2;
    splitDragRef.current = { startX: e.clientX, startPos: currentPos, containerWidth: rect.width };
    const onMove = (ev: MouseEvent) => {
      if (!splitDragRef.current) return;
      const delta = ev.clientX - splitDragRef.current.startX;
      const newPos = Math.max(200, Math.min(
        splitDragRef.current.containerWidth - 200,
        splitDragRef.current.startPos + delta,
      ));
      setSplitPos(newPos);
    };
    const onUp = () => {
      splitDragRef.current = null;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [splitPos]);

  if (!activeFilePath) {
    return (
      <div className="editor-empty">
        <p>Select a file to start editing</p>
      </div>
    );
  }

  return (
    <div className="editor-pane">
      <div className="editor-toolbar">
        <span className="editor-filename">
          {activeFilePath.split('/').pop()?.replace(/\.md$/, '')}
        </span>
        <div className="view-mode-toggle">
          {(['editor', 'split', 'preview'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              className={viewMode === mode ? 'active' : ''}
              onClick={() => { setViewMode(mode); setSplitPos(null); }}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="editor-content">
        <div className="editor-main" ref={editorMainRef}>
          <div
            ref={editorRef}
            className="cm-container"
            style={{
              display: viewMode === 'preview' ? 'none' : 'flex',
              ...(viewMode === 'split' && splitPos !== null
                ? { flex: 'none', width: splitPos }
                : { flex: 1 }),
            }}
          />
          {viewMode === 'split' && (
            <div className="resize-handle resize-handle--col" onMouseDown={handleSplitResizeStart} />
          )}
          {(viewMode === 'preview' || viewMode === 'split') && (
            <Preview
              ref={previewRef}
              content={activeFileContent}
              onWikiLinkClick={(target) => navigateToWikiLink(target)}
              style={{ flex: 1 }}
            />
          )}
        </div>
        <BacklinkPanel filePath={activeFilePath} />
      </div>
    </div>
  );
}

function navigateToWikiLink(target: string) {
  const { fileTree } = useVaultStore.getState();
  if (!fileTree) return;
  const path = findFileByName(fileTree, target);
  if (path) {
    const title = path.split('/').pop()?.replace(/\.md$/, '') ?? target;
    useTabStore.getState().openNoteTab(path, title);
  }
}

function buildFontTheme(fontSize: number, fontFamily: string) {
  return EditorView.theme({
    '&': { height: '100%', fontSize: `${fontSize}px` },
    '.cm-scroller': { overflow: 'auto', fontFamily, scrollbarWidth: 'thin' },
    '.cm-scroller::-webkit-scrollbar': { width: '4px', height: '4px' },
    '.cm-scroller::-webkit-scrollbar-track': { background: 'transparent' },
    '.cm-scroller::-webkit-scrollbar-thumb': { background: 'var(--border)', borderRadius: '2px' },
    '.cm-scroller::-webkit-scrollbar-thumb:hover': { background: 'var(--text-muted)' },
  });
}

function buildEditorTheme(themeId: string) {
  const theme = getTheme(themeId);
  const dark = isDarkTheme(theme.bg);
  return EditorView.theme(
    {
      '&': {
        backgroundColor: theme.bg,
        color: theme.text,
      },
      '.cm-content': {
        caretColor: theme.accent,
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: theme.accent,
      },
      '.cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: theme.accentDim,
      },
      '.cm-gutters': {
        backgroundColor: theme.bgSurface,
        color: theme.textMuted,
        borderRight: `1px solid ${theme.border}`,
      },
      '.cm-activeLine': {
        backgroundColor: theme.bgHover,
      },
      '.cm-activeLineGutter': {
        backgroundColor: theme.bgHover,
      },
      '.cm-panels': {
        backgroundColor: theme.bgSurface,
        color: theme.text,
      },
      '.cm-searchMatch': {
        backgroundColor: theme.accentDim,
        outline: `1px solid ${theme.accent}`,
      },
      '.cm-searchMatch.cm-searchMatch-selected': {
        backgroundColor: theme.accent,
      },
      '.cm-matchingBracket, .cm-nonmatchingBracket': {
        borderBottom: `1px solid ${theme.accent}`,
      },
    },
    { dark },
  );
}

function isDarkTheme(hexColor: string) {
  const hex = hexColor.replace('#', '');
  const normalized =
    hex.length === 3
      ? hex
        .split('')
        .map((c) => `${c}${c}`)
        .join('')
      : hex;
  const value = Number.parseInt(normalized, 16);
  if (Number.isNaN(value)) return true;
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 140;
}

function findFileByName(node: FileEntry, name: string): string | null {
  if (!node.is_dir) {
    const stem = node.name.replace(/\.md$/, '');
    if (stem.toLowerCase() === name.toLowerCase()) return node.path;
  }
  for (const child of node.children) {
    const result = findFileByName(child, name);
    if (result) return result;
  }
  return null;
}
