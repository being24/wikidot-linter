import { findProtectedRanges, type ProtectedRange } from "./protectedRanges";

export interface FormatOptions {
  readonly indentSize?: number;
  readonly insertSpaces?: boolean;
}

interface SourceLine {
  readonly text: string;
  readonly start: number;
  readonly end: number;
  readonly protected: boolean;
}

/**
 * Non-destructive Wikidot formatter.
 *
 * Wikidot requires many block directives (`[[=]]`, `-----`, `= text`, `>`, `+`,
 * lists, tables) to start at column 0 or preserve exact leading space counts,
 * so body lines inside `[[div]]`/`[[collapsible]]` are never auto-indented.
 * Instead, this formatter preserves AST semantics by normalizing trailing
 * whitespace (keeping forced ` _` line breaks), collapsing excessive blank
 * lines, aligning multiline `[[include]]` parameter lines, and protecting
 * `[[code]]`, `[[module CSS]]`, `[[html]]`, comments, and `@@...@@` verbatim.
 */
export function formatWikidot(source: string, _options: FormatOptions = {}): string {
  if (source.length === 0) {
    return "";
  }

  const newline = detectNewline(source);
  const protectedRanges = findProtectedRanges(source);
  const lines = splitLinesWithOffsets(source, protectedRanges);

  const formattedLines: string[] = [];
  let insideMultilineInclude = false;
  let consecutiveBlankLines = 0;

  for (const line of lines) {
    if (line.protected) {
      consecutiveBlankLines = 0;
      formattedLines.push(line.text);
      continue;
    }

    const cleaned = trimTrailingWhitespace(line.text);
    const trimmed = cleaned.trim();

    if (trimmed.length === 0) {
      if (formattedLines.length === 0) {
        continue;
      }
      consecutiveBlankLines += 1;
      if (consecutiveBlankLines <= 1) {
        formattedLines.push("");
      }
      continue;
    }

    consecutiveBlankLines = 0;

    if (insideMultilineInclude) {
      if (trimmed === "]]") {
        insideMultilineInclude = false;
        formattedLines.push("]]");
      } else if (trimmed.startsWith("|")) {
        // Align multiline include parameter lines at column 0 to match SCP-JP convention & snippets.
        formattedLines.push(trimmed);
      } else {
        formattedLines.push(cleaned);
      }
      continue;
    }

    formattedLines.push(cleaned);

    if (/^\[\[include\b/i.test(trimmed) && !trimmed.includes("]]")) {
      insideMultilineInclude = true;
    }
  }

  while (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] === "") {
    formattedLines.pop();
  }

  if (formattedLines.length === 0) {
    return "";
  }

  return `${formattedLines.join(newline)}${newline}`;
}

function detectNewline(source: string): "\r\n" | "\n" {
  const crlfCount = (source.match(/\r\n/g) ?? []).length;
  const lfCount = (source.match(/(?<!\r)\n/g) ?? []).length;
  return crlfCount > lfCount ? "\r\n" : "\n";
}

function splitLinesWithOffsets(
  source: string,
  protectedRanges: readonly ProtectedRange[],
): SourceLine[] {
  const lines: SourceLine[] = [];
  let start = 0;

  while (start <= source.length) {
    const lfIndex = source.indexOf("\n", start);
    const rawEnd = lfIndex === -1 ? source.length : lfIndex;
    const textEnd =
      rawEnd > start && source.charCodeAt(rawEnd - 1) === 13 ? rawEnd - 1 : rawEnd;
    const text = source.slice(start, textEnd);
    const isProtected = overlapsProtectedRange(start, textEnd, protectedRanges);

    lines.push({ text, start, end: textEnd, protected: isProtected });

    if (lfIndex === -1) {
      break;
    }
    start = lfIndex + 1;
    if (start === source.length) {
      break;
    }
  }

  return lines;
}

function overlapsProtectedRange(
  lineStart: number,
  lineEnd: number,
  ranges: readonly ProtectedRange[],
): boolean {
  for (const range of ranges) {
    if (range.end <= lineStart) {
      continue;
    }
    if (range.start > lineEnd) {
      return false;
    }
    if (
      range.start < lineEnd ||
      (lineStart === lineEnd && range.start <= lineStart && lineStart < range.end)
    ) {
      return true;
    }
  }
  return false;
}

function trimTrailingWhitespace(line: string): string {
  // Wikidot requires a trailing space after `>` (`> `) for blank lines inside blockquotes.
  const quoteBlankMatch = /^(>+)[ \t]+$/.exec(line);
  if (quoteBlankMatch != null) {
    return `${quoteBlankMatch[1]} `;
  }
  // Removing trailing spaces/tabs preserves Wikidot's ` _` forced line break because `_` is non-whitespace.
  return line.replace(/[ \t]+$/g, "");
}
