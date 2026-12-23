import type { LintIssue } from "./linterCore";
import type { Messages } from "./messages";
import {
  isOffsetInRanges,
  offsetToLineColumn,
  type LineIndex,
  type ProtectedRange,
} from "./protectedRanges";

const STANDALONE_BLOCK_TAG_REGEX =
  /\[\[(?:\/?(?:div|collapsible|code|html|note|gallery|<|>|=|==)|div_)(?:\s[^\]]*)?\]\]/gi;

const STANDALONE_TAG_ONLY_WITH_EDGE_SPACE_REGEX =
  /^([ \t\u3000]*)(\[\[(?:\/?(?:div|collapsible|code|html|note|gallery|<|>|=|==)|div_)(?:\s[^\]]*)?\]\])([ \t\u3000]*)$/i;

export function collectWikidotPitfallIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const parserInlineBlockLines = new Set<number>(
    issues
      .filter((item) => item.ruleId === "parser" && item.code === "inline-block-element")
      .map((item) => item.start.line),
  );

  collectLineBasedPitfalls(
    source,
    lineIndex,
    protectedRanges,
    parserInlineBlockLines,
    messages,
    issues,
  );
  collectUnclosedBracketIssues(source, lineIndex, protectedRanges, messages, issues);
  collectIncludeTrailingSpaceIssues(source, lineIndex, protectedRanges, messages, issues);
  collectNestedCollapsibleIssues(source, lineIndex, protectedRanges, messages, issues);
  collectIncludeInCodeIssues(source, lineIndex, protectedRanges, messages, issues);
  collectListModulePitfalls(source, lineIndex, protectedRanges, messages, issues);
  collectCssImportAmpIssues(source, lineIndex, protectedRanges, messages, issues);
  collectDeprecatedEmbedAudioIssues(source, lineIndex, protectedRanges, messages, issues);
}

function isProtectedContentOffset(
  offset: number,
  protectedRanges: readonly ProtectedRange[],
): boolean {
  for (const range of protectedRanges) {
    if (offset < range.start) {
      return false;
    }
    if (offset > range.start && offset < range.end) {
      return true;
    }
    if (offset === range.start && (range.kind === "comment" || range.kind === "raw")) {
      return true;
    }
  }
  return false;
}

function collectLineBasedPitfalls(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  parserInlineBlockLines: ReadonlySet<number>,
  messages: Messages,
  issues: LintIssue[],
): void {
  const rawLines = source.split("\n");
  let offset = 0;

  for (let lineNum = 0; lineNum < rawLines.length; lineNum += 1) {
    const rawLine = rawLines[lineNum] ?? "";
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const lineStart = offset;
    offset += rawLine.length + 1;

    if (line.length === 0) {
      continue;
    }

    const lineStartProtected = isOffsetInRanges(lineStart, protectedRanges);

    if (!lineStartProtected) {
      const quoteMatch = /^(>+)([^>\s]|$)/.exec(line);
      if (quoteMatch != null) {
        const arrows = quoteMatch[1] ?? ">";
        const markerEndOffset = lineStart + arrows.length;
        issues.push({
          ruleId: "wikidot-pitfall",
          code: "quote-missing-space",
          severity: "warning",
          message: messages.lint.quoteMissingSpace,
          start: offsetToLineColumn(lineIndex, lineStart),
          end: offsetToLineColumn(lineIndex, markerEndOffset),
          fix: { kind: "pitfall-fix", replacement: `${arrows} ` },
        });
      }

      const forcedBreakMatch = / _([ \t]+)$/.exec(line);
      if (forcedBreakMatch != null) {
        const trailingSpaces = forcedBreakMatch[1] ?? "";
        const trailingStart = lineStart + line.length - trailingSpaces.length;
        issues.push({
          ruleId: "wikidot-pitfall",
          code: "forced-break-trailing-space",
          severity: "warning",
          message: messages.lint.forcedBreakTrailingSpace,
          start: offsetToLineColumn(lineIndex, trailingStart),
          end: offsetToLineColumn(lineIndex, lineStart + line.length),
          fix: { kind: "pitfall-fix", replacement: "" },
        });
      }
    }

    if (parserInlineBlockLines.has(lineNum)) {
      continue;
    }

    const edgeSpaceMatch = STANDALONE_TAG_ONLY_WITH_EDGE_SPACE_REGEX.exec(line);
    if (edgeSpaceMatch != null) {
      const leading = edgeSpaceMatch[1] ?? "";
      const tag = edgeSpaceMatch[2] ?? "";
      const trailing = edgeSpaceMatch[3] ?? "";
      const tagStart = lineStart + leading.length;
      if (
        (leading.length > 0 || trailing.length > 0) &&
        (!isProtectedContentOffset(tagStart, protectedRanges) ||
          isClosingProtectedBlockTag(tagStart, tag, protectedRanges))
      ) {
        issues.push({
          ruleId: "wikidot-pitfall",
          code: "standalone-block-trailing-space",
          severity: "warning",
          message: messages.lint.standaloneBlockTrailingSpace(tag),
          start: offsetToLineColumn(lineIndex, lineStart),
          end: offsetToLineColumn(lineIndex, lineStart + line.length),
          fix: { kind: "pitfall-fix", replacement: tag },
        });
      }
      continue;
    }

    STANDALONE_BLOCK_TAG_REGEX.lastIndex = 0;
    let tagMatch = STANDALONE_BLOCK_TAG_REGEX.exec(line);
    while (tagMatch != null) {
      const tag = tagMatch[0];
      const tagStart = lineStart + tagMatch.index;
      const before = line.slice(0, tagMatch.index);
      const after = line.slice(tagMatch.index + tag.length);
      const hasOtherText = before.trim().length > 0 || after.trim().length > 0;
      const isClosingProtectedTag = isClosingProtectedBlockTag(tagStart, tag, protectedRanges);

      if (
        hasOtherText &&
        (!isProtectedContentOffset(tagStart, protectedRanges) || isClosingProtectedTag)
      ) {
        issues.push({
          ruleId: "wikidot-pitfall",
          code: "standalone-block-inline-text",
          severity: "warning",
          message: messages.lint.standaloneBlockInlineText(tag),
          start: offsetToLineColumn(lineIndex, tagStart),
          end: offsetToLineColumn(lineIndex, tagStart + tag.length),
        });
      }
      tagMatch = STANDALONE_BLOCK_TAG_REGEX.exec(line);
    }
  }
}

