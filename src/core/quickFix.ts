import type { LintIssue } from "./linterCore";
import { buildLineIndex, type LineColumn, type LineIndex } from "./protectedRanges";

export function lineColumnToOffset(index: LineIndex, pos: LineColumn): number {
  const clampedLine = Math.max(0, Math.min(pos.line, index.lineStarts.length - 1));
  const lineStart = index.lineStarts[clampedLine] ?? 0;
  return Math.max(0, Math.min(lineStart + Math.max(0, pos.character), index.length));
}

export function applySingleFix(source: string, issue: LintIssue): string {
  if (issue.fix == null) {
    return source;
  }
  const index = buildLineIndex(source);
  const start = lineColumnToOffset(index, issue.start);
  const end = lineColumnToOffset(index, issue.end);
  if (end < start) {
    return source;
  }
  return `${source.slice(0, start)}${issue.fix.replacement}${source.slice(end)}`;
}

export function applyAllFixes(
  source: string,
  issues: readonly LintIssue[],
): { readonly text: string; readonly appliedCount: number } {
  const index = buildLineIndex(source);
  const edits = issues
    .filter((issue): issue is LintIssue & { readonly fix: NonNullable<LintIssue["fix"]> } => issue.fix != null)
    .map((issue) => ({
      start: lineColumnToOffset(index, issue.start),
      end: lineColumnToOffset(index, issue.end),
      replacement: issue.fix.replacement,
    }))
    .filter((edit) => edit.end >= edit.start)
    .sort((a, b) => b.start - a.start || b.end - a.end);

  if (edits.length === 0) {
    return { text: source, appliedCount: 0 };
  }

  let output = source;
  let lastStart = source.length + 1;
  let appliedCount = 0;

  for (const edit of edits) {
    // Skip overlapping edits so earlier applied ranges are never corrupted.
    if (edit.end > lastStart) {
      continue;
    }
    output = `${output.slice(0, edit.start)}${edit.replacement}${output.slice(edit.end)}`;
    lastStart = edit.start;
    appliedCount += 1;
  }

  return { text: output, appliedCount };
}
