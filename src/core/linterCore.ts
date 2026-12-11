import { parse } from "@wdprlib/parser";
import { createMessages, type Messages } from "./messages";
import {
  buildLineIndex,
  findCreditBlocks,
  findProtectedRanges,
  isOffsetInRanges,
  offsetToLineColumn,
  type LineColumn,
  type LineIndex,
  type ProtectedRange,
} from "./protectedRanges";
import { collectFormatStyleIssues } from "./formatStyle";
import { filterIgnoredIssues, findUnknownRuleNames, parseIgnoreDirectives } from "./ignoreDirectives";
import { KNOWN_RULE_NAMES } from "./ruleCatalog";
import { collectSiteRuleIssues } from "./siteRules";
import { collectWikidotPitfallIssues } from "./wikidotPitfalls";

export interface LintConfig {
  readonly enable: boolean;
  readonly parserDiagnostics: boolean;
  readonly fullwidthInSyntax: boolean;
  readonly wikidotPitfalls: boolean;
  readonly crossSiteInclude: boolean;
  readonly creditModule: boolean;
  readonly sitePolicy: boolean;
  readonly formatStyle: boolean;
  readonly targetSitePrefix?: string | null;
  readonly foreignSitePrefixes?: readonly string[];
}

export const DEFAULT_LINT_CONFIG: LintConfig = {
  enable: true,
  parserDiagnostics: true,
  fullwidthInSyntax: true,
  wikidotPitfalls: true,
  crossSiteInclude: false,
  creditModule: false,
  sitePolicy: false,
  formatStyle: false,
  targetSitePrefix: null,
  foreignSitePrefixes: [],
};

export type LintRuleId =
  | "parser"
  | "fullwidth-syntax"
  | "wikidot-pitfall"
  | "cross-site-include"
  | "credit-unclosed"
  | "credit-unmatched-end"
  | "credit-missing-field"
  | "credit-empty-field"
  | "site-policy"
  | "format-style"
  | "ignore-directive";

export type LintSeverity = "error" | "warning" | "info";

export interface LintQuickFix {
  readonly kind: "fullwidth-to-halfwidth" | "replace-site-include" | "pitfall-fix" | "format-fix";
  readonly replacement: string;
}

export interface LintIssue {
  readonly ruleId: LintRuleId;
  readonly code: string;
  readonly severity: LintSeverity;
  readonly message: string;
  readonly start: LineColumn;
  readonly end: LineColumn;
  readonly fix?: LintQuickFix;
}

const FULLWIDTH_BRACKET_MAP: Readonly<Record<string, string>> = {
  "［［": "[[",
  "］］": "]]",
};

const FULLWIDTH_SYNTAX_CHAR_MAP: Readonly<Record<string, string>> = {
  "：": ":",
  "　": " ",
  "＝": "=",
  "｜": "|",
  "“": '"',
  "”": '"',
  "’": "'",
  "‘": "'",
};

const REQUIRED_CREDIT_FIELDS: readonly {
  readonly canonical: "title" | "author" | "year";
  readonly aliases: readonly string[];
}[] = [
  { canonical: "title", aliases: ["title", "タイトル"] },
  { canonical: "author", aliases: ["author", "著者", "著作権者", "原著者"] },
  { canonical: "year", aliases: ["year", "作成年"] },
];

export function analyzeDocument(
  source: string,
  config: LintConfig,
  locale: string,
): LintIssue[] {
  if (!config.enable) {
    return [];
  }

  const messages = createMessages(locale);
  const issues: LintIssue[] = [];
  const lineIndex = buildLineIndex(source);
  const protectedRanges = findProtectedRanges(source);

  if (config.parserDiagnostics) {
    collectParserDiagnostics(source, messages, issues);
  }

  if (config.fullwidthInSyntax) {
    collectFullwidthIssues(source, lineIndex, protectedRanges, messages, issues);
  }

  if (config.wikidotPitfalls) {
    collectWikidotPitfallIssues(source, lineIndex, protectedRanges, messages, issues);
  }

  if (
    config.crossSiteInclude &&
    config.targetSitePrefix != null &&
    config.targetSitePrefix.length > 0 &&
    config.foreignSitePrefixes != null &&
    config.foreignSitePrefixes.length > 0
  ) {
    collectCrossSiteIncludeIssues(
      source,
      lineIndex,
      protectedRanges,
      config.targetSitePrefix,
      config.foreignSitePrefixes,
      messages,
      issues,
    );
  }

  if (config.creditModule) {
    collectCreditModuleIssues(source, lineIndex, protectedRanges, messages, issues);
  }

  if (config.sitePolicy) {
    collectSiteRuleIssues(
      source,
      lineIndex,
      protectedRanges,
      config.targetSitePrefix,
      messages,
      issues,
    );
  }

  if (config.formatStyle) {
    collectFormatStyleIssues(source, lineIndex, protectedRanges, messages, issues);
  }

  const directives = parseIgnoreDirectives(source, protectedRanges, lineIndex);
  if (directives.length === 0) {
    return issues;
  }
  for (const { name, directive } of findUnknownRuleNames(directives, KNOWN_RULE_NAMES)) {
    issues.push({
      ruleId: "ignore-directive",
      code: "unknown-rule",
      severity: "info",
      message: messages.lint.ignoreUnknownRule(name),
      start: directive.start,
      end: directive.end,
    });
  }
  return filterIgnoredIssues(issues, directives);
}

