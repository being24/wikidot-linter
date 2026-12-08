import { describe, expect, it } from "vitest";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile } from "../src/core/profiles";
import { applyAllFixes, applySingleFix } from "../src/core/quickFix";
import { SAMPLE_DOCUMENTS } from "../src/core/samples";

const SCP_JP_CONFIG = createLintConfigForProfile("scp-jp");

describe("quickFix", () => {
  it("applies a single fix accurately on multibyte Japanese source", () => {
    const source = "[[include :scp-wiki:credit:start]]\n**タイトル:** テスト\n**著者:** [[*user a]]\n**作成年:** 2026\n[[include :scp-jp:credit:end]]";
    const issues = analyzeDocument(source, SCP_JP_CONFIG, "ja");
    const wikiIssue = issues.find((i) => i.ruleId === "cross-site-include");
    expect(wikiIssue).toBeDefined();

    const fixed = applySingleFix(source, wikiIssue!);
    expect(fixed).toContain("[[include :scp-jp:credit:start]]");
    expect(analyzeDocument(fixed, SCP_JP_CONFIG, "ja")).toEqual([]);
  });

  it("applies all fixes across multiple lines without offset drift and eliminates fixable issues", () => {
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === "lint-demo");
    expect(sample).toBeDefined();

    const issuesBefore = analyzeDocument(sample!.source, SCP_JP_CONFIG, "ja");
    const fixableBefore = issuesBefore.filter((i) => i.fix != null);
    expect(fixableBefore.length).toBeGreaterThanOrEqual(6);

    const { text, appliedCount } = applyAllFixes(sample!.source, issuesBefore);
    expect(appliedCount).toBe(fixableBefore.length);
    expect(text).toContain('[[collapsible show="+ 補遺を開く" hide="- 補遺を閉じる"]]');
    expect(text).toContain("[[include :scp-jp:component:anomaly-class-bar-source");
    expect(text).toContain("[[include :scp-jp:component:image-block");
    expect(text).toContain('[[collapsible show="+ 全角属性テスト" hide="- 閉じる"]]');
    expect(text).toContain("[!-- コメント内の :scp-wiki: や ［［全角］］ は警告対象外 --]");

    const issuesAfter = analyzeDocument(text, SCP_JP_CONFIG, "ja");
    expect(issuesAfter.filter((i) => i.fix != null)).toEqual([]);
  });

  it("returns unchanged text when no fixable issues exist", () => {
    const clean = SAMPLE_DOCUMENTS.find((s) => s.id === "clean-jp");
    expect(clean).toBeDefined();
    const issues = analyzeDocument(clean!.source, SCP_JP_CONFIG, "ja");
    expect(issues).toEqual([]);
    expect(applyAllFixes(clean!.source, issues)).toEqual({
      text: clean!.source,
      appliedCount: 0,
    });
  });
});
