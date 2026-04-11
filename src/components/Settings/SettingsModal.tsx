import { useEffect, useState } from 'react';
import { useSettingsStore } from '../../stores/settingsStore';
import { usePluginManager } from '../../plugins/PluginManagerContext';
import { THEMES } from '../../themes';
import type { PluginManifest } from '../../plugins/types';
import './SettingsModal.css';

interface Props {
  onClose: () => void;
}

type Tab = 'appearance' | 'plugins';

export default function SettingsModal({ onClose }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('appearance');

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-sidebar">
          <div className="settings-title">Settings</div>
          <button
            type="button"
            className={activeTab === 'appearance' ? 'active' : ''}
            onClick={() => setActiveTab('appearance')}
          >
            Appearance
          </button>
          <button
            type="button"
            className={activeTab === 'plugins' ? 'active' : ''}
            onClick={() => setActiveTab('plugins')}
          >
            Plugins
          </button>
          <button type="button" className="settings-close-btn" onClick={onClose} title="Close">✕</button>
        </div>
        <div className="settings-content">
          {activeTab === 'appearance' && <AppearanceTab />}
          {activeTab === 'plugins' && <PluginsTab />}
        </div>
      </div>
    </div>
  );
}

function AppearanceTab() {
  const {
    appTheme,
    editorTheme,
    editorFontSize,
    editorFontFamily,
    setAppTheme,
    setEditorTheme,
    setEditorFontSize,
    setEditorFontFamily,
  } = useSettingsStore();

  return (
    <div className="settings-section">
      <h2>Appearance</h2>

      <div className="settings-field">
        <label>App UI theme</label>
        <ThemePicker selectedTheme={appTheme} onSelectTheme={setAppTheme} />
      </div>

      <div className="settings-field">
        <label>Editor theme</label>
        <ThemePicker selectedTheme={editorTheme} onSelectTheme={setEditorTheme} />
      </div>

      <div className="settings-field">
        <label>Editor font size</label>
        <div className="settings-row">
          <input
            type="range"
            min={10}
            max={24}
            value={editorFontSize}
            onChange={(e) => setEditorFontSize(Number(e.target.value))}
          />
          <span className="settings-value">{editorFontSize}px</span>
        </div>
      </div>

      <div className="settings-field">
        <label>Editor font family</label>
        <select
          value={editorFontFamily}
          onChange={(e) => setEditorFontFamily(e.target.value)}
        >
          <option value="monospace">System monospace</option>
          <option value="'JetBrains Mono', monospace">JetBrains Mono</option>
          <option value="'Fira Code', monospace">Fira Code</option>
          <option value="'Cascadia Code', monospace">Cascadia Code</option>
          <option value="'Source Code Pro', monospace">Source Code Pro</option>
        </select>
      </div>
    </div>
  );
}

interface ThemePickerProps {
  selectedTheme: string;
  onSelectTheme: (themeId: string) => void;
}

function ThemePicker({ selectedTheme, onSelectTheme }: ThemePickerProps) {
  return (
    <div className="theme-grid">
      {THEMES.map((t) => (
        <button
          type="button"
          key={t.id}
          className={`theme-card ${selectedTheme === t.id ? 'active' : ''}`}
          onClick={() => onSelectTheme(t.id)}
        >
          <div
            className="theme-preview"
            style={{
              background: t.bg,
              border: `2px solid ${selectedTheme === t.id ? t.accent : t.border}`,
            }}
          >
            <div className="theme-preview-sidebar" style={{ background: t.bgSurface }} />
            <div className="theme-preview-content">
              <div className="theme-preview-line" style={{ background: t.text, width: '60%' }} />
              <div className="theme-preview-line" style={{ background: t.textMuted, width: '80%' }} />
              <div className="theme-preview-line" style={{ background: t.accent, width: '40%' }} />
            </div>
          </div>
          <span
            className="theme-name"
            style={{ color: selectedTheme === t.id ? 'var(--accent)' : 'var(--text-muted)' }}
          >
            {t.name}
          </span>
        </button>
      ))}
    </div>
  );
}

function PluginsTab() {
  const { enabledPlugins, setPluginEnabled, appDataDir } = useSettingsStore();
  const { manager } = usePluginManager();
  const [installedPlugins, setInstalledPlugins] = useState<PluginManifest[]>([]);

  useEffect(() => {
    manager.listInstalled().then(setInstalledPlugins);
  }, [manager]);

  const openPluginsFolder = async () => {
    if (!appDataDir) return;
    try {
      const { mkdir, exists } = await import('@tauri-apps/plugin-fs');
      const pluginsDir = `${appDataDir}/plugins`;
      if (!(await exists(pluginsDir))) {
        await mkdir(pluginsDir, { recursive: true });
      }
      const { revealItemInDir } = await import('@tauri-apps/plugin-opener');
      await revealItemInDir(pluginsDir);
    } catch (e) {
      console.error('Failed to open plugins folder:', e);
    }
  };

  return (
    <div className="settings-section">
      <h2>Plugins</h2>
      <p className="settings-description">
        Install plugins by placing a folder with <code>manifest.json</code> and <code>main.js</code> in your plugins directory.
        Changes take effect on next launch.
      </p>

      <button type="button" className="open-folder-btn" onClick={openPluginsFolder}>
        Open Plugins Folder
      </button>

      {installedPlugins.length === 0 ? (
        <div className="plugins-empty">No user plugins installed.</div>
      ) : (
        <div className="plugin-list">
          {installedPlugins.map((p) => {
            const enabled = enabledPlugins.includes(p.id);
            return (
              <div key={p.id} className="plugin-item">
                <div className="plugin-info">
                  <div className="plugin-name">{p.name}</div>
                  <div className="plugin-meta">
                    v{p.version} · {p.author}
                  </div>
                  <div className="plugin-description">{p.description}</div>
                </div>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setPluginEnabled(p.id, e.target.checked)}
                  />
                  <span className="toggle-slider" />
                </label>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