function collectParserDiagnostics(
  source: string,
  messages: Messages,
  issues: LintIssue[],
): void {
  const { diagnostics } = parse(source);
  for (const diag of diagnostics) {
    // @wdprlib/parser reports 1-based line and column numbers; VS Code expects 0-based.
    const startLine = Math.max(0, diag.position.start.line - 1);
    const startChar = Math.max(0, diag.position.start.column - 1);
    const endLine = Math.max(startLine, diag.position.end.line - 1);
    const endChar = Math.max(
      endLine === startLine ? startChar + 1 : 0,
      diag.position.end.column - 1,
    );

    issues.push({
      ruleId: "parser",
      code: diag.code,
      severity: diag.severity,
      message: messages.parserDiagnostic(diag.code, diag.message),
      start: { line: startLine, character: startChar },
      end: { line: endLine, character: endChar },
    });
  }
}

function collectFullwidthIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const bracketRegex = /［［|］］/g;
  let bracketMatch = bracketRegex.exec(source);
  while (bracketMatch != null) {
    const startOffset = bracketMatch.index;
    const found = bracketMatch[0];
    if (!isOffsetInRanges(startOffset, protectedRanges)) {
      const replacement = FULLWIDTH_BRACKET_MAP[found];
      if (replacement != null) {
        issues.push({
          ruleId: "fullwidth-syntax",
          code: "fullwidth-bracket",
          severity: "error",
          message: messages.lint.fullwidthSyntax(found, replacement),
          start: offsetToLineColumn(lineIndex, startOffset),
          end: offsetToLineColumn(lineIndex, startOffset + found.length),
          fix: { kind: "fullwidth-to-halfwidth", replacement },
        });
      }
    }
    bracketMatch = bracketRegex.exec(source);
  }

  // Exclude triple-bracket page links ([[[page|label]]]) because their labels contain prose.
  const tagRegex = /(?<!\[)\[\[([^\[\n][\s\S]*?)\]\](?!\])/g;
  let tagMatch = tagRegex.exec(source);
  while (tagMatch != null) {
    const tagStart = tagMatch.index;
    const inner = tagMatch[1] ?? "";
    const innerStart = tagStart + 2;

    if (!isOffsetInRanges(tagStart, protectedRanges)) {
      scanTagInnerForFullwidth(inner, innerStart, lineIndex, messages, issues);
    }

    tagMatch = tagRegex.exec(source);
  }
}

function scanTagInnerForFullwidth(
  inner: string,
  innerStart: number,
  lineIndex: LineIndex,
  messages: Messages,
  issues: LintIssue[],
): void {
  const isIncludeTag = /^\s*include(?:\s|　)/i.test(inner);
  const isTabTitleTag = /^\s*tab(?:\s|　)/i.test(inner);
  let activeQuote: '"' | "'" | null = null;
  let inIncludeParamValue = false;

  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i];
    if (ch == null) {
      continue;
    }

    if (activeQuote != null) {
      if (ch === activeQuote && inner[i - 1] !== "\\") {
        activeQuote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      activeQuote = ch;
      continue;
    }

    if (isTabTitleTag && i >= inner.search(/\s|　/)) {
      // Tab labels legitimately contain Japanese punctuation and spaces after the `tab` keyword.
      if (ch === "　" && i === inner.search(/\s|　/)) {
        pushFullwidthCharIssue(innerStart + i, ch, " ", "warning", lineIndex, messages, issues);
      }
      continue;
    }

    if (isIncludeTag) {
      if (ch === "|") {
        inIncludeParamValue = false;
        continue;
      }
      if (ch === "=") {
        inIncludeParamValue = true;
        continue;
      }
      if (inIncludeParamValue) {
        if (ch === "\n") {
          // Value can continue on next line unless next non-whitespace starts with `|` or `｜`.
          const rest = inner.slice(i + 1).trimStart();
          if (rest.startsWith("|") || rest.startsWith("｜")) {
            inIncludeParamValue = false;
          }
        }
        continue;
      }
    }

    const replacement = FULLWIDTH_SYNTAX_CHAR_MAP[ch];
    if (replacement == null) {
      continue;
    }

    const severity: LintSeverity = ch === "：" ? "error" : "warning";
    pushFullwidthCharIssue(innerStart + i, ch, replacement, severity, lineIndex, messages, issues);
  }
}

