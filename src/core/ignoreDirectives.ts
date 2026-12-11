import type { LintIssue } from "./linterCore";
import {
  buildLineIndex,
  findProtectedRanges,
  offsetToLineColumn,
  type LineColumn,
  type LineIndex,
  type ProtectedRange,
} from "./protectedRanges";

export type IgnoreDirectiveKind = "disable-line" | "disable-next-line" | "disable" | "enable";

export interface IgnoreDirective {
  readonly kind: IgnoreDirectiveKind;
  /** 指定されたルール名（code かカテゴリ）。空なら、すべてのルール。 */
  readonly codes: readonly string[];
  /** 指示のコメントが始まる行（0 始まり）。 */
  readonly line: number;
  readonly start: LineColumn;
  readonly end: LineColumn;
  readonly commentStart: number;
  readonly commentEnd: number;
}

// 順序が重要: disable-next-line と disable-line を、disable より先に試す
const DIRECTIVE_REGEX = /^wdlint-(disable-next-line|disable-line|disable|enable)(?:\s+([\s\S]*))?$/;

/** Wikidot コメント `[!-- wdlint-... --]` の指示を読む。コード・生テキストの中のコメントは、保護範囲なので指示にならない。 */
export function parseIgnoreDirectives(
  source: string,
  protectedRanges: readonly ProtectedRange[] = findProtectedRanges(source),
  lineIndex: LineIndex = buildLineIndex(source),
): IgnoreDirective[] {
  const directives: IgnoreDirective[] = [];
  for (const range of protectedRanges) {
    if (range.kind !== "comment" || source.slice(range.end - 3, range.end) !== "--]") {
      continue;
    }
    const match = DIRECTIVE_REGEX.exec(source.slice(range.start + 4, range.end - 3).trim());
    if (match == null) {
      continue;
    }
    const start = offsetToLineColumn(lineIndex, range.start);
    directives.push({
      kind: match[1] as IgnoreDirectiveKind,
      codes: (match[2] ?? "").split(/[\s,]+/).filter((name) => name.length > 0),
      line: start.line,
      start,
      end: offsetToLineColumn(lineIndex, range.end),
      commentStart: range.start,
      commentEnd: range.end,
    });
  }
  return directives;
}

function names(codes: readonly string[], issue: LintIssue): boolean {
  return codes.length === 0 || codes.includes(issue.code) || codes.includes(issue.ruleId);
}

function isIgnored(issue: LintIssue, directives: readonly IgnoreDirective[]): boolean {
  const line = issue.start.line;
  let all = false;
  const disabled = new Set<string>();
  const exempt = new Set<string>();

  for (const directive of directives) {
    if (directive.line > line) {
      break;
    }
    switch (directive.kind) {
      case "disable-line":
        if (directive.line === line && names(directive.codes, issue)) {
          return true;
        }
        break;
      case "disable-next-line":
        if (directive.line + 1 === line && names(directive.codes, issue)) {
          return true;
        }
        break;
      case "disable":
        if (directive.codes.length === 0) {
          all = true;
          exempt.clear();
        } else {
          directive.codes.forEach((name) => disabled.add(name));
        }
        break;
      case "enable":
        if (directive.codes.length === 0) {
          all = false;
          disabled.clear();
          exempt.clear();
        } else {
          for (const name of directive.codes) {
            disabled.delete(name);
            if (all) {
              exempt.add(name);
            }
          }
        }
        break;
    }
  }

  const named = disabled.has(issue.code) || disabled.has(issue.ruleId);
  const reEnabled = exempt.has(issue.code) || exempt.has(issue.ruleId);
  return named || (all && !reEnabled);
}

export function filterIgnoredIssues(
  issues: readonly LintIssue[],
  directives: readonly IgnoreDirective[],
): LintIssue[] {
  if (directives.length === 0) {
    return [...issues];
  }
  const ordered = [...directives].sort((a, b) => a.commentStart - b.commentStart);
  return issues.filter((issue) => !isIgnored(issue, ordered));
}

/** 綴りの誤りで無視が有効にならないままになるのを防ぐため、既知でないルール名を返す。 */
export function findUnknownRuleNames(
  directives: readonly IgnoreDirective[],
  known: ReadonlySet<string>,
): { readonly name: string; readonly directive: IgnoreDirective }[] {
  return directives.flatMap((directive) =>
    directive.codes.filter((name) => !known.has(name)).map((name) => ({ name, directive })),
  );
}

/**
 * 指摘の行の末尾に `[!-- wdlint-disable-line <code> --]` を追加した文書を返す（段落の構造を変えないため、行末に置く）。
 * その行にすでに disable-line があれば、code を追記する。コード・HTML・CSS ブロックの行では、
 * コメントがコードの一部になるため undefined を返す。
 */
export function applyIgnore(source: string, issue: LintIssue): string | undefined {
  const index = buildLineIndex(source);
  const ranges = findProtectedRanges(source);
  const line = issue.start.line;
  const lineStart = index.lineStarts[line];
  if (lineStart == null) {
    return undefined;
  }
  const next = index.lineStarts[line + 1];
  const lineEnd = next == null ? source.length : next - 1;

  const unsafe = ranges.some((range) =>
    range.kind === "comment" || range.kind === "raw"
      ? range.start < lineEnd && range.end > lineEnd
      : range.start <= lineEnd && range.end > lineStart,
  );
  if (unsafe) {
    return undefined;
  }

  const existing = parseIgnoreDirectives(source, ranges, index).find(
    (directive) => directive.kind === "disable-line" && directive.line === line,
  );
  if (existing != null) {
    if (existing.codes.length === 0 || existing.codes.includes(issue.code)) {
      return source;
    }
    const rebuilt = `[!-- wdlint-disable-line ${[...existing.codes, issue.code].join(", ")} --]`;
    return `${source.slice(0, existing.commentStart)}${rebuilt}${source.slice(existing.commentEnd)}`;
  }

  const insertAt = source[lineEnd - 1] === "\r" ? lineEnd - 1 : lineEnd;
  return `${source.slice(0, insertAt)} [!-- wdlint-disable-line ${issue.code} --]${source.slice(insertAt)}`;
}
