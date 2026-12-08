import { describe, expect, it } from "vitest";
import { detectInitialLocale, getUiStrings, parseStoredLocale } from "../src/core/i18n";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile } from "../src/core/profiles";
import { SAMPLE_DOCUMENTS } from "../src/core/samples";
import { formatSystemThemeLabel } from "../src/core/theme";

describe("i18n", () => {
  it("parses stored locale strictly and detects initial locale from storage or browser language", () => {
    expect(parseStoredLocale("ja")).toBe("ja");
    expect(parseStoredLocale("en")).toBe("en");
    expect(parseStoredLocale("fr")).toBeNull();
    expect(parseStoredLocale(null)).toBeNull();

    expect(detectInitialLocale("en", "ja-JP")).toBe("en");
    expect(detectInitialLocale("ja", "en-US")).toBe("ja");
    expect(detectInitialLocale(null, "ja-JP")).toBe("ja");
    expect(detectInitialLocale(null, "en-US")).toBe("en");
    expect(detectInitialLocale("invalid", "fr-FR")).toBe("en");
    expect(detectInitialLocale(null, "")).toBe("ja");
  });

  it("provides localized labels for all built-in samples and disclaimers in both locales", () => {
    for (const locale of ["ja", "en"] as const) {
      const ui = getUiStrings(locale);
      for (const sample of SAMPLE_DOCUMENTS) {
        expect(ui.sampleNames[sample.id]).toBeTruthy();
      }
      expect(ui.footerDisclaimerPrefix.length).toBeGreaterThan(0);
      expect(ui.footerDisclaimerSuffix).toContain("Wikidot");
    }
  });

  it("formats system theme labels in Japanese and English", () => {
    expect(formatSystemThemeLabel(false, "ja")).toBe("システム（ライト）");
    expect(formatSystemThemeLabel(true, "ja")).toBe("システム（ダーク）");
    expect(formatSystemThemeLabel(false, "en")).toBe("System (Light)");
    expect(formatSystemThemeLabel(true, "en")).toBe("System (Dark)");
  });

  it("emits localized lint diagnostics for ja and en locales", () => {
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === "lint-demo");
    expect(sample).toBeDefined();

    const scpJpConfig = createLintConfigForProfile("scp-jp");
    const jaIssues = analyzeDocument(sample!.source, scpJpConfig, "ja");
    const enIssues = analyzeDocument(sample!.source, scpJpConfig, "en");

    expect(enIssues.length).toBe(jaIssues.length);
    expect(jaIssues.some((i) => i.message.includes("全角文字"))).toBe(true);
    expect(enIssues.some((i) => i.message.includes("Full-width character"))).toBe(true);
    expect(enIssues.some((i) => i.message.includes("Cross-site include"))).toBe(true);
  });
});
