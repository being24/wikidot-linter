import type { SupportedLocale } from "./messages";

export const THEME_STORAGE_KEY = "color-scheme";

export type ThemePreference = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";
export type MetaColorScheme = "light dark" | "light" | "dark";

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  if (raw === "light" || raw === "dark") {
    return raw;
  }
  return "system";
}

export function toMetaColorScheme(preference: ThemePreference): MetaColorScheme {
  if (preference === "system") {
    return "light dark";
  }
  return preference;
}

export function toStorageValue(preference: ThemePreference): ResolvedTheme | null {
  if (preference === "system") {
    return null;
  }
  return preference;
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") {
    return systemPrefersDark ? "dark" : "light";
  }
  return preference;
}

export function formatSystemThemeLabel(
  systemPrefersDark: boolean,
  locale: SupportedLocale = "ja",
): string {
  if (locale === "en") {
    return systemPrefersDark ? "System (Dark)" : "System (Light)";
  }
  return systemPrefersDark ? "システム（ダーク）" : "システム（ライト）";
}
