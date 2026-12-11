import type { LintIssue, LintSeverity } from "./linterCore";
import type { Messages } from "./messages";
import {
  isOffsetInRanges,
  offsetToLineColumn,
  type LineIndex,
  type OffsetSpan,
  type ProtectedRange,
} from "./protectedRanges";

// SCP-JP の「記事標準テンプレートガイド」（OPEN DB の standard-template）の書式の決まり。

const LABELS = ["アイテム番号", "オブジェクトクラス", "特別収容プロトコル", "説明", "補遺"] as const;
const LABEL_PATTERN = LABELS.join("|");
const LABEL_REGEX = new RegExp(`\\*\\*(${LABEL_PATTERN})([:：])\\*\\*`, "g");
const LABEL_LINE_REGEX = new RegExp(`^[ \\t]*(?:--)?\\*\\*(${LABEL_PATTERN})[:：]\\*\\*`);
// 前の行がタグ（複数行の include の末尾を含む）で終わっているときは、画像ブロックなどの直下とみなして対象外にする
const TAG_END_LINE_REGEX = /\]\]\s*(?:\[!--[\s\S]*?--\]\s*)*$/;

const FULLWIDTH_DIGITS = "０１２３４５６７８９";
const SCP_NUMBER_REGEX = /SCP[-－](?:[0-9０-９]+)(?:[-－](?:JP|[A-Z0-9０-９]+))*/g;
const SITE_NUMBER_REGEX = /サイト[-－]?[0-9０-９]+/g;
const LEVEL_NUMBER_REGEX = /レベル[0-9０-９]+/g;
const REDACTION_REGEX = /[■▪▇▉◼◾]{2,}/g;
const JAPANESE = "\\u3040-\\u30ff\\u3400-\\u9fff々ー";
const PUNCTUATION_REGEX = new RegExp(`(?<=[${JAPANESE}])([，．])`, "g");

const EXCLUDED_REGEXES: readonly RegExp[] = [
  /\[\[\[[^\]\n]*\]\]\]/g,
  /\[\[[^\]]*\]\]/g,
  /https?:\/\/[^\s\]|]+/g,
];

function toHalfwidthNumber(text: string): string {
  return text
    .replace(/[０-９]/g, (digit) => String(FULLWIDTH_DIGITS.indexOf(digit)))
    .replace(/－/g, "-");
}

function hasFullwidthNumberChar(text: string): boolean {
  return /[０-９－]/.test(text);
}

export function collectFormatStyleIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  // タグ・リンク・URL の中は対象外にする（属性値や参照先は書式の対象ではない）
  const excluded: OffsetSpan[] = [...protectedRanges];
  for (const regex of EXCLUDED_REGEXES) {
    for (const match of source.matchAll(regex)) {
      excluded.push({ start: match.index, end: match.index + match[0].length });
    }
  }
  excluded.sort((a, b) => a.start - b.start);
  const isExcluded = (offset: number): boolean => excluded.some((span) => offset >= span.start && offset < span.end);

  const push = (
    code: string,
    severity: LintSeverity,
    message: string,
    start: number,
    end: number,
    replacement: string,
  ): void => {
    issues.push({
      ruleId: "format-style",
      code,
      severity,
      message,
      start: offsetToLineColumn(lineIndex, start),
      end: offsetToLineColumn(lineIndex, end),
      fix: { kind: "format-fix", replacement },
    });
  };

  collectLabelColonSpace(source, isExcluded, messages, push);
  collectFullwidthNumbers(source, isExcluded, messages, push);
  collectRedactionChars(source, isExcluded, messages, push);
  collectLineRules(source, lineIndex, protectedRanges, isExcluded, messages, push);
  collectPunctuation(source, isExcluded, messages, push);
}

type Push = (
  code: string,
  severity: LintSeverity,
  message: string,
  start: number,
  end: number,
  replacement: string,
) => void;

