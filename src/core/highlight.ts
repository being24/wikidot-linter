import { findProtectedRanges } from "./protectedRanges";

export type HighlightKind =
  | "comment"
  | "literal"
  | "container"
  | "module"
  | "include"
  | "tag"
  | "link"
  | "heading"
  | "list"
  | "table"
  | "rule";

export interface HighlightSpan {
  readonly start: number;
  readonly end: number;
  readonly kind: HighlightKind;
}

// 後から塗った種別が前の種別を上書きするため、優先度の低い順に塗る。
// 並び順が Uint8Array に書く値（添字 + 1）を決める。
const KINDS: readonly HighlightKind[] = [
  "heading",
  "list",
  "table",
  "rule",
  "tag",
  "container",
  "module",
  "include",
  "link",
  "comment",
  "literal",
];

const CONTAINER_TAGS: ReadonlySet<string> = new Set([
  "div",
  "span",
  "collapsible",
  "tabview",
  "tab",
  "table",
  "row",
  "cell",
  "size",
  "ul",
  "ol",
  "li",
  "=",
  "==",
  "<",
  ">",
  "f<",
  "f>",
]);

const LINE_PATTERNS: readonly { readonly kind: HighlightKind; readonly regex: RegExp }[] = [
  { kind: "heading", regex: /^\+{1,6}\*?[ \t].*$/gm },
  { kind: "list", regex: /^[ \t]*[*#][ \t]/gm },
  { kind: "list", regex: /^>+[ \t]?/gm },
  { kind: "table", regex: /^\|\|.*$/gm },
  { kind: "rule", regex: /^-{4,}[ \t]*$/gm },
];

const TABLE_DELIMITER_REGEX = /\|\|[~=<>]?/g;
// [[[ で始まるリンクと区別するため、タグ名の直前に [ を許さない
const TAG_REGEX = /\[\[(?!\[)(\/?)([^\s[\]]*)[^\]]*\]\]/g;
const LINK_REGEX = /\[\[\[[^\]\n]*\]\]\]/g;

function tagKind(name: string): HighlightKind {
  const lower = name.toLowerCase();
  if (lower === "include") {
    return "include";
  }
  if (lower === "module") {
    return "module";
  }
  return CONTAINER_TAGS.has(lower) ? "container" : "tag";
}

/**
 * 構文の種別ごとに文字範囲を返す。範囲は重ならず、開始位置の昇順で、
 * どの種別にも当たらない文字は含まれない。
 */
export function highlightSource(source: string): HighlightSpan[] {
  const painted = new Uint8Array(source.length);
  const paint = (start: number, end: number, kind: HighlightKind): void => {
    painted.fill(KINDS.indexOf(kind) + 1, start, end);
  };

  for (const { kind, regex } of LINE_PATTERNS) {
    for (const match of source.matchAll(regex)) {
      if (kind === "table") {
        // 表は区切りの || だけを塗り、セルの本文は通常色のままにする
        for (const cell of match[0].matchAll(TABLE_DELIMITER_REGEX)) {
          const start = match.index + cell.index;
          paint(start, start + cell[0].length, kind);
        }
      } else {
        paint(match.index, match.index + match[0].length, kind);
      }
    }
  }

  for (const match of source.matchAll(TAG_REGEX)) {
    paint(match.index, match.index + match[0].length, tagKind(match[2] ?? ""));
  }

  for (const match of source.matchAll(LINK_REGEX)) {
    paint(match.index, match.index + match[0].length, "link");
  }

  for (const range of findProtectedRanges(source)) {
    paint(range.start, range.end, range.kind === "comment" ? "comment" : "literal");
  }

  const spans: HighlightSpan[] = [];
  let offset = 0;
  while (offset < painted.length) {
    const value = painted[offset] ?? 0;
    if (value === 0) {
      offset += 1;
      continue;
    }
    let end = offset + 1;
    while (end < painted.length && painted[end] === value) {
      end += 1;
    }
    const kind = KINDS[value - 1];
    if (kind != null) {
      spans.push({ start: offset, end, kind });
    }
    offset = end;
  }
  return spans;
}
