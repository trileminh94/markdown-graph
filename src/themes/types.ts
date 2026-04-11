export interface Theme {
  id: string;
  name: string;

  // Backgrounds
  bg: string;
  bgSurface: string;
  bgHover: string;

  // Borders
  border: string;

  // Text
  text: string;
  textMuted: string;

  // Accent (primary interactive color)
  accent: string;
  accentDim: string;

  // Status colors
  green: string;
  red: string;
  peach: string;
}
