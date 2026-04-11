import { useEffect, useRef } from 'react';
import AppShell from './components/Layout/AppShell';
import { ThemeProvider } from './themes/ThemeProvider';
import { useSettingsStore } from './stores/settingsStore';

export default function App() {
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const hasLoadedSettingsRef = useRef(false);

  useEffect(() => {
    if (hasLoadedSettingsRef.current) return;
    hasLoadedSettingsRef.current = true;
    loadSettings();
  }, [loadSettings]);

  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}
