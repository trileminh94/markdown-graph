import { useEffect } from 'react';
import AppShell from './components/Layout/AppShell';
import { ThemeProvider } from './themes/ThemeProvider';
import { useSettingsStore } from './stores/settingsStore';

export default function App() {
  const loadSettings = useSettingsStore((s) => s.loadSettings);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}
