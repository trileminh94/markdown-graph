import { create } from 'zustand';
import { readTextFile, writeTextFile, mkdir, exists } from '@tauri-apps/plugin-fs';
import { ipc } from '../lib/ipc';

export interface Settings {
  appTheme: string;
  editorTheme: string;
  enabledPlugins: string[];
  editorFontSize: number;
  editorFontFamily: string;
}

const DEFAULT_SETTINGS: Settings = {
  appTheme: 'catppuccin-mocha',
  editorTheme: 'catppuccin-mocha',
  enabledPlugins: [],
  editorFontSize: 14,
  editorFontFamily: 'monospace',
};

const SETTINGS_FILENAME = 'settings.json';

interface SettingsState extends Settings {
  appDataDir: string | null;
  loaded: boolean;

  loadSettings: () => Promise<void>;
  setAppTheme: (theme: string) => void;
  setEditorTheme: (theme: string) => void;
  setEditorFontSize: (size: number) => void;
  setEditorFontFamily: (family: string) => void;
  setPluginEnabled: (pluginId: string, enabled: boolean) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave(getState: () => SettingsState) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const state = getState();
    if (state.appDataDir) {
      persistSettings(state.appDataDir, state);
    }
  }, 500);
}

async function persistSettings(appDataDir: string, state: SettingsState) {
  const settings: Settings = {
    appTheme: state.appTheme,
    editorTheme: state.editorTheme,
    enabledPlugins: state.enabledPlugins,
    editorFontSize: state.editorFontSize,
    editorFontFamily: state.editorFontFamily,
  };
  try {
    await writeTextFile(
      `${appDataDir}/${SETTINGS_FILENAME}`,
      JSON.stringify(settings, null, 2),
    );
  } catch (e) {
    console.error('[settings] Failed to save:', e);
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  appDataDir: null,
  loaded: false,

  loadSettings: async () => {
    try {
      const appDataDir = await ipc.getAppDataDir();
      set({ appDataDir });

      // Ensure the app data directory exists
      const dirExists = await exists(appDataDir);
      if (!dirExists) {
        await mkdir(appDataDir, { recursive: true });
      }

      const settingsPath = `${appDataDir}/${SETTINGS_FILENAME}`;
      const fileExists = await exists(settingsPath);

      if (fileExists) {
        const raw = await readTextFile(settingsPath);
        const parsed = JSON.parse(raw) as Partial<Settings> & { theme?: string };
        const legacyTheme = parsed.theme ?? DEFAULT_SETTINGS.appTheme;
        set({
          appTheme: parsed.appTheme ?? legacyTheme,
          editorTheme: parsed.editorTheme ?? legacyTheme,
          enabledPlugins: parsed.enabledPlugins ?? DEFAULT_SETTINGS.enabledPlugins,
          editorFontSize: parsed.editorFontSize ?? DEFAULT_SETTINGS.editorFontSize,
          editorFontFamily: parsed.editorFontFamily ?? DEFAULT_SETTINGS.editorFontFamily,
          loaded: true,
        });
      } else {
        set({ loaded: true });
      }
    } catch (e) {
      console.error('[settings] Failed to load:', e);
      set({ loaded: true });
    }
  },

  setAppTheme: (appTheme) => {
    set({ appTheme });
    scheduleSave(get);
  },

  setEditorTheme: (editorTheme) => {
    set({ editorTheme });
    scheduleSave(get);
  },

  setEditorFontSize: (editorFontSize) => {
    set({ editorFontSize });
    scheduleSave(get);
  },

  setEditorFontFamily: (editorFontFamily) => {
    set({ editorFontFamily });
    scheduleSave(get);
  },

  setPluginEnabled: (pluginId, enabled) => {
    set((state) => ({
      enabledPlugins: enabled
        ? [...state.enabledPlugins, pluginId]
        : state.enabledPlugins.filter((id) => id !== pluginId),
    }));
    scheduleSave(get);
  },
}));
