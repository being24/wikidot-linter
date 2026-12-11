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

const TAG_SPAN_REGEX = /\[\[[^\]]*\]\]/g;

/**
 * 指摘を無視する文書を返す。コメントの置き場所は、行の種類で決める。
 * - 通常の行: 行末に `[!-- wdlint-disable-line <code> --]`（段落の構造を変えない）
 * - `]]` で終わる行、複数行のタグの先頭行: 直前の独立した行に `[!-- wdlint-disable-next-line <code> --]`
 *   （行末にコメントを付けると、タグの後ろに文字が残り、構文エラーや落とし穴になるため）
 * すでに同じ種類の指示があれば、code を追記する。
 * 複数行のタグの途中・最終行、コード・HTML・CSS ブロックの行は、コメントがタグやコードの一部になるため undefined を返す。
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

  const tagSpans = [...source.matchAll(TAG_SPAN_REGEX)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
  if (tagSpans.some((span) => span.start < lineStart && span.end > lineStart)) {
    return undefined;
  }
  const lineText = source.slice(lineStart, lineEnd).replace(/\r$/, "");
  const opensMultilineTag = tagSpans.some((span) => span.start >= lineStart && span.start <= lineEnd && span.end > lineEnd);
  const placeAbove = opensMultilineTag || /\]\]\s*$/.test(lineText);

  const directives = parseIgnoreDirectives(source, ranges, index);
  if (placeAbove) {
    const above = directives.find(
      (directive) =>
        directive.kind === "disable-next-line" &&
        directive.line === line - 1 &&
        source.slice(index.lineStarts[line - 1] ?? 0, lineStart).trim() === source.slice(directive.commentStart, directive.commentEnd),
    );
    if (above != null) {
      return addCode(source, above, issue.code, "disable-next-line");
    }
    const eol = source.includes("\r\n") ? "\r\n" : "\n";
    return `${source.slice(0, lineStart)}[!-- wdlint-disable-next-line ${issue.code} --]${eol}${source.slice(lineStart)}`;
  }

  const existing = directives.find((directive) => directive.kind === "disable-line" && directive.line === line);
  if (existing != null) {
    return addCode(source, existing, issue.code, "disable-line");
  }
  const insertAt = source[lineEnd - 1] === "\r" ? lineEnd - 1 : lineEnd;
  return `${source.slice(0, insertAt)} [!-- wdlint-disable-line ${issue.code} --]${source.slice(insertAt)}`;
}

function addCode(source: string, directive: IgnoreDirective, code: string, kind: IgnoreDirectiveKind): string {
  if (directive.codes.length === 0 || directive.codes.includes(code)) {
    return source;
  }
  const rebuilt = `[!-- wdlint-${kind} ${[...directive.codes, code].join(", ")} --]`;
  return `${source.slice(0, directive.commentStart)}${rebuilt}${source.slice(directive.commentEnd)}`;
}
