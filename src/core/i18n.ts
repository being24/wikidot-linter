import type { LintSeverity } from "./linterCore";
import { resolveLocale, type SupportedLocale } from "./messages";
import type { SiteProfileId } from "./profiles";

export const LOCALE_STORAGE_KEY = "wikidot-linter-locale";

export interface UiStrings {
  readonly locale: SupportedLocale;
  readonly pageTitle: string;
  readonly languageLabel: string;
  readonly themeLabel: string;
  readonly themeLight: string;
  readonly themeDark: string;
  readonly sampleLabel: string;
  readonly samplePlaceholder: string;
  readonly sampleNames: Readonly<Record<string, string>>;
  readonly btnFormat: string;
  readonly btnFixAll: (count: number) => string;
  readonly btnClear: string;
  readonly btnCopy: string;
  readonly copySuccess: string;
  readonly copyFallback: string;
  readonly editorHeading: string;
  readonly editorAriaLabel: string;
  readonly metricBodyChars: (total: number) => string;
  readonly metricSelectionChars: (selected: number) => string;
  readonly metricLines: (count: number) => string;
  readonly diagnosticsHeading: string;
  readonly profileLabel: string;
  readonly profileNames: Readonly<Record<SiteProfileId, string>>;
  readonly rulesSummary: string;
  readonly ruleParser: string;
  readonly ruleFullwidth: string;
  readonly rulePitfalls: string;
  readonly ruleCrossSiteInclude: (profile: SiteProfileId) => string;
  readonly ruleCredit: string;
  readonly ruleSitePolicy: (profile: SiteProfileId) => string;
  readonly ruleFormat: string;
  readonly summaryError: (count: number) => string;
  readonly summaryWarning: (count: number) => string;
  readonly summaryInfo: (count: number) => string;
  readonly severityLabel: (severity: LintSeverity) => string;
  readonly btnFixSingle: string;
  readonly btnIgnore: string;
  readonly btnIgnoreTitle: string;
  readonly emptyPrompt: string;
  readonly emptyLoadSample: string;
  readonly noIssues: string;
  readonly footerPrivacy: string;
  readonly footerDisclaimerPrefix: string;
  readonly footerDisclaimerSuffix: string;
}

export function parseStoredLocale(raw: string | null | undefined): SupportedLocale | null {
  if (raw === "ja" || raw === "en") {
    return raw;
  }
  return null;
}

export function detectInitialLocale(
  stored: string | null | undefined,
  browserLanguage: string | null | undefined,
): SupportedLocale {
  const fromStorage = parseStoredLocale(stored);
  if (fromStorage != null) {
    return fromStorage;
  }
  if (browserLanguage == null || browserLanguage.trim().length === 0) {
    return "ja";
  }
  return resolveLocale(browserLanguage);
}

const JA_UI_STRINGS: UiStrings = {
  locale: "ja",
  pageTitle: "Wikidot Linter",
  languageLabel: "表示言語",
  themeLabel: "カラーテーマ",
  themeLight: "ライト",
  themeDark: "ダーク",
  sampleLabel: "サンプルを読み込む",
  samplePlaceholder: "サンプルを読み込む",
  sampleNames: {
    "generic-wikidot": "汎用 Wikidot サンプル（構文・全角チェック）",
    "lint-demo": "SCP-JP 全ルール確認サンプル（修正対象あり）",
    "clean-jp": "標準 SCP-JP 記事（問題なし）",
    "translation-check": "翻訳記事チェック（:scp-wiki:・クレモジ確認）",
    "pitfalls-demo": "Wikidot 落とし穴・運用ルール確認サンプル",
    "format-demo": "書式規約・無視の指示の確認サンプル",
  },
  btnFormat: "整形",
  btnFixAll: (count) => (count > 0 ? `すべて修正 (${count})` : "すべて修正"),
  btnClear: "消去",
  btnCopy: "コピー",
  copySuccess: "コピーしました",
  copyFallback: "コピーできませんでした。選択状態からコピーしてください",
  editorHeading: "ソース",
  editorAriaLabel: "Wikidot ソース",
  metricBodyChars: (total) => `本文 ${total.toLocaleString("ja-JP")}文字`,
  metricSelectionChars: (selected) => `選択 ${selected.toLocaleString("ja-JP")}文字`,
  metricLines: (count) => `${count.toLocaleString("ja-JP")}行`,
  diagnosticsHeading: "検査結果",
  profileLabel: "対象サイト",
  profileNames: {
    generic: "汎用 Wikidot",
    "scp-jp": "SCP-JP",
    "scp-en": "SCP-EN",
  },
  rulesSummary: "検査ルール",
  ruleParser: "構文エラー",
  ruleFullwidth: "構文内の全角文字",
  rulePitfalls: "Wikidot 構文の落とし穴",
  ruleCrossSiteInclude: (profile) => {
    switch (profile) {
      case "scp-jp":
        return ":scp-wiki: → :scp-jp: インクルード";
      case "scp-en":
        return ":scp-jp: → :scp-wiki: インクルード";
      case "generic":
        return "他サイトインクルード（SCP プロファイル時）";
    }
  },
  ruleCredit: "クレジットモジュール",
  ruleSitePolicy: (profile) => {
    switch (profile) {
      case "scp-jp":
        return "SCP-JP 運用・CSS ポリシー";
      case "scp-en":
        return "SCP-EN 運用・CSS ポリシー";
      case "generic":
        return "サイト運用ルール（SCP プロファイル時）";
    }
  },
  ruleFormat: "書式規約（SCP-JP 記事標準テンプレート）",
  summaryError: (count) => `エラー ${count}`,
  summaryWarning: (count) => `警告 ${count}`,
  summaryInfo: (count) => `情報 ${count}`,
  severityLabel: (severity) => {
    switch (severity) {
      case "error":
        return "エラー";
      case "warning":
        return "警告";
      case "info":
        return "情報";
    }
  },
  btnFixSingle: "修正",
  btnIgnore: "無視",
  btnIgnoreTitle: "この指摘を無視する（行末に wdlint-disable-line のコメントを追加します）",
  emptyPrompt: "ソースを入力してください",
  emptyLoadSample: "サンプルを読み込む",
  noIssues: "問題は見つかりませんでした",
  footerPrivacy: "ソースはブラウザ内だけで処理され、外部に送信されません",
  footerDisclaimerPrefix: "構文解析には ",
  footerDisclaimerSuffix:
    " を使用しているため、実際の Wikidot の解釈・表示と異なる場合があります",
};

