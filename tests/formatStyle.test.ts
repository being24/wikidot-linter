import { describe, expect, it } from "vitest";
import { analyzeDocument, type LintIssue } from "../src/core/linterCore";
import { createLintConfigForProfile } from "../src/core/profiles";
import { applyAllFixes, applySingleFix } from "../src/core/quickFix";
import { SAMPLE_DOCUMENTS } from "../src/core/samples";

const CONFIG = { ...createLintConfigForProfile("scp-jp"), formatStyle: true };

function formatIssues(source: string): LintIssue[] {
  return analyzeDocument(source, CONFIG, "ja").filter((i) => i.ruleId === "format-style");
}
function codes(source: string): string[] {
  return formatIssues(source).map((i) => i.code);
}
function fixed(source: string): string {
  return applyAllFixes(source, formatIssues(source)).text;
}

describe("label-colon-space", () => {
  it("flags a label whose colon is not followed by a half-width space, and inserts one", () => {
    const source = "**説明:**SCP-173 は彫像です。";
    expect(codes(source)).toEqual(["label-colon-space"]);
    expect(fixed(source)).toBe("**説明:** SCP-173 は彫像です。");
  });

  it("flags a full-width space after the label and replaces it", () => {
    expect(fixed("**特別収容プロトコル:**　SCP-173 は施錠します。")).toBe("**特別収容プロトコル:** SCP-173 は施錠します。");
  });

  it("reports a full-width colon together with a missing space as one issue with one fix", () => {
    expect(codes("**補遺：**本文")).toEqual(["label-colon-space"]);
    expect(fixed("**補遺：**本文")).toBe("**補遺:** 本文");
    expect(fixed("**補遺：**　本文")).toBe("**補遺:** 本文");
  });

  it("fixes only the colon when the space after the label is already correct", () => {
    expect(codes("**補遺：** 本文")).toEqual(["label-colon-space"]);
    expect(fixed("**補遺：** 本文")).toBe("**補遺:** 本文");
  });

  it("accepts one or more half-width spaces, a label alone on a line, and other bold text", () => {
    expect(codes("**説明:** 本文")).toEqual([]);
    expect(codes("**説明:**  二つの空白（公式の例にもある）")).toEqual([]);
    expect(codes("**説明:**")).toEqual([]);
    expect(codes("**注意:**本文")).toEqual([]);
  });

  it("does not look inside code, comments, or raw text", () => {
    expect(codes("[[code]]\n**説明:**本文\n[[/code]]")).toEqual([]);
    expect(codes("[!-- **説明:**本文 --]")).toEqual([]);
    expect(codes("@@**説明:**本文@@")).toEqual([]);
  });
});

describe("fullwidth-number", () => {
  it("flags full-width digits and hyphens in an SCP number and converts them", () => {
    expect(codes("SCP-１７３-JP は彫像です。")).toEqual(["fullwidth-number"]);
    expect(fixed("SCP-１７３-JP は彫像です。")).toBe("SCP-173-JP は彫像です。");
    expect(fixed("SCP－173－JP")).toBe("SCP-173-JP");
  });

  it("flags site numbers and clearance levels", () => {
    expect(fixed("サイト-８１ のレベル３職員")).toBe("サイト-81 のレベル3職員");
    expect(fixed("サイト-８１██ に保管")).toBe("サイト-81██ に保管");
  });

  it("accepts half-width numbers and unrelated full-width digits", () => {
    expect(codes("SCP-173-JP のサイト-81 レベル3")).toEqual([]);
    expect(codes("２０２６年の出来事です。")).toEqual([]);
  });

  it("does not touch tag attributes, links, or URLs", () => {
    expect(codes("[[include :scp-jp:component:acs |item-number=１７３-JP]]")).toEqual([]);
    expect(codes("[[[SCP-１７３-JP|表示名]]]")).toEqual([]);
    expect(codes("https://example.com/SCP-１７３")).toEqual([]);
  });
});

describe("redaction-char", () => {
  it("flags runs of look-alike block characters and replaces them with █ of the same length", () => {
    expect(codes("■■■■ 博士")).toEqual(["redaction-char"]);
    expect(fixed("■■■■ 博士 と ▇▇▇")).toBe("████ 博士 と ███");
  });

  it("accepts █ and a single look-alike character", () => {
    expect(codes("████ 博士")).toEqual([]);
    expect(codes("■ 印")).toEqual([]);
  });
});

describe("blank-line-before-label", () => {
  const body = (lines: string[]) => lines.join("\n");

  it("flags a label line that directly follows a text line, and inserts a blank line", () => {
    const source = body(["**アイテム番号:** SCP-173-JP", "**オブジェクトクラス:** Euclid"]);
    expect(codes(source)).toEqual(["blank-line-before-label"]);
    expect(fixed(source)).toBe(body(["**アイテム番号:** SCP-173-JP", "", "**オブジェクトクラス:** Euclid"]));
  });

  it("accepts a blank line before the label, the first line, and a tag-only line before it", () => {
    expect(codes(body(["**アイテム番号:** A", "", "**オブジェクトクラス:** B"]))).toEqual([]);
    expect(codes("**アイテム番号:** A")).toEqual([]);
    expect(codes(body(["[[module Rate]]", "**アイテム番号:** A"]))).toEqual([]);
    expect(codes(body(["[[/div]]", "**特別収容プロトコル:** A"]))).toEqual([]);
  });

  it("accepts a label directly after the end of a multi-line include such as an image block", () => {
    const afterImage = body([
      "[[include :scp-jp:component:image-block",
      "|name=https://example.com/a.jpg",
      "|caption=SCP-4463-JPの写真",
      "|clear=true]]",
      "**アイテム番号:** SCP-4463-JP",
    ]);
    expect(codes(afterImage)).toEqual([]);
    expect(codes(body(["[[include :scp-jp:component:image-block", "|name=a.jpg", "]]", "**オブジェクトクラス:** Keter"]))).toEqual([]);
  });

  it("treats a trailing ignore comment after the closing brackets as the end of a tag", () => {
    const source = body(["[[include :scp-jp:component:image-block", "|name=a.jpg", "|clear=true]] [!-- wdlint-disable-line x --]", "**アイテム番号:** SCP-1-JP"]);
    expect(codes(source)).toEqual([]);
  });

  it("still flags a label that follows an ordinary sentence ending in a full stop", () => {
    expect(codes(body(["財団は収容を続けています。", "**説明:** 本文"]))).toEqual(["blank-line-before-label"]);
  });

  it("does not flag bold text that is not at the start of a line, or quotes", () => {
    expect(codes(body(["本文", "> **説明:** 引用"]))).toEqual([]);
    expect(codes(body(["本文は **説明:** という語を含みます。"]))).toEqual([]);
  });

  it("accepts a label preceded by a strike-through marker as a label line", () => {
    expect(codes(body(["本文", "--**説明:** 打ち消し--"]))).toEqual(["blank-line-before-label"]);
  });
});

