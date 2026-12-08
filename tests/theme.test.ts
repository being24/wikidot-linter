import { describe, expect, it } from "vitest";
import {
  formatSystemThemeLabel,
  parseThemePreference,
  resolveEffectiveTheme,
  toMetaColorScheme,
  toStorageValue,
} from "../src/core/theme";

describe("theme", () => {
  it("parses valid preferences and falls back to system for null or invalid values", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
    expect(parseThemePreference(null)).toBe("system");
    expect(parseThemePreference(undefined)).toBe("system");
    expect(parseThemePreference("")).toBe("system");
    expect(parseThemePreference("sepia")).toBe("system");
  });

  it("maps preferences to meta[name=color-scheme] content and storage values", () => {
    expect(toMetaColorScheme("system")).toBe("light dark");
    expect(toMetaColorScheme("light")).toBe("light");
    expect(toMetaColorScheme("dark")).toBe("dark");

    expect(toStorageValue("system")).toBeNull();
    expect(toStorageValue("light")).toBe("light");
    expect(toStorageValue("dark")).toBe("dark");
  });

  it("resolves effective theme and system option label", () => {
    expect(resolveEffectiveTheme("system", false)).toBe("light");
    expect(resolveEffectiveTheme("system", true)).toBe("dark");
    expect(resolveEffectiveTheme("light", true)).toBe("light");
    expect(resolveEffectiveTheme("dark", false)).toBe("dark");

    expect(formatSystemThemeLabel(false)).toBe("システム（ライト）");
    expect(formatSystemThemeLabel(true)).toBe("システム（ダーク）");
  });
});
