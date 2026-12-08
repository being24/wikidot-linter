import { describe, expect, it } from "vitest";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile } from "../src/core/profiles";
import { applyAllFixes } from "../src/core/quickFix";
import { SAMPLE_DOCUMENTS } from "../src/core/samples";

const GENERIC = createLintConfigForProfile("generic");
const SCP_JP = createLintConfigForProfile("scp-jp");
const SCP_EN = createLintConfigForProfile("scp-en");

describe("wikidot pitfalls (generic)", () => {
  it("detects and fixes missing space after blockquote marker including blank quote lines", () => {
    const source = ">本文\n>\n>>ネスト\n> 正常な引用";
    const issues = analyzeDocument(source, GENERIC, "ja");
    expect(issues.filter((i) => i.code === "quote-missing-space")).toHaveLength(3);

    const { text } = applyAllFixes(source, issues);
    expect(text).toBe("> 本文\n> \n>> ネスト\n> 正常な引用");
    expect(analyzeDocument(text, GENERIC, "ja")).toEqual([]);
  });

  it("detects standalone block tag edge whitespace and inline text without duplicating parser diagnostics", () => {
    const source = "[[=]] \n中央\n[[/=]]\n  [[div]]\n本文[[/div]]";
    const issues = analyzeDocument(source, GENERIC, "ja");

    expect(issues.some((i) => i.code === "standalone-block-trailing-space")).toBe(true);
    expect(issues.some((i) => i.code === "standalone-block-inline-text")).toBe(true);

    const { text } = applyAllFixes(source, issues);
    expect(text).toBe("[[=]]\n中央\n[[/=]]\n[[div]]\n本文[[/div]]");
  });

  it("detects and fixes trailing spaces after forced line break ' _'", () => {
    const source = "1行目 _  \n2行目";
    const issues = analyzeDocument(source, GENERIC, "ja");
    expect(issues.map((i) => i.code)).toContain("forced-break-trailing-space");

    const { text } = applyAllFixes(source, issues);
    expect(text).toBe("1行目 _\n2行目");
    expect(analyzeDocument(text, GENERIC, "ja")).toEqual([]);
  });

  it("detects nested collapsible blocks", () => {
    const source = [
      '[[collapsible show="+ 外" hide="- 閉"]]',
      '[[collapsible show="+ 内" hide="- 閉"]]',
      "本文",
      "[[/collapsible]]",
      "[[/collapsible]]",
    ].join("\n");
    const issues = analyzeDocument(source, GENERIC, "ja");
    expect(issues.some((i) => i.code === "nested-collapsible")).toBe(true);
  });

  it("detects and escapes [[include]] at column 0 inside [[code]] blocks", () => {
    const source = "[[code]]\n[[include :scp-jp:component:jstyles]]\n [[include already-escaped]]\n[[/code]]";
    const issues = analyzeDocument(source, GENERIC, "ja");
    expect(issues.filter((i) => i.code === "include-in-code")).toHaveLength(1);

    const { text } = applyAllFixes(source, issues);
    expect(text).toContain("\n [[include :scp-jp:component:jstyles]]\n");
    expect(analyzeDocument(text, GENERIC, "ja")).toEqual([]);
  });

  it("detects raw [[html]]/[[code]] inside ListPages but allows %%content{0}%% workaround", () => {
    const broken = "[[module ListPages]]\n[[html]]\n<div>a</div>\n[[/html]]\n[[/module]]";
    expect(
      analyzeDocument(broken, GENERIC, "ja").some((i) => i.code === "module-embedded-block"),
    ).toBe(true);

    const workaround =
      '[[module ListPages range="." separate="yes"]]\n[[%%content{0}%%html]]\n<div>a</div>\n[[/html]]\n[[/module]]';
    expect(
      analyzeDocument(workaround, GENERIC, "ja").some((i) => i.code === "module-embedded-block"),
    ).toBe(false);
  });

  it("detects and fixes invalid 'asc' in ListPages order and warns on multiple ListPages without urlAttrPrefix", () => {
    const source = [
      '[[module ListPages order="rating asc"]]',
      "%%title%%",
      "[[/module]]",
      "[[module ListPages]]",
      "%%title%%",
      "[[/module]]",
    ].join("\n");

    const issues = analyzeDocument(source, GENERIC, "ja");
    expect(issues.filter((i) => i.code === "listpages-order-asc")).toHaveLength(1);
    expect(issues.filter((i) => i.code === "listpages-missing-url-attr-prefix")).toHaveLength(2);

    const { text } = applyAllFixes(source, issues);
    expect(text).toContain('order="rating"');
  });

  it("detects and escapes unescaped '&' in CSS @import url()", () => {
    const source = [
      "[[module CSS]]",
      '@import url("https://fonts.googleapis.com/css2?family=A&family=B&display=swap");',
      "[[/module]]",
    ].join("\n");

    const issues = analyzeDocument(source, GENERIC, "ja");
    expect(issues.filter((i) => i.code === "css-import-unescaped-amp")).toHaveLength(2);

    const { text } = applyAllFixes(source, issues);
    expect(text).toContain("family=A\\26 family=B\\26 display=swap");
    expect(analyzeDocument(text, GENERIC, "ja")).toEqual([]);
  });

  it("warns on deprecated [[embedaudio]]", () => {
    const source = "[[embedaudio]]test[[/embedaudio]]";
    expect(
      analyzeDocument(source, GENERIC, "ja").some((i) => i.code === "deprecated-embedaudio"),
    ).toBe(true);
  });
});

