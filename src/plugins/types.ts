import type { Extension } from '@codemirror/state';
import type { ComponentType } from 'react';
import type { FileEntry } from '../lib/ipc';

export interface PluginManifest {
  /** Unique slug, e.g. "calendar-plugin" */
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  /** Minimum app version required, e.g. "0.1.0" */
  minAppVersion?: string;
}

export interface SidebarPanel {
  id: string;
  title: string;
  /** SVG path or emoji used as the panel tab icon */
  icon?: string;
  component: ComponentType;
}

export interface Command {
  id: string;
  name: string;
  /** Optional keyboard shortcut description, e.g. "Ctrl+Shift+P" */
  shortcut?: string;
  callback: () => void | Promise<void>;
}

export interface MarkdownProcessor {
  id: string;
  /** Run before HTML is rendered; receives and returns markdown string */
  preprocess?: (markdown: string) => string;
  /** Run after HTML is rendered; receives and returns HTML string */
  postprocess?: (html: string) => string;
}

export interface PluginContext {
  /** Register a CodeMirror Extension (adds to the editor on next mount/reconfigure) */
  registerEditorExtension(ext: Extension): void;

  /** Add a new panel tab to the sidebar */
  registerSidebarPanel(panel: SidebarPanel): void;

  /** Register a command visible in the command palette (Cmd+P) */
  registerCommand(cmd: Command): void;

  /** Hook into the markdown render pipeline */
  registerMarkdownProcessor(proc: MarkdownProcessor): void;

  /** Persist arbitrary plugin data to <app_data_dir>/plugins/<id>/data.json */
  loadData(): Promise<Record<string, unknown>>;
  saveData(data: Record<string, unknown>): Promise<void>;

  /** Read-only vault access */
  vault: {
    read(path: string): Promise<string>;
    getFiles(): Promise<FileEntry[]>;
  };
}

export interface Plugin {
  manifest: PluginManifest;
  onLoad(context: PluginContext): Promise<void>;
  onUnload(): Promise<void>;
}

/** A built-in plugin is identical to a Plugin but imported as a TS module (no dynamic eval) */
export type BuiltinPlugin = Plugin;
