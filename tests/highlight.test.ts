import { describe, expect, it } from "vitest";
import { type HighlightKind, highlightSource } from "../src/core/highlight";
import { SAMPLE_DOCUMENTS } from "../src/core/samples";

function kindsOf(source: string): [string, HighlightKind][] {
  return highlightSource(source).map((span) => [source.slice(span.start, span.end), span.kind]);
}

describe("highlightSource", () => {
  it("returns no spans for plain text and empty input", () => {
    expect(highlightSource("")).toEqual([]);
    expect(highlightSource("ただの本文 plain text")).toEqual([]);
  });

  it("separates block, module, include, and generic tags, pairing open and close tags", () => {
    const source = [
      "[[div class=\"box\"]]",
      "[[module Rate]]",
      "[[include :scp-jp:component:foo|a=b]]",
      "[[image a.png]]",
      "[[/div]]",
    ].join("\n");
    expect(kindsOf(source)).toEqual([
      ['[[div class="box"]]', "container"],
      ["[[module Rate]]", "module"],
      ["[[include :scp-jp:component:foo|a=b]]", "include"],
      ["[[image a.png]]", "tag"],
      ["[[/div]]", "container"],
    ]);
  });

  it("colors a tag that spans several lines as one include", () => {
    const source = "[[include :scp-jp:component:x\n|item=1\n]]";
    expect(kindsOf(source)).toEqual([[source, "include"]]);
  });

  it("keeps [[[link]]] as a link instead of splitting it into tags", () => {
    expect(kindsOf("参照: [[[SCP-173-JP|「補遺」]]]")).toEqual([
      ["[[[SCP-173-JP|「補遺」]]]", "link"],
    ]);
  });

  it("colors headings by line while tags inside keep their own kind", () => {
    expect(kindsOf('++ 見出し [[span class="a"]]強調[[/span]]')).toEqual([
      ["++ 見出し ", "heading"],
      ['[[span class="a"]]', "container"],
      ["強調", "heading"],
      ["[[/span]]", "container"],
    ]);
  });

  it("colors list and quote markers only, and table delimiters only", () => {
    expect(kindsOf("* 項目\n# 番号\n> 引用")).toEqual([
      ["* ", "list"],
      ["# ", "list"],
      ["> ", "list"],
    ]);
    expect(kindsOf("||~ 見出し||~ 値||\n|| a || b ||")).toEqual([
      ["||~", "table"],
      ["||~", "table"],
      ["||", "table"],
      ["||", "table"],
      ["||", "table"],
      ["||", "table"],
    ]);
  });

  it("does not treat bold markup at line start as a list", () => {
    expect(highlightSource("**タイトル:** テスト")).toEqual([]);
  });

  it("colors horizontal rules", () => {
    expect(kindsOf("----")).toEqual([["----", "rule"]]);
    expect(highlightSource("---")).toEqual([]);
  });

  it("lets comments and literal blocks override everything inside them", () => {
    expect(kindsOf("[!-- [[div]] + 見出し --]")).toEqual([["[!-- [[div]] + 見出し --]", "comment"]]);
    expect(kindsOf("[[code]]\n[[div]] ||\n[[/code]]")).toEqual([
      ["[[code]]\n[[div]] ||\n[[/code]]", "literal"],
    ]);
    expect(kindsOf("@@[[div]]@@")).toEqual([["@@[[div]]@@", "literal"]]);
    expect(kindsOf("[[html]]<b>x</b>[[/html]]")).toEqual([["[[html]]<b>x</b>[[/html]]", "literal"]]);
  });

  it("extends an unclosed comment to the end of the document", () => {
    expect(kindsOf("前\n[!-- 閉じ忘れ\n[[div]]")).toEqual([["[!-- 閉じ忘れ\n[[div]]", "comment"]]);
  });

  it("indexes spans by UTF-16 offset on multibyte text", () => {
    const source = "日本語の前置き [[div]] 本文";
    const [span] = highlightSource(source);
    expect(span).toEqual({ start: source.indexOf("[[div]]"), end: source.indexOf("[[div]]") + 7, kind: "container" });
  });

  it("returns sorted, non-overlapping spans for every sample document", () => {
    for (const sample of SAMPLE_DOCUMENTS) {
      const spans = highlightSource(sample.source);
      expect(spans.length).toBeGreaterThan(0);
      let previousEnd = 0;
      for (const span of spans) {
        expect(span.start).toBeGreaterThanOrEqual(previousEnd);
        expect(span.end).toBeGreaterThan(span.start);
        previousEnd = span.end;
      }
      expect(previousEnd).toBeLessThanOrEqual(sample.source.length);
    }
  });
});