function pushFullwidthCharIssue(
  offset: number,
  found: string,
  replacement: string,
  severity: LintSeverity,
  lineIndex: LineIndex,
  messages: Messages,
  issues: LintIssue[],
): void {
  issues.push({
    ruleId: "fullwidth-syntax",
    code: "fullwidth-char",
    severity,
    message: messages.lint.fullwidthSyntax(found, replacement),
    start: offsetToLineColumn(lineIndex, offset),
    end: offsetToLineColumn(lineIndex, offset + found.length),
    fix: { kind: "fullwidth-to-halfwidth", replacement },
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function collectCrossSiteIncludeIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  targetSitePrefix: string,
  foreignSitePrefixes: readonly string[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const escapedPrefixes = foreignSitePrefixes
    .filter((p) => p.length > 0 && p.toLowerCase() !== targetSitePrefix.toLowerCase())
    .map(escapeRegExp);
  if (escapedPrefixes.length === 0) {
    return;
  }

  const regex = new RegExp(
    `\\[\\[include\\s+(:(?:${escapedPrefixes.join("|")}):)([^\\s\\]|]+)`,
    "gi",
  );
  let match = regex.exec(source);
  while (match != null) {
    const fullMatchStart = match.index;
    const prefix = match[1] ?? "";
    const targetRest = match[2] ?? "";
    if (prefix.length > 0 && !isOffsetInRanges(fullMatchStart, protectedRanges)) {
      const prefixOffset = source.indexOf(prefix, fullMatchStart);
      if (prefixOffset !== -1) {
        issues.push({
          ruleId: "cross-site-include",
          code: "cross-site-include",
          severity: "warning",
          message: messages.lint.crossSiteInclude(`${prefix}${targetRest}`, targetSitePrefix),
          start: offsetToLineColumn(lineIndex, prefixOffset),
          end: offsetToLineColumn(lineIndex, prefixOffset + prefix.length),
          fix: { kind: "replace-site-include", replacement: `:${targetSitePrefix}:` },
        });
      }
    }
    match = regex.exec(source);
  }
}

function collectCreditModuleIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const blocks = findCreditBlocks(source, protectedRanges);
  for (const block of blocks) {
    if (block.status === "unclosed") {
      issues.push({
        ruleId: "credit-unclosed",
        code: "credit-unclosed",
        severity: "error",
        message: messages.lint.creditUnclosed,
        start: offsetToLineColumn(lineIndex, block.startTag.start),
        end: offsetToLineColumn(lineIndex, block.startTag.end),
      });
      continue;
    }

    if (block.status === "unmatched-end") {
      issues.push({
        ruleId: "credit-unmatched-end",
        code: "credit-unmatched-end",
        severity: "error",
        message: messages.lint.creditUnmatchedEnd,
        start: offsetToLineColumn(lineIndex, block.endTag.start),
        end: offsetToLineColumn(lineIndex, block.endTag.end),
      });
      continue;
    }

    const bodyText = source.slice(block.body.start, block.body.end);
    const fields = new Map<
      string,
      { readonly value: string; readonly lineStart: number; readonly lineEnd: number }
    >();

    let relOffset = 0;
    const rawLines = bodyText.split("\n");
    for (const rawLine of rawLines) {
      const lineWithoutCr = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
      const absStart = block.body.start + relOffset;
      const absEnd = absStart + lineWithoutCr.length;
      relOffset += rawLine.length + 1;

      if (isOffsetInRanges(absStart, protectedRanges)) {
        continue;
      }

      // Accept both plain `title: ...` and SCP-JP bold `**タイトル:**` / `**著作権者:**` formats.
      const fieldMatch = /^\s*(?:\*\*)?\s*([a-zA-Z_-]+|タイトル|著者|著作権者|原著者|作成年|翻訳責任者|翻訳者|翻訳年|原題|原記事|作成日|元記事リンク)\s*[:：]\s*(?:\*\*)?(.*)$/.exec(
        lineWithoutCr,
      );
      if (fieldMatch != null) {
        const key = (fieldMatch[1] ?? "").toLowerCase();
        const value = (fieldMatch[2] ?? "").trim();
        fields.set(key, { value, lineStart: absStart, lineEnd: absEnd });
      }
    }

    for (const required of REQUIRED_CREDIT_FIELDS) {
      const entry = required.aliases
        .map((alias) => fields.get(alias))
        .find((item) => item != null);
      if (entry == null) {
        issues.push({
          ruleId: "credit-missing-field",
          code: `credit-missing-${required.canonical}`,
          severity: "warning",
          message: messages.lint.creditMissingField(required.canonical),
          start: offsetToLineColumn(lineIndex, block.startTag.start),
          end: offsetToLineColumn(lineIndex, block.startTag.end),
        });
      } else if (entry.value.length === 0) {
        issues.push({
          ruleId: "credit-empty-field",
          code: `credit-empty-${required.canonical}`,
          severity: "warning",
          message: messages.lint.creditEmptyField(required.canonical),
          start: offsetToLineColumn(lineIndex, entry.lineStart),
          end: offsetToLineColumn(lineIndex, entry.lineEnd),
        });
      }
    }
  }
}
