export const THEME_COOKIE = "p24_theme";
export const THEMES = [
  { id: "potomac", label: "Potomac", tip: "Potomac theme: navy on white" },
  { id: "claude", label: "Claude", tip: "Claude theme: warm cream and clay" },
  { id: "dark", label: "Dark", tip: "Dark theme: easier on the eyes at night" },
] as const;
export type Theme = (typeof THEMES)[number]["id"];

export const parseTheme = (value?: string): Theme => THEMES.find((t) => t.id === value)?.id ?? "potomac";
