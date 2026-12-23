import { describe, expect, it } from "vitest";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile } from "../src/core/profiles";
import { applyAllFixes } from "../src/core/quickFix";

const run = (source: string) =>
  analyzeDocument(source, createLintConfigForProfile("scp-jp"), "ja").filter((i) => i.code === "unclosed-bracket");

describe("unclosed-bracket", () => {
  it.each([
    ["**著者:** [[*user kazunaru100 ]\r\n", "**著者:** [[*user kazunaru100]]\r\n"],
    ["[[*user foo\n", "[[*user foo]]\n"],
    ["[[span class=\"a\"]x[[/span]]", "[[span class=\"a\"]]x[[/span]]"],
    ["[[[scp-173]]", "[[[scp-173]]]"],
    ["[[[scp-173|像]", "[[[scp-173|像]]]"],
  ])("%j を指摘して修正する", (source, fixed) => {
    const issues = run(source);
    expect(issues).toHaveLength(1);
    expect(applyAllFixes(source, issues).text).toBe(fixed);
  });

  it.each([
    "[[*user foo]]",
    "[[[scp-173|[補遺]]]]",
    "[[[page|[[*user foo]] の記事]]]",
    "[[include :a:b |x=1\n|y=2]]",
    "[[span data-a=\"]\"]]x[[/span]]",
    "[[$ a] $]]",
    "@@[[*user foo ]@@",
    "[!-- [[*user foo ] --]",
    "[[code]]\n[[a]\n[[/code]]",
    "配列[[1], [2]]",
  ])("%j は指摘しない", (source) => {
    expect(run(source)).toEqual([]);
  });
});
