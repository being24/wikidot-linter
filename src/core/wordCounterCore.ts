import { countCharacters, extractReadableText, type Element } from "@wdprlib/ast";
import { parse } from "@wdprlib/parser";
import { findCreditBlocks, findProtectedRanges } from "./protectedRanges";

export interface WordCountResult {
  readonly total: number;
  readonly selected?: number;
}

function isRubyAnnotationSpan(element: Element): boolean {
  if (element.element !== "container") {
    return false;
  }
  if (element.data.type !== "span") {
    return false;
  }
  const classAttr = element.data.attributes.class;
  if (typeof classAttr !== "string") {
    return false;
  }
  return classAttr.split(/\s+/).includes("rt");
}

export function stripCreditBlocks(source: string): string {
  const protectedRanges = findProtectedRanges(source);
  const blocks = findCreditBlocks(source, protectedRanges);
  if (blocks.length === 0) {
    return source;
  }

  let result = "";
  let cursor = 0;

  for (const block of blocks) {
    if (block.status === "matched") {
      if (block.startTag.start >= cursor) {
        result += source.slice(cursor, block.startTag.start);
        cursor = block.endTag.end;
      }
    }
  }

  result += source.slice(cursor);
  return result;
}

export function countFtmlCharacters(source: string): number {
  if (source.length === 0) {
    return 0;
  }
  const withoutCredit = stripCreditBlocks(source);
  const { ast } = parse(withoutCredit);
  const readable = extractReadableText(ast, { exclude: isRubyAnnotationSpan });
  return countCharacters(readable);
}

export function countBodyCharacters(
  source: string,
  selectionText?: string,
): WordCountResult {
  const total = countFtmlCharacters(source);
  if (selectionText != null && selectionText.length > 0) {
    return { total, selected: countFtmlCharacters(selectionText) };
  }
  return { total };
}
