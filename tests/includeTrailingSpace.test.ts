import { describe, expect, it } from "vitest";
import { applyIgnore } from "../src/core/ignoreDirectives";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile } from "../src/core/profiles";
import { applyAllFixes } from "../src/core/quickFix";

const lint = (source: string) => analyzeDocument(source, createLintConfigForProfile("scp-jp"), "ja");
const run = (source: string) => lint(source).filter((i) => i.code === "include-trailing-space");

describe("include-trailing-space", () => {
  it.each([
    ["[[include :scp-jp:credit:end]] \r\nx", "[[include :scp-jp:credit:end]]\r\nx"],
    ["[[include :a:b]]　\t", "[[include :a:b]]"],
    ["[[include :a:b\n|x=[[*user foo]]\n|y=[[[page]]]]] \n", "[[include :a:b\n|x=[[*user foo]]\n|y=[[[page]]]]]\n"],
  ])("%j を指摘して修正する", (source, fixed) => {
    const issues = run(source);
    expect(issues).toHaveLength(1);
    expect(applyAllFixes(source, issues).text).toBe(fixed);
  });

  it.each([
    "[[include :a:b]]\n",
    "[[include :a:b |x=1]]\r\n",
    "[[code]]\n[[include :a:b]] \n[[/code]]",
    "[!--\n[[include :a:b]] \n--]",
    "text [[include :a:b]] \n",
  ])("%j は指摘しない", (source) => {
    expect(run(source)).toEqual([]);
  });

  it("無視すると指摘が消え、新しい指摘が増えない", () => {
    const source = "[[include :a:b]] \nx\n";
    const [issue] = run(source);
    const ignored = applyIgnore(source, issue!)!;
    expect(lint(ignored).map((i) => i.code)).toEqual(lint(source).map((i) => i.code).filter((c) => c !== issue!.code));
  });
});
