import { describe, expect, it } from "vitest";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile, parseSiteProfileId } from "../src/core/profiles";
import { applyAllFixes } from "../src/core/quickFix";

describe("profiles", () => {
  it("falls back to scp-jp for invalid or missing profile ids", () => {
    expect(parseSiteProfileId("generic")).toBe("generic");
    expect(parseSiteProfileId("scp-jp")).toBe("scp-jp");
    expect(parseSiteProfileId("scp-en")).toBe("scp-en");
    expect(parseSiteProfileId("scp-ko")).toBe("scp-jp");
    expect(parseSiteProfileId(null)).toBe("scp-jp");
    expect(parseSiteProfileId(undefined)).toBe("scp-jp");
  });

  it("does not emit cross-site include or credit warnings under generic profile", () => {
    const source = [
      "[[include :scp-wiki:component:image-block |name=a.jpg]]",
      "[[include :scp-jp:credit:start]]",
    ].join("\n");

    const issues = analyzeDocument(source, createLintConfigForProfile("generic"), "ja");
    expect(issues).toEqual([]);
  });

  it("flags :scp-wiki: under scp-jp and :scp-jp: under scp-en symmetrically", () => {
    const enSource = "[[include :scp-wiki:component:image-block |name=a.jpg]]";
    const jpSource = "[[include :scp-jp:component:image-block |name=a.jpg]]";

    expect(analyzeDocument(enSource, createLintConfigForProfile("scp-en"), "en")).toEqual([]);
    expect(analyzeDocument(jpSource, createLintConfigForProfile("scp-jp"), "ja")).toEqual([]);

    const jpIssuesOnEn = analyzeDocument(enSource, createLintConfigForProfile("scp-jp"), "ja");
    expect(jpIssuesOnEn).toHaveLength(1);
    expect(jpIssuesOnEn[0]?.ruleId).toBe("cross-site-include");
    expect(applyAllFixes(enSource, jpIssuesOnEn).text).toBe(jpSource);

    const enIssuesOnJp = analyzeDocument(jpSource, createLintConfigForProfile("scp-en"), "en");
    expect(enIssuesOnJp).toHaveLength(1);
    expect(enIssuesOnJp[0]?.ruleId).toBe("cross-site-include");
    expect(enIssuesOnJp[0]?.message).toContain(":scp-wiki:");
    expect(applyAllFixes(jpSource, enIssuesOnJp).text).toBe(enSource);
  });
});
