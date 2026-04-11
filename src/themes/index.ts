export type { Theme } from './types';
export { catppuccinMocha } from './presets/catppuccin-mocha';
export { catppuccinLatte } from './presets/catppuccin-latte';
export { nord } from './presets/nord';
export { dracula } from './presets/dracula';
export { tokyoNight } from './presets/tokyo-night';

import type { Theme } from './types';
import { catppuccinMocha } from './presets/catppuccin-mocha';
import { catppuccinLatte } from './presets/catppuccin-latte';
import { nord } from './presets/nord';
import { dracula } from './presets/dracula';
import { tokyoNight } from './presets/tokyo-night';

export const THEMES: Theme[] = [
  catppuccinMocha,
  catppuccinLatte,
  nord,
  dracula,
  tokyoNight,
];

export const THEME_MAP: Record<string, Theme> = Object.fromEntries(
  THEMES.map((t) => [t.id, t])
);

export function getTheme(id: string): Theme {
  return THEME_MAP[id] ?? catppuccinMocha;
}
