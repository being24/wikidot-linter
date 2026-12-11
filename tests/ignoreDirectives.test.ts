import { describe, expect, it } from "vitest";
import {
  applyIgnore,
  filterIgnoredIssues,
  findUnknownRuleNames,
  parseIgnoreDirectives,
} from "../src/core/ignoreDirectives";
import { analyzeDocument, DEFAULT_LINT_CONFIG, type LintIssue, type LintRuleId } from "../src/core/linterCore";

function issue(line: number, ruleId: LintRuleId, code: string): LintIssue {
  return {
    ruleId,
    code,
    severity: "warning",
    message: "m",
    start: { line, character: 0 },
    end: { line, character: 1 },
  };
}

describe("parseIgnoreDirectives", () => {
  it("parses the four directive kinds with code lists separated by commas or spaces", () => {
    const source = [
      "a [!-- wdlint-disable-line alpha --]",
      "[!-- wdlint-disable-next-line alpha, beta gamma --]",
      "[!-- wdlint-disable --]",
      "[!-- wdlint-enable alpha --]",
    ].join("\n");
    expect(parseIgnoreDirectives(source).map((d) => [d.kind, d.codes, d.line])).toEqual([
      ["disable-line", ["alpha"], 0],
      ["disable-next-line", ["alpha", "beta", "gamma"], 1],
      ["disable", [], 2],
      ["enable", ["alpha"], 3],
    ]);
  });

  it("ignores ordinary comments, unknown directive kinds, and comments inside code or raw text", () => {
    const source = [
      "[!-- ふつうのコメント --]",
      "[!-- wdlint-disable-everything --]",
      "[[code]]",
      "[!-- wdlint-disable-line alpha --]",
      "[[/code]]",
      "@@[!-- wdlint-disable-line alpha --]@@",
    ].join("\n");
    expect(parseIgnoreDirectives(source)).toEqual([]);
  });

  it("reads a directive from a multi-line comment on the line where it starts", () => {
    const directives = parseIgnoreDirectives("x\n[!-- wdlint-disable-line alpha\n --]");
    expect(directives.map((d) => [d.kind, d.line])).toEqual([["disable-line", 1]]);
  });
});

describe("filterIgnoredIssues", () => {
  it("disable-line ignores only issues on the same line", () => {
    const directives = parseIgnoreDirectives("a [!-- wdlint-disable-line alpha --]\nb");
    const kept = filterIgnoredIssues([issue(0, "format-style", "alpha"), issue(1, "format-style", "alpha")], directives);
    expect(kept.map((i) => i.start.line)).toEqual([1]);
  });

  it("disable-next-line ignores only issues on the following line", () => {
    const directives = parseIgnoreDirectives("[!-- wdlint-disable-next-line alpha --]\nb\nc");
    const kept = filterIgnoredIssues(
      [issue(0, "format-style", "alpha"), issue(1, "format-style", "alpha"), issue(2, "format-style", "alpha")],
      directives,
    );
    expect(kept.map((i) => i.start.line)).toEqual([0, 2]);
  });

  it("ignores a range until enable, or to the end of the document without enable", () => {
    const text = ["a", "[!-- wdlint-disable alpha --]", "b", "[!-- wdlint-enable alpha --]", "c"].join("\n");
    const issues = [0, 2, 4].map((n) => issue(n, "format-style", "alpha"));
    expect(filterIgnoredIssues(issues, parseIgnoreDirectives(text)).map((i) => i.start.line)).toEqual([0, 4]);

    const noEnable = ["a", "[!-- wdlint-disable alpha --]", "b", "c"].join("\n");
    expect(filterIgnoredIssues(issues.slice(0, 2), parseIgnoreDirectives(noEnable)).map((i) => i.start.line)).toEqual([0]);
  });

  it("matches by issue code or by rule category, and an empty list matches everything", () => {
    const issues = [issue(1, "format-style", "alpha"), issue(1, "format-style", "beta"), issue(1, "wikidot-pitfall", "gamma")];
    const byCode = parseIgnoreDirectives("[!-- wdlint-disable-next-line alpha --]");
    expect(filterIgnoredIssues(issues, byCode).map((i) => i.code)).toEqual(["beta", "gamma"]);
    const byRule = parseIgnoreDirectives("[!-- wdlint-disable-next-line format-style --]");
    expect(filterIgnoredIssues(issues, byRule).map((i) => i.code)).toEqual(["gamma"]);
    const all = parseIgnoreDirectives("[!-- wdlint-disable-next-line --]");
    expect(filterIgnoredIssues(issues, all)).toEqual([]);
  });

  it("enable with codes re-enables only those after a disable of everything", () => {
    const text = ["[!-- wdlint-disable --]", "[!-- wdlint-enable alpha --]", "x"].join("\n");
    const kept = filterIgnoredIssues([issue(2, "format-style", "alpha"), issue(2, "format-style", "beta")], parseIgnoreDirectives(text));
    expect(kept.map((i) => i.code)).toEqual(["alpha"]);
  });

  it("enable without codes re-enables everything", () => {
    const text = ["[!-- wdlint-disable alpha --]", "[!-- wdlint-enable --]", "x"].join("\n");
    expect(filterIgnoredIssues([issue(2, "format-style", "alpha")], parseIgnoreDirectives(text))).toHaveLength(1);
  });

  it("keeps everything when there are no directives", () => {
    const issues = [issue(0, "format-style", "alpha")];
    expect(filterIgnoredIssues(issues, [])).toEqual(issues);
  });
});

