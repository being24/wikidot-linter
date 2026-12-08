import type { LintIssue } from "./linterCore";
import type { Messages } from "./messages";
import {
  isOffsetInRanges,
  offsetToLineColumn,
  type LineIndex,
  type ProtectedRange,
} from "./protectedRanges";

export function collectSiteRuleIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  targetSitePrefix: string | null | undefined,
  messages: Messages,
  issues: LintIssue[],
): void {
  const normalizedTarget = (targetSitePrefix ?? "").toLowerCase();
  if (normalizedTarget.length === 0) {
    return;
  }

  if (normalizedTarget === "scp-jp") {
    collectStandaloneRateIssues(source, lineIndex, protectedRanges, messages, issues);
    collectJstylesPlainTeletypeIssues(source, lineIndex, protectedRanges, messages, issues);
  }

  collectAudioPlayerAutoplayIssues(source, lineIndex, protectedRanges, messages, issues);
  collectHttpResourceIssues(source, lineIndex, protectedRanges, messages, issues);
}

function collectStandaloneRateIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const regex = /\[\[module\s+Rate(?:\s[^\]]*)?\]\]/gi;
  let match = regex.exec(source);
  while (match != null) {
    const start = match.index;
    if (!isOffsetInRanges(start, protectedRanges)) {
      issues.push({
        ruleId: "site-policy",
        code: "scp-jp-standalone-rate",
        severity: "error",
        message: messages.lint.scpJpStandaloneRate,
        start: offsetToLineColumn(lineIndex, start),
        end: offsetToLineColumn(lineIndex, start + match[0].length),
      });
    }
    match = regex.exec(source);
  }
}

function collectJstylesPlainTeletypeIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const jstylesIncludeRegex = /\[\[include\s+(?::?[a-z0-9-]+:)?component:jstyles(?:\s|\])/gi;
  let hasJstyles = false;
  let incMatch = jstylesIncludeRegex.exec(source);
  while (incMatch != null) {
    if (!isOffsetInRanges(incMatch.index, protectedRanges)) {
      hasJstyles = true;
      break;
    }
    incMatch = jstylesIncludeRegex.exec(source);
  }

  if (!hasJstyles) {
    return;
  }

  const teletypeRegex = /\{\{([^{}\n]+?)\}\}/g;
  let match = teletypeRegex.exec(source);
  while (match != null) {
    const start = match.index;
    const end = start + match[0].length;
    const inner = match[1] ?? "";

    if (!isOffsetInRanges(start, protectedRanges)) {
      const isRuby = /\^\^[^^\n]+\^\^/.test(inner);
      const isGomaKenten = inner.startsWith(",,") && inner.endsWith(",,") && inner.length > 4;
      const isDotKenten = inner.startsWith("//") && inner.endsWith("//") && inner.length > 4;
      const isWaveUnderline =
        source.slice(Math.max(0, start - 2), start) === "__" &&
        source.slice(end, end + 2) === "__";
      const isWarichu =
        (source.slice(Math.max(0, start - 2), start) === "--" &&
          source.slice(end, end + 2) === "{{") ||
        (source.slice(Math.max(0, start - 2), start) === "}}" &&
          source.slice(end, end + 2) === "--");

      if (!isRuby && !isGomaKenten && !isDotKenten && !isWaveUnderline && !isWarichu) {
        issues.push({
          ruleId: "site-policy",
          code: "jstyles-plain-teletype",
          severity: "warning",
          message: messages.lint.jstylesPlainTeletype,
          start: offsetToLineColumn(lineIndex, start),
          end: offsetToLineColumn(lineIndex, end),
        });
      }
    }

    match = teletypeRegex.exec(source);
  }
}

function collectAudioPlayerAutoplayIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const includeRegex =
    /\[\[include\s+(?::?[a-z0-9-]+:)?component:audio-player\b([\s\S]*?)\]\]/gi;
  let match = includeRegex.exec(source);
  while (match != null) {
    const start = match.index;
    const body = match[1] ?? "";
    if (!isOffsetInRanges(start, protectedRanges)) {
      const autoplayMatch = /\bautoplay\s*=\s*(?!false\b|no\b|0\b)([^\s|\]]+)/i.exec(body);
      if (autoplayMatch != null) {
        const bodyOffset = match[0].indexOf(body);
        const absStart = start + bodyOffset + autoplayMatch.index;
        issues.push({
          ruleId: "site-policy",
          code: "audio-player-autoplay",
          severity: "warning",
          message: messages.lint.audioPlayerAutoplay,
          start: offsetToLineColumn(lineIndex, absStart),
          end: offsetToLineColumn(lineIndex, absStart + autoplayMatch[0].length),
        });
      }
    }
    match = includeRegex.exec(source);
  }
}

function collectHttpResourceIssues(
  source: string,
  lineIndex: LineIndex,
  protectedRanges: readonly ProtectedRange[],
  messages: Messages,
  issues: LintIssue[],
): void {
  const imageTagRegex = /\[\[(?:[=<>]|f[<>])?image\s+(http:\/\/[^\s\]]+)/gi;
  let imgMatch = imageTagRegex.exec(source);
  while (imgMatch != null) {
    const start = imgMatch.index;
    const url = imgMatch[1] ?? "";
    if (url.length > 0 && !isOffsetInRanges(start, protectedRanges)) {
      const urlOffset = start + imgMatch[0].indexOf(url);
      pushHttpIssue(urlOffset, url, lineIndex, messages, issues);
    }
    imgMatch = imageTagRegex.exec(source);
  }

  const imageBlockRegex =
    /\[\[include\s+(?::?[a-z0-9-]+:)?component:image-block(?:-base)?\b([\s\S]*?)\]\]/gi;
  let blockMatch = imageBlockRegex.exec(source);
  while (blockMatch != null) {
    const start = blockMatch.index;
    const body = blockMatch[1] ?? "";
    if (!isOffsetInRanges(start, protectedRanges)) {
      const nameMatch = /\bname\s*=\s*(http:\/\/[^\s|\]]+)/i.exec(body);
      if (nameMatch != null) {
        const url = nameMatch[1] ?? "";
        const bodyOffset = blockMatch[0].indexOf(body);
        const urlOffset =
          start + bodyOffset + nameMatch.index + nameMatch[0].indexOf(url);
        pushHttpIssue(urlOffset, url, lineIndex, messages, issues);
      }
    }
    blockMatch = imageBlockRegex.exec(source);
  }

  const cssUrlRegex = /url\(\s*["']?(http:\/\/[^"')\s]+)["']?\s*\)/gi;
  for (const range of protectedRanges) {
    if (range.kind !== "module-css") {
      continue;
    }
    const cssText = source.slice(range.start, range.end);
    cssUrlRegex.lastIndex = 0;
    let cssMatch = cssUrlRegex.exec(cssText);
    while (cssMatch != null) {
      const url = cssMatch[1] ?? "";
      if (url.length > 0) {
        const urlOffset = range.start + cssMatch.index + cssMatch[0].indexOf(url);
        pushHttpIssue(urlOffset, url, lineIndex, messages, issues);
      }
      cssMatch = cssUrlRegex.exec(cssText);
    }
  }
}

function pushHttpIssue(
  urlOffset: number,
  url: string,
  lineIndex: LineIndex,
  messages: Messages,
  issues: LintIssue[],
): void {
  const isWdfiles = /^http:\/\/[a-z0-9-]+\.wdfiles\.com\//i.test(url);
  issues.push({
    ruleId: "site-policy",
    code: "http-resource-in-syntax",
    severity: "warning",
    message: messages.lint.httpResourceInSyntax(url),
    start: offsetToLineColumn(lineIndex, urlOffset),
    end: offsetToLineColumn(lineIndex, urlOffset + (isWdfiles ? "http://".length : url.length)),
    ...(isWdfiles ? { fix: { kind: "pitfall-fix", replacement: "https://" } } : {}),
  });
}
