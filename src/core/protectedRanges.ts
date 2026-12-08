export type ProtectedRangeKind = "comment" | "code" | "module-css" | "html" | "raw";

export interface OffsetSpan {
  readonly start: number;
  readonly end: number;
}

export interface ProtectedRange extends OffsetSpan {
  readonly kind: ProtectedRangeKind;
}

export type CreditBlock =
  | {
      readonly status: "matched";
      readonly startTag: OffsetSpan;
      readonly endTag: OffsetSpan;
      readonly body: OffsetSpan;
      readonly isStandalone: boolean;
    }
  | {
      readonly status: "unclosed";
      readonly startTag: OffsetSpan;
      readonly body: OffsetSpan;
      readonly isStandalone: boolean;
    }
  | {
      readonly status: "unmatched-end";
      readonly endTag: OffsetSpan;
    };

export interface LineColumn {
  readonly line: number;
  readonly character: number;
}

export interface LineIndex {
  readonly lineStarts: readonly number[];
  readonly length: number;
}

const OPEN_BLOCK_PATTERNS: readonly {
  readonly kind: Exclude<ProtectedRangeKind, "comment" | "raw">;
  readonly openRegex: RegExp;
  readonly closeRegex: RegExp;
}[] = [
  {
    kind: "code",
    openRegex: /^\[\[code(?:\s[^\]]*)?\]\]/i,
    closeRegex: /\[\[\/code\]\]/gi,
  },
  {
    kind: "module-css",
    openRegex: /^\[\[module\s+css(?:\s[^\]]*)?\]\]/i,
    closeRegex: /\[\[\/module\]\]/gi,
  },
  {
    kind: "html",
    openRegex: /^\[\[html(?:\s[^\]]*)?\]\]/i,
    closeRegex: /\[\[\/html\]\]/gi,
  },
];

export function findProtectedRanges(source: string): ProtectedRange[] {
  const ranges: ProtectedRange[] = [];
  let cursor = 0;

  while (cursor < source.length) {
    if (source.startsWith("[!--", cursor)) {
      const closeIndex = source.indexOf("--]", cursor + 4);
      const end = closeIndex === -1 ? source.length : closeIndex + 3;
      ranges.push({ kind: "comment", start: cursor, end });
      cursor = end;
      continue;
    }

    if (source.startsWith("@@", cursor)) {
      const closeIndex = source.indexOf("@@", cursor + 2);
      if (closeIndex !== -1) {
        const end = closeIndex + 2;
        ranges.push({ kind: "raw", start: cursor, end });
        cursor = end;
        continue;
      }
    }

    if (source.startsWith("[[", cursor)) {
      const slice = source.slice(cursor);
      let matched = false;
      for (const spec of OPEN_BLOCK_PATTERNS) {
        const openMatch = spec.openRegex.exec(slice);
        if (openMatch == null) {
          continue;
        }
        const bodyStart = cursor + openMatch[0].length;
        spec.closeRegex.lastIndex = bodyStart;
        const closeMatch = spec.closeRegex.exec(source);
        const end =
          closeMatch == null ? source.length : closeMatch.index + closeMatch[0].length;
        ranges.push({ kind: spec.kind, start: cursor, end });
        cursor = end;
        matched = true;
        break;
      }
      if (matched) {
        continue;
      }
    }

    cursor += 1;
  }

  return ranges;
}

export function isOffsetInRanges(
  offset: number,
  ranges: readonly OffsetSpan[],
): boolean {
  for (const range of ranges) {
    if (offset < range.start) {
      return false;
    }
    if (offset >= range.start && offset < range.end) {
      return true;
    }
  }
  return false;
}

const CREDIT_INCLUDE_REGEX =
  /\[\[include\s+(?::?(?:scp-jp|scp-wiki):)?(?:credit:(start-standalone|start-preview|start|end-preview|end)|component:(credit-top-sp))(?:\s[\s\S]*?)?\]\]/gi;

export function findCreditBlocks(
  source: string,
  protectedRanges: readonly ProtectedRange[] = findProtectedRanges(source),
): CreditBlock[] {
  const blocks: CreditBlock[] = [];
  let openStart: { readonly span: OffsetSpan; readonly isStandalone: boolean } | undefined;

  CREDIT_INCLUDE_REGEX.lastIndex = 0;
  let match = CREDIT_INCLUDE_REGEX.exec(source);
  while (match != null) {
    const tagStart = match.index;
    const tagEnd = tagStart + match[0].length;
    if (!isOffsetInRanges(tagStart, protectedRanges)) {
      const creditVariant = (match[1] ?? "").toLowerCase();
      const spVariant = (match[2] ?? "").toLowerCase();
      if (
        creditVariant === "start" ||
        creditVariant === "start-standalone" ||
        creditVariant === "start-preview" ||
        spVariant === "credit-top-sp"
      ) {
        if (openStart != null) {
          blocks.push({
            status: "unclosed",
            startTag: openStart.span,
            body: { start: openStart.span.end, end: tagStart },
            isStandalone: openStart.isStandalone,
          });
        }
        openStart = {
          span: { start: tagStart, end: tagEnd },
          isStandalone: creditVariant === "start-standalone",
        };
      } else if (creditVariant === "end" || creditVariant === "end-preview") {
        if (openStart != null) {
          blocks.push({
            status: "matched",
            startTag: openStart.span,
            endTag: { start: tagStart, end: tagEnd },
            body: { start: openStart.span.end, end: tagStart },
            isStandalone: openStart.isStandalone,
          });
          openStart = undefined;
        } else {
          blocks.push({
            status: "unmatched-end",
            endTag: { start: tagStart, end: tagEnd },
          });
        }
      }
    }
    match = CREDIT_INCLUDE_REGEX.exec(source);
  }

  if (openStart != null) {
    blocks.push({
      status: "unclosed",
      startTag: openStart.span,
      body: { start: openStart.span.end, end: source.length },
      isStandalone: openStart.isStandalone,
    });
  }

  return blocks;
}

export function buildLineIndex(source: string): LineIndex {
  const lineStarts: number[] = [0];
  for (let i = 0; i < source.length; i += 1) {
    if (source.charCodeAt(i) === 10) {
      lineStarts.push(i + 1);
    }
  }
  return { lineStarts, length: source.length };
}

export function offsetToLineColumn(index: LineIndex, offset: number): LineColumn {
  const clamped = Math.max(0, Math.min(offset, index.length));
  let low = 0;
  let high = index.lineStarts.length - 1;

  while (low <= high) {
    const mid = (low + high) >>> 1;
    const start = index.lineStarts[mid] ?? 0;
    const nextStart =
      mid + 1 < index.lineStarts.length
        ? (index.lineStarts[mid + 1] ?? index.length + 1)
        : index.length + 1;
    if (clamped < start) {
      high = mid - 1;
    } else if (clamped >= nextStart) {
      low = mid + 1;
    } else {
      return { line: mid, character: clamped - start };
    }
  }

  const lastLine = index.lineStarts.length - 1;
  return { line: lastLine, character: clamped - (index.lineStarts[lastLine] ?? 0) };
}