describe("findUnknownRuleNames", () => {
  it("lists names that are neither a known code nor a known rule category", () => {
    const known = new Set(["alpha", "format-style"]);
    const directives = parseIgnoreDirectives("a [!-- wdlint-disable-line alpha, alhpa, format-style --]");
    expect(findUnknownRuleNames(directives, known).map((u) => u.name)).toEqual(["alhpa"]);
  });
});

describe("applyIgnore", () => {
  it("appends a disable-line comment at the end of the issue's line", () => {
    const source = "一行目\n**説明:**本文\n三行目";
    expect(applyIgnore(source, issue(1, "format-style", "label-colon-space"))).toBe(
      "一行目\n**説明:**本文 [!-- wdlint-disable-line label-colon-space --]\n三行目",
    );
  });

  it("adds the code to an existing disable-line comment on that line instead of a second comment", () => {
    const source = "x [!-- wdlint-disable-line alpha --]";
    expect(applyIgnore(source, issue(0, "format-style", "beta"))).toBe("x [!-- wdlint-disable-line alpha, beta --]");
  });

  it("does not change a line that already ignores the code or everything", () => {
    expect(applyIgnore("x [!-- wdlint-disable-line alpha --]", issue(0, "format-style", "alpha"))).toBe(
      "x [!-- wdlint-disable-line alpha --]",
    );
    expect(applyIgnore("x [!-- wdlint-disable-line --]", issue(0, "format-style", "alpha"))).toBe("x [!-- wdlint-disable-line --]");
  });

  it("keeps a trailing carriage return after the comment", () => {
    expect(applyIgnore("a\r\nb", issue(0, "format-style", "alpha"))).toBe("a [!-- wdlint-disable-line alpha --]\r\nb");
  });

  it("returns undefined for a line inside a code block, where a comment would become code", () => {
    const source = "[[code]]\nfoo\n[[/code]]";
    expect(applyIgnore(source, issue(1, "wikidot-pitfall", "include-in-code"))).toBeUndefined();
  });
});

describe("analyzeDocument with ignore directives", () => {
  const config = { ...DEFAULT_LINT_CONFIG };

  it("drops an existing rule's issue that the line directive names, and keeps it without the directive", () => {
    const bad = "［［div］］\n本文\n［［/div］］";
    expect(analyzeDocument(bad, config, "ja").some((i) => i.code === "fullwidth-bracket")).toBe(true);
    const ignored = "［［div］］ [!-- wdlint-disable-line fullwidth-bracket --]\n本文\n［［/div］］ [!-- wdlint-disable-line fullwidth-syntax --]";
    expect(analyzeDocument(ignored, config, "ja").filter((i) => i.code === "fullwidth-bracket")).toEqual([]);
  });

  it("reports a misspelled rule name as an info issue", () => {
    const source = "本文 [!-- wdlint-disable-line fullwidth-brackett --]";
    const issues = analyzeDocument(source, config, "ja");
    const unknown = issues.find((i) => i.ruleId === "ignore-directive");
    expect(unknown).toMatchObject({ code: "unknown-rule", severity: "info" });
    expect(unknown?.message).toContain("fullwidth-brackett");
  });

  it("does not report a valid rule name or a rule category", () => {
    const source = "a [!-- wdlint-disable-line fullwidth-syntax, parser, unclosed-block --]";
    expect(analyzeDocument(source, config, "ja").filter((i) => i.ruleId === "ignore-directive")).toEqual([]);
  });
});

describe("ignore directives and the formatter", () => {
  it("keeps every directive comment intact, so ignored issues stay ignored after formatting", async () => {
    const { formatWikidot } = await import("../src/core/formatterCore");
    const { SAMPLE_DOCUMENTS } = await import("../src/core/samples");
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === "format-demo");
    expect(sample).toBeDefined();
    const formatted = formatWikidot(sample!.source);
    const directivesBefore = parseIgnoreDirectives(sample!.source).map((d) => [d.kind, d.codes]);
    expect(parseIgnoreDirectives(formatted).map((d) => [d.kind, d.codes])).toEqual(directivesBefore);
    expect(formatWikidot(formatted)).toBe(formatted);
  });
});