const EN_UI_STRINGS: UiStrings = {
  locale: "en",
  pageTitle: "Wikidot Linter",
  languageLabel: "Language",
  themeLabel: "Color theme",
  themeLight: "Light",
  themeDark: "Dark",
  sampleLabel: "Load sample",
  samplePlaceholder: "Load sample",
  sampleNames: {
    "generic-wikidot": "Generic Wikidot sample (syntax & full-width)",
    "lint-demo": "SCP-JP all-rules demo (with fixable issues)",
    "clean-jp": "Standard SCP-JP article (clean)",
    "translation-check": "Translation check (:scp-wiki: & credit)",
    "pitfalls-demo": "Wikidot pitfalls & policy demo",
    "format-demo": "Format conventions & ignore directives demo",
  },
  btnFormat: "Format",
  btnFixAll: (count) => (count > 0 ? `Fix all (${count})` : "Fix all"),
  btnClear: "Clear",
  btnCopy: "Copy",
  copySuccess: "Copied",
  copyFallback: "Copy failed. Copy the selected text manually.",
  editorHeading: "Source",
  editorAriaLabel: "Wikidot source",
  metricBodyChars: (total) => `Body ${total.toLocaleString("en-US")} chars`,
  metricSelectionChars: (selected) => `Selected ${selected.toLocaleString("en-US")} chars`,
  metricLines: (count) => `${count.toLocaleString("en-US")} ${count === 1 ? "line" : "lines"}`,
  diagnosticsHeading: "Diagnostics",
  profileLabel: "Target site",
  profileNames: {
    generic: "Generic Wikidot",
    "scp-jp": "SCP-JP",
    "scp-en": "SCP-EN",
  },
  rulesSummary: "Lint rules",
  ruleParser: "Syntax errors",
  ruleFullwidth: "Full-width chars in syntax",
  rulePitfalls: "Wikidot syntax pitfalls",
  ruleCrossSiteInclude: (profile) => {
    switch (profile) {
      case "scp-jp":
        return ":scp-wiki: → :scp-jp: includes";
      case "scp-en":
        return ":scp-jp: → :scp-wiki: includes";
      case "generic":
        return "Cross-site includes (SCP profiles)";
    }
  },
  ruleCredit: "Credit module",
  ruleSitePolicy: (profile) => {
    switch (profile) {
      case "scp-jp":
        return "SCP-JP policy & best practices";
      case "scp-en":
        return "SCP-EN policy & best practices";
      case "generic":
        return "Site policy rules (SCP profiles)";
    }
  },
  ruleFormat: "Format conventions (SCP-JP article template)",
  summaryError: (count) => `Errors ${count}`,
  summaryWarning: (count) => `Warnings ${count}`,
  summaryInfo: (count) => `Info ${count}`,
  severityLabel: (severity) => {
    switch (severity) {
      case "error":
        return "Error";
      case "warning":
        return "Warning";
      case "info":
        return "Info";
    }
  },
  btnFixSingle: "Fix",
  btnIgnore: "Ignore",
  btnIgnoreTitle: "Ignore this issue (adds a wdlint-disable-line comment at the end of the line)",
  emptyPrompt: "Enter Wikidot source to inspect",
  emptyLoadSample: "Load sample",
  noIssues: "No issues found",
  footerPrivacy: "Source is processed locally in your browser and never sent to any server.",
  footerDisclaimerPrefix: "Syntax analysis relies on ",
  footerDisclaimerSuffix:
    " and may differ from actual Wikidot parsing or rendering.",
};

export function getUiStrings(locale: SupportedLocale): UiStrings {
  return locale === "ja" ? JA_UI_STRINGS : EN_UI_STRINGS;
}