function collectLabelColonSpace(
  source: string,
  isExcluded: (offset: number) => boolean,
  messages: Messages,
  push: Push,
): void {
  for (const match of source.matchAll(LABEL_REGEX)) {
    if (isExcluded(match.index)) {
      continue;
    }
    const label = match[1] ?? "";
    const colonOffset = match.index + 2 + label.length;
    const end = match.index + match[0].length;
    const next = source[end];
    const fullwidthColon = match[2] === "：";
    const needsSpace = !(next === undefined || next === "\n" || next === "\r" || next === " ");
    if (!fullwidthColon && !needsSpace) {
      continue;
    }

    // 全角コロンと空白の不足が重なっても、1 つの指摘・1 つの修正にまとめる
    const start = fullwidthColon ? colonOffset : end;
    const stop = next === "　" ? end + 1 : end;
    const replacement = `${fullwidthColon ? ":**" : ""}${needsSpace ? " " : ""}`;
    push("label-colon-space", "warning", messages.lint.formatLabelColonSpace(label), start, stop, replacement);
  }
}

function collectFullwidthNumbers(
  source: string,
  isExcluded: (offset: number) => boolean,
  messages: Messages,
  push: Push,
): void {
  for (const regex of [SCP_NUMBER_REGEX, SITE_NUMBER_REGEX, LEVEL_NUMBER_REGEX]) {
    for (const match of source.matchAll(regex)) {
      if (isExcluded(match.index) || !hasFullwidthNumberChar(match[0])) {
        continue;
      }
      const fixed = toHalfwidthNumber(match[0]);
      push(
        "fullwidth-number",
        "warning",
        messages.lint.formatFullwidthNumber(match[0], fixed),
        match.index,
        match.index + match[0].length,
        fixed,
      );
    }
  }
}

function collectRedactionChars(
  source: string,
  isExcluded: (offset: number) => boolean,
  messages: Messages,
  push: Push,
): void {
  for (const match of source.matchAll(REDACTION_REGEX)) {
    if (isExcluded(match.index)) {
      continue;
    }
    push(
      "redaction-char",
      "warning",
      messages.lint.formatRedactionChar,
      match.index,
      match.index + match[0].length,
      "█".repeat(match[0].length),
    );
  }
}

function collectLineRules(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  isExcluded: (offset: number) => boolean,
  messages: Messages,
  push: Push,
): void {
  const lines = source.split("\n");
  for (let line = 0; line < lines.length; line += 1) {
    const text = lines[line] ?? "";
    const lineStart = lineIndex.lineStarts[line] ?? 0;
    if (isOffsetInRanges(lineStart, protectedRanges)) {
      continue;
    }

    const label = LABEL_LINE_REGEX.exec(text);
    if (label != null && line > 0) {
      const previous = (lines[line - 1] ?? "").replace(/\r$/, "");
      if (previous.trim().length > 0 && !TAG_END_LINE_REGEX.test(previous)) {
        push(
          "blank-line-before-label",
          "warning",
          messages.lint.formatBlankLineBeforeLabel(label[1] ?? ""),
          lineStart,
          lineStart,
          "\n",
        );
      }
    }

    const indent = /^　+/.exec(text);
    if (indent != null && text.slice(indent[0].length).trim().length > 0 && !isExcluded(lineStart)) {
      push("paragraph-indent", "info", messages.lint.formatParagraphIndent, lineStart, lineStart + indent[0].length, "");
    }
  }
}

function collectPunctuation(
  source: string,
  isExcluded: (offset: number) => boolean,
  messages: Messages,
  push: Push,
): void {
  for (const match of source.matchAll(PUNCTUATION_REGEX)) {
    if (isExcluded(match.index)) {
      continue;
    }
    const found = match[0];
    const fixed = found === "，" ? "、" : "。";
    push(
      "punctuation",
      "info",
      messages.lint.formatPunctuation(found, fixed),
      match.index,
      match.index + 1,
      fixed,
    );
  }
}