function isClosingProtectedBlockTag(
  tagStart: number,
  tag: string,
  protectedRanges: readonly ProtectedRange[],
): boolean {
  const tagEnd = tagStart + tag.length;
  for (const range of protectedRanges) {
    if (
      (range.kind === "code" || range.kind === "html") &&
      range.end === tagEnd
    ) {
      return true;
    }
  }
  return false;
}

// 1 行で開いた [[ / [[[ の閉じ括弧が足りない形。閉じ括弧がまったく無い形は、複数行にできない user タグだけを対象にする
const UNCLOSED_BRACKET_REGEX =
  /(?<!\[)(\[\[\[?)(?!\[)([^[\]\r\n]*?)([ \t]*)(\]{1,2}(?!\])|(?=\r?$))/gm;

function collectUnclosedBracketIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  for (const match of source.matchAll(UNCLOSED_BRACKET_REGEX)) {
    const [whole, open = "", inner = "", space = "", close = ""] = match;
    const incomplete =
      close.length < open.length &&
      (close.length > 0 || /^\*?user\s/i.test(inner)) &&
      // [[$ 数式 $]] と、引用符で囲んだ属性値の中の ] は閉じ括弧ではない
      !inner.startsWith("$") &&
      // 2 重括弧はタグ名の形だけを対象にする（本文の [[1], [2]] などを除く）
      (open === "[[[" || /^\s*[a-z*#\/=<>]/i.test(inner)) &&
      (inner.split('"').length - 1) % 2 === 0;
    if (!incomplete || isOffsetInRanges(match.index, protectedRanges)) {
      continue;
    }
    const end = match.index + whole.length;
    const expected = "]".repeat(open.length);
    issues.push({
      ruleId: "wikidot-pitfall",
      code: "unclosed-bracket",
      severity: "error",
      message: messages.lint.unclosedBracket(`${open}${inner}${space}${close}`, expected),
      start: offsetToLineColumn(lineIndex, end - close.length - space.length),
      end: offsetToLineColumn(lineIndex, end),
      fix: { kind: "pitfall-fix", replacement: expected },
    });
  }
}

// Wikidot は ]] が行末に無い [[include]] を展開しない。引数の中の [[...]] は対応を数えて読み飛ばす
function collectIncludeTrailingSpaceIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  for (const match of source.matchAll(/^\[\[include\s/gim)) {
    if (isOffsetInRanges(match.index, protectedRanges)) {
      continue;
    }
    const brackets = /\[\[\[?|\]\]\]?/g;
    brackets.lastIndex = match.index;
    let depth = 0;
    let token = brackets.exec(source);
    while (token != null) {
      depth += token[0].startsWith("[") ? 1 : -1;
      if (depth === 0) {
        break;
      }
      token = brackets.exec(source);
    }
    if (token == null) {
      continue;
    }
    const end = token.index + token[0].length;
    const space = /^[^\S\r\n]+(?=\r?\n|$)/.exec(source.slice(end))?.[0];
    if (space == null) {
      continue;
    }
    issues.push({
      ruleId: "wikidot-pitfall",
      code: "include-trailing-space",
      severity: "error",
      message: messages.lint.includeTrailingSpace,
      start: offsetToLineColumn(lineIndex, end),
      end: offsetToLineColumn(lineIndex, end + space.length),
      fix: { kind: "pitfall-fix", replacement: "" },
    });
  }
}

function collectNestedCollapsibleIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const regex = /\[\[(\/?)collapsible(?:\s[^\]]*)?\]\]/gi;
  let depth = 0;
  let match = regex.exec(source);

  while (match != null) {
    const start = match.index;
    const isClose = match[1] === "/";
    if (!isOffsetInRanges(start, protectedRanges)) {
      if (isClose) {
        depth = Math.max(0, depth - 1);
      } else {
        if (depth >= 1) {
          issues.push({
            ruleId: "wikidot-pitfall",
            code: "nested-collapsible",
            severity: "error",
            message: messages.lint.nestedCollapsible,
            start: offsetToLineColumn(lineIndex, start),
            end: offsetToLineColumn(lineIndex, start + match[0].length),
          });
        }
        depth += 1;
      }
    }
    match = regex.exec(source);
  }
}

function collectIncludeInCodeIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  for (const range of protectedRanges) {
    if (range.kind !== "code") {
      continue;
    }
    const blockText = source.slice(range.start, range.end);
    const lines = blockText.split("\n");
    let relOffset = 0;

    for (let i = 0; i < lines.length; i += 1) {
      const rawLine = lines[i] ?? "";
      const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
      const absLineStart = range.start + relOffset;
      relOffset += rawLine.length + 1;

      if (i === 0) {
        continue;
      }

      const includeMatch = /^(\[\[include(?:\s|$)[^\]]*\]\]?)/i.exec(line);
      if (includeMatch != null) {
        const tag = includeMatch[1] ?? "[[include";
        issues.push({
          ruleId: "wikidot-pitfall",
          code: "include-in-code",
          severity: "warning",
          message: messages.lint.includeInCode,
          start: offsetToLineColumn(lineIndex, absLineStart),
          end: offsetToLineColumn(lineIndex, absLineStart + tag.length),
          fix: { kind: "pitfall-fix", replacement: ` ${tag}` },
        });
      }
    }
  }
}

function collectListModulePitfalls(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const openRegex = /\[\[module\s+(ListPages|ListUsers)\b([^\]]*)\]\]/gi;
  const closeRegex = /\[\[\/module\]\]/gi;
  const listPagesOpenTags: {
    readonly start: number;
    readonly end: number;
    readonly hasUrlAttrPrefix: boolean;
  }[] = [];

  let match = openRegex.exec(source);
  while (match != null) {
    const start = match.index;
    const fullTag = match[0];
    const moduleName = match[1] ?? "ListPages";
    const attrs = match[2] ?? "";

    if (!isOffsetInRanges(start, protectedRanges)) {
      const isListPages = moduleName.toLowerCase() === "listpages";
      if (isListPages) {
        listPagesOpenTags.push({
          start,
          end: start + fullTag.length,
          hasUrlAttrPrefix: /\burlAttrPrefix\s*=/i.test(attrs),
        });

        const ascMatch = /\border\s*=\s*(["'])([^"']*?)(\s+asc)\1/i.exec(attrs);
        if (ascMatch != null) {
          const attrsStart = start + fullTag.indexOf(attrs);
          const ascSuffix = ascMatch[3] ?? " asc";
          const suffixOffsetInMatch = ascMatch[0].lastIndexOf(ascSuffix);
          const ascStart = attrsStart + ascMatch.index + suffixOffsetInMatch;
          issues.push({
            ruleId: "wikidot-pitfall",
            code: "listpages-order-asc",
            severity: "warning",
            message: messages.lint.listPagesOrderAsc,
            start: offsetToLineColumn(lineIndex, ascStart),
            end: offsetToLineColumn(lineIndex, ascStart + ascSuffix.length),
            fix: { kind: "pitfall-fix", replacement: "" },
          });
        }
      }

      const bodyStart = start + fullTag.length;
      closeRegex.lastIndex = bodyStart;
      let closeMatch = closeRegex.exec(source);
      while (closeMatch != null && isOffsetInRanges(closeMatch.index, protectedRanges)) {
        closeMatch = closeRegex.exec(source);
      }

      if (closeMatch != null) {
        const bodyEnd = closeMatch.index;
        const embeddedRegex = /\[\[(html|code)(?:\s[^\]]*)?\]\]/gi;
        const bodySlice = source.slice(bodyStart, bodyEnd);
        let embeddedMatch = embeddedRegex.exec(bodySlice);
        while (embeddedMatch != null) {
          const absPos = bodyStart + embeddedMatch.index;
          const isInCommentOrRaw = isOffsetInCommentOrRaw(absPos, protectedRanges);
          if (!isInCommentOrRaw) {
            const blockName = (embeddedMatch[1] ?? "html").toLowerCase();
            issues.push({
              ruleId: "wikidot-pitfall",
              code: "module-embedded-block",
              severity: "error",
              message: messages.lint.moduleEmbeddedBlock(moduleName, `[[${blockName}]]`),
              start: offsetToLineColumn(lineIndex, absPos),
              end: offsetToLineColumn(lineIndex, absPos + embeddedMatch[0].length),
            });
          }
          embeddedMatch = embeddedRegex.exec(bodySlice);
        }
      }
    }

    match = openRegex.exec(source);
  }

  if (listPagesOpenTags.length >= 2) {
    for (const tag of listPagesOpenTags) {
      if (!tag.hasUrlAttrPrefix) {
        issues.push({
          ruleId: "wikidot-pitfall",
          code: "listpages-missing-url-attr-prefix",
          severity: "info",
          message: messages.lint.listPagesMissingUrlAttrPrefix,
          start: offsetToLineColumn(lineIndex, tag.start),
          end: offsetToLineColumn(lineIndex, tag.end),
        });
      }
    }
  }
}

function isOffsetInCommentOrRaw(
  offset: number,
  protectedRanges: readonly ProtectedRange[],
): boolean {
  for (const range of protectedRanges) {
    if (offset < range.start) {
      return false;
    }
    if (
      (range.kind === "comment" || range.kind === "raw") &&
      offset >= range.start &&
      offset < range.end
    ) {
      return true;
    }
  }
  return false;
}

function collectCssImportAmpIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const importUrlRegex = /@import\s+url\(\s*([^)]+)\s*\)/gi;

  for (const range of protectedRanges) {
    if (range.kind !== "module-css") {
      continue;
    }
    const cssBlock = source.slice(range.start, range.end);
    importUrlRegex.lastIndex = 0;
    let match = importUrlRegex.exec(cssBlock);
    while (match != null) {
      const inner = match[1] ?? "";
      const innerOffset = match[0].indexOf(inner);
      let ampIndex = inner.indexOf("&");
      while (ampIndex !== -1) {
        const absAmp = range.start + match.index + innerOffset + ampIndex;
        issues.push({
          ruleId: "wikidot-pitfall",
          code: "css-import-unescaped-amp",
          severity: "warning",
          message: messages.lint.cssImportUnescapedAmp,
          start: offsetToLineColumn(lineIndex, absAmp),
          end: offsetToLineColumn(lineIndex, absAmp + 1),
          fix: { kind: "pitfall-fix", replacement: "\\26 " },
        });
        ampIndex = inner.indexOf("&", ampIndex + 1);
      }
      match = importUrlRegex.exec(cssBlock);
    }
  }
}

function collectDeprecatedEmbedAudioIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const regex = /\[\[embedaudio(?:\s[^\]]*)?\]\]/gi;
  let match = regex.exec(source);
  while (match != null) {
    const start = match.index;
    if (!isOffsetInRanges(start, protectedRanges)) {
      issues.push({
        ruleId: "wikidot-pitfall",
        code: "deprecated-embedaudio",
        severity: "warning",
        message: messages.lint.deprecatedEmbedAudio,
        start: offsetToLineColumn(lineIndex, start),
        end: offsetToLineColumn(lineIndex, start + match[0].length),
      });
    }
    match = regex.exec(source);
  }
}
