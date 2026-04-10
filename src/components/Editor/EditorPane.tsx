import { useEffect, useRef, useCallback, useState } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import { keymap } from '@codemirror/view';
import { defaultKeymap } from '@codemirror/commands';
import { useVaultStore } from '../../stores/vaultStore';
import { wikiLinkPlugin, wikiLinkTheme, WIKI_LINK_CLICK } from './extensions/wikiLink';
import BacklinkPanel from './BacklinkPanel';
import Preview from './Preview';
import './EditorPane.css';

type ViewMode = 'editor' | 'preview' | 'split';

export default function EditorPane() {
  const { activeFilePath, activeFileContent, setContent, saveFile } = useVaultStore();
  const { setActiveFile } = useVaultStore();
  const editorRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('split');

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

    // Destroy previous editor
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
        oneDark,
        wikiLinkPlugin,
        wikiLinkTheme,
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
        EditorView.theme({
          '&': { height: '100%', fontSize: '14px' },
          '.cm-scroller': { overflow: 'auto', fontFamily: "'JetBrains Mono', 'Fira Code', monospace" },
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

  // Handle wiki-link clicks on the editor DOM
  useEffect(() => {
    const container = editorRef.current;
    if (!container) return;
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ target: string }>;
      // Find the file in the vault by name
      navigateToWikiLink(custom.detail.target, setActiveFile);
    };
    container.addEventListener(WIKI_LINK_CLICK, handler);
    return () => container.removeEventListener(WIKI_LINK_CLICK, handler);
  }, [setActiveFile]);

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
              onClick={() => setViewMode(mode)}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="editor-content">
        <div className="editor-main">
          <div
            ref={editorRef}
            className="cm-container"
            style={{ display: viewMode === 'preview' ? 'none' : 'flex' }}
          />
          {(viewMode === 'preview' || viewMode === 'split') && (
            <Preview
              content={activeFileContent}
              onWikiLinkClick={(target) => navigateToWikiLink(target, setActiveFile)}
              style={{ flex: viewMode === 'split' ? '1' : undefined }}
            />
          )}
        </div>
        <BacklinkPanel filePath={activeFilePath} />
      </div>
    </div>
  );
}

import type { FileEntry } from '../../lib/ipc';

function navigateToWikiLink(
  target: string,
  setActiveFile: (path: string) => Promise<void>
) {
  // Access vault state outside of React render cycle using Zustand's getState
  const { fileTree } = useVaultStore.getState();
  if (!fileTree) return;
  const found = findFileByName(fileTree, target);
  if (found) setActiveFile(found);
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