describe("site policy rules (SCP-JP / SCP-EN)", () => {
  it("flags standalone [[module Rate]] only under SCP-JP profile", () => {
    const source = "[[module Rate]]";
    expect(
      analyzeDocument(source, SCP_JP, "ja").some((i) => i.code === "scp-jp-standalone-rate"),
    ).toBe(true);
    expect(
      analyzeDocument(source, SCP_EN, "en").some((i) => i.code === "scp-jp-standalone-rate"),
    ).toBe(false);
    expect(
      analyzeDocument(source, GENERIC, "ja").some((i) => i.code === "scp-jp-standalone-rate"),
    ).toBe(false);
  });

  it("warns on plain {{teletype}} when jstyles is included, without false positives on ruby/kenten/wave/warichu", () => {
    const source = [
      "[[include :scp-jp:component:jstyles]]",
      "{{漢字^^かんじ^^}}",
      "{{,,ゴマ圏点,,}}",
      "{{//点圏点//}}",
      "__{{波線}}__",
      "--{{前半}}{{後半}}--",
      "{{plain-mono}}",
    ].join("\n");

    const issues = analyzeDocument(source, SCP_JP, "ja");
    const teletypeIssues = issues.filter((i) => i.code === "jstyles-plain-teletype");
    expect(teletypeIssues).toHaveLength(1);
    expect(teletypeIssues[0]?.start.line).toBe(6);
  });

  it("warns on audio-player autoplay and http:// resources with https:// quick-fix for wdfiles.com", () => {
    const source = [
      "[[include :scp-jp:component:audio-player |URL=https://example.com/a.mp3|autoplay=true]]",
      "[[image http://scp-jp.wdfiles.com/local--files/example/a.jpg]]",
      "[[module CSS]]",
      '@import url("http://scp-jp.wdfiles.com/local--code/theme/1");',
      "[[/module]]",
    ].join("\n");

    const issues = analyzeDocument(source, SCP_JP, "ja");
    expect(issues.some((i) => i.code === "audio-player-autoplay")).toBe(true);
    expect(issues.filter((i) => i.code === "http-resource-in-syntax")).toHaveLength(2);

    const { text } = applyAllFixes(source, issues);
    expect(text).toContain("https://scp-jp.wdfiles.com/local--files/example/a.jpg");
    expect(text).toContain('url("https://scp-jp.wdfiles.com/local--code/theme/1")');
  });

  it("validates built-in pitfalls-demo sample triggers pitfall/policy rules and cleanly applies all fixes", () => {
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === "pitfalls-demo");
    expect(sample).toBeDefined();

    const before = analyzeDocument(sample!.source, SCP_JP, "ja");
    const codes = new Set(before.map((i) => i.code));
    expect(codes.has("scp-jp-standalone-rate")).toBe(true);
    expect(codes.has("jstyles-plain-teletype")).toBe(true);
    expect(codes.has("quote-missing-space")).toBe(true);
    expect(codes.has("standalone-block-trailing-space")).toBe(true);
    expect(codes.has("forced-break-trailing-space")).toBe(true);
    expect(codes.has("nested-collapsible")).toBe(true);
    expect(codes.has("include-in-code")).toBe(true);
    expect(codes.has("listpages-order-asc")).toBe(true);
    expect(codes.has("module-embedded-block")).toBe(true);
    expect(codes.has("css-import-unescaped-amp")).toBe(true);
    expect(codes.has("http-resource-in-syntax")).toBe(true);
    expect(codes.has("deprecated-embedaudio")).toBe(true);

    const fixableBefore = before.filter((i) => i.fix != null);
    expect(fixableBefore.length).toBeGreaterThanOrEqual(8);

    const { text, appliedCount } = applyAllFixes(sample!.source, before);
    expect(appliedCount).toBe(fixableBefore.length);

    const after = analyzeDocument(text, SCP_JP, "ja");
    expect(after.filter((i) => i.fix != null)).toEqual([]);
  });
});
