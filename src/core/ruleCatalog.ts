// 無視の指示（wdlint-disable ...）で指定できるルール名。綴りの誤りを検出するための一覧で、
// tests/ruleCatalog.test.ts が、サンプルで実際に出る指摘のカテゴリ・code がすべて含まれることを確認する。
const RULE_CATEGORIES = [
  "parser",
  "fullwidth-syntax",
  "wikidot-pitfall",
  "cross-site-include",
  "credit-unclosed",
  "credit-unmatched-end",
  "credit-missing-field",
  "credit-empty-field",
  "site-policy",
  "format-style",
  "ignore-directive",
] as const;

const ISSUE_CODES = [
  // 構文の診断（@wdprlib/parser）
  "unclosed-block",
  "unclosed-comment",
  "inline-block-element",
  "unmatched-close-tag",
  "html-block-disabled",
  // 全角
  "fullwidth-bracket",
  "fullwidth-char",
  // Wikidot 構文の落とし穴
  "unclosed-bracket",
  "include-trailing-space",
  "quote-missing-space",
  "standalone-block-trailing-space",
  "standalone-block-inline-text",
  "forced-break-trailing-space",
  "nested-collapsible",
  "include-in-code",
  "module-embedded-block",
  "listpages-order-asc",
  "listpages-missing-url-attr-prefix",
  "css-import-unescaped-amp",
  "deprecated-embedaudio",
  // サイト運用・インクルード・クレジット
  "cross-site-include",
  "credit-unclosed",
  "credit-unmatched-end",
  "credit-missing-field",
  "credit-empty-field",
  "credit-missing-title",
  "credit-missing-author",
  "credit-missing-year",
  "credit-empty-title",
  "credit-empty-author",
  "credit-empty-year",
  "scp-jp-standalone-rate",
  "jstyles-plain-teletype",
  "audio-player-autoplay",
  "http-resource-in-syntax",
  // 書式規約
  "label-colon-space",
  "fullwidth-number",
  "redaction-char",
  "blank-line-before-label",
  "paragraph-indent",
  "punctuation",
  // 無視の指示
  "unknown-rule",
] as const;

export const KNOWN_RULE_NAMES: ReadonlySet<string> = new Set<string>([...RULE_CATEGORIES, ...ISSUE_CODES]);
