import { useEffect, useLayoutEffect, useRef } from 'react';
import { useSettingsStore } from '../stores/settingsStore';
import { getTheme } from './index';

/**
 * Injects the active theme's colors as CSS custom properties on :root.
 * Also loads any user CSS snippets from <app_data_dir>/themes/*.css.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { appTheme: themeId, appDataDir, loaded } = useSettingsStore();
  const styleRef = useRef<HTMLStyleElement | null>(null);
  const snippetRef = useRef<HTMLStyleElement | null>(null);

  // Inject theme CSS variables synchronously before paint to avoid flash
  useLayoutEffect(() => {
    const theme = getTheme(themeId);

    if (!styleRef.current) {
      styleRef.current = document.createElement('style');
      styleRef.current.id = 'app-theme';
      document.head.appendChild(styleRef.current);
    }

    styleRef.current.textContent = `
:root {
  --bg: ${theme.bg};
  --bg-surface: ${theme.bgSurface};
  --bg-hover: ${theme.bgHover};
  --border: ${theme.border};
  --text: ${theme.text};
  --text-muted: ${theme.textMuted};
  --accent: ${theme.accent};
  --accent-dim: ${theme.accentDim};
  --green: ${theme.green};
  --red: ${theme.red};
  --peach: ${theme.peach};
}`.trim();
  }, [themeId]);

  // Load CSS snippets from <app_data_dir>/themes/ after settings are loaded
  useEffect(() => {
    if (!loaded || !appDataDir) return;

    loadSnippets(appDataDir).then((css) => {
      if (!css) return;
      if (!snippetRef.current) {
        snippetRef.current = document.createElement('style');
        snippetRef.current.id = 'app-theme-snippets';
        document.head.appendChild(snippetRef.current);
      }
      snippetRef.current.textContent = css;
    });
  }, [loaded, appDataDir]);

  // Cleanup on unmount.
  // Must null out the refs after removal so that if React remounts the component
  // (e.g. in StrictMode) the useLayoutEffect above recreates the <style> element
  // in the document rather than writing to a detached node.
  useEffect(() => {
    return () => {
      styleRef.current?.remove();
      styleRef.current = null;
      snippetRef.current?.remove();
      snippetRef.current = null;
    };
  }, []);

  return <>{children}</>;
}

async function loadSnippets(appDataDir: string): Promise<string> {
  try {
    const { readDir, readTextFile, exists } = await import('@tauri-apps/plugin-fs');
    const themesDir = `${appDataDir}/themes`;
    const dirExists = await exists(themesDir);
    if (!dirExists) return '';

    const entries = await readDir(themesDir);
    const cssFiles = entries.filter((e) => e.name?.endsWith('.css'));

    const parts = await Promise.all(
      cssFiles.map((e) => readTextFile(`${themesDir}/${e.name}`))
    );
    return parts.join('\n');
  } catch {
    return '';
  }
}