describe("paragraph-indent", () => {
  it("flags a line that starts with a full-width space as info, and removes the indent", () => {
    const issues = formatIssues("　これは一字下げです。");
    expect(issues.map((i) => [i.code, i.severity])).toEqual([["paragraph-indent", "info"]]);
    expect(fixed("　　これは二字下げです。")).toBe("これは二字下げです。");
  });

  it("accepts text without an indent, whitespace-only lines, and lines inside code", () => {
    expect(codes("字下げなし。")).toEqual([]);
    expect(codes("　\n本文")).toEqual([]);
    expect(codes("[[code]]\n　字下げ\n[[/code]]")).toEqual([]);
  });
});

describe("punctuation", () => {
  it("flags full-width comma and period after Japanese text as info and converts them", () => {
    const issues = formatIssues("財団は，対象を収容します．");
    expect(issues.map((i) => [i.code, i.severity])).toEqual([["punctuation", "info"], ["punctuation", "info"]]);
    expect(fixed("財団は，対象を収容します．")).toBe("財団は、対象を収容します。");
  });

  it("accepts Japanese punctuation, decimal points in full-width numbers, and punctuation after Latin text", () => {
    expect(codes("財団は、対象を収容します。")).toEqual([]);
    expect(codes("３．１４")).toEqual([]);
    expect(codes("Hello，world．")).toEqual([]);
  });

  it("does not touch URLs or links", () => {
    expect(codes("[[[scp-173|彫像，旧版]]]")).toEqual([]);
  });
});

describe("format-style as a whole", () => {
  it("is off unless the formatStyle option is on", () => {
    const off = analyzeDocument("**説明:**本文", { ...CONFIG, formatStyle: false }, "ja");
    expect(off.filter((i) => i.ruleId === "format-style")).toEqual([]);
  });

  it("is on by default only for the SCP-JP profile", () => {
    expect(createLintConfigForProfile("scp-jp").formatStyle).toBe(true);
    expect(createLintConfigForProfile("scp-en").formatStyle).toBe(false);
    expect(createLintConfigForProfile("generic").formatStyle).toBe(false);
  });

  it("reports nothing for the clean SCP-JP sample", () => {
    const clean = SAMPLE_DOCUMENTS.find((s) => s.id === "clean-jp");
    expect(clean).toBeDefined();
    expect(formatIssues(clean!.source)).toEqual([]);
  });

  it("produces a result with no remaining format issues after applying every fix", () => {
    const source = [
      "**アイテム番号:**SCP-１７３-JP",
      "**オブジェクトクラス：**Euclid",
      "　財団は，■■■ を収容します．",
    ].join("\n");
    const after = fixed(source);
    expect(formatIssues(after)).toEqual([]);
    expect(after).toBe(
      ["**アイテム番号:** SCP-173-JP", "", "**オブジェクトクラス:** Euclid", "財団は、███ を収容します。"].join("\n"),
    );
  });

  it("each single fix removes exactly its own issue", () => {
    const source = "**説明:**本文";
    const [issue] = formatIssues(source);
    expect(issue).toBeDefined();
    expect(codes(applySingleFix(source, issue!))).toEqual([]);
  });
});

describe("format-demo sample", () => {
  const sample = SAMPLE_DOCUMENTS.find((s) => s.id === "format-demo");

  it("shows every format rule once, and the ignore directives hide only the marked lines", () => {
    expect(sample).toBeDefined();
    const source = sample!.source;
    const lines = source.split("\n");
    const issues = formatIssues(source);

    expect(new Set(issues.map((i) => i.code))).toEqual(
      new Set(["label-colon-space", "fullwidth-number", "redaction-char", "blank-line-before-label", "paragraph-indent", "punctuation"]),
    );
    const ignoredLines = [
      lines.findIndex((l) => l.startsWith("**説明:**SCP-173-JP")),
      lines.findIndex((l) => l.startsWith("　この 1 字下げは意図的")),
      lines.findIndex((l) => l.startsWith("範囲の無視の例です")),
    ];
    expect(ignoredLines.every((n) => n >= 0)).toBe(true);
    expect(issues.filter((i) => ignoredLines.includes(i.start.line))).toEqual([]);
  });

  it("has no non-format issue other than the ones the demo intends", () => {
    const others = analyzeDocument(sample!.source, CONFIG, "ja").filter((i) => i.ruleId !== "format-style");
    expect(others).toEqual([]);
  });
});
