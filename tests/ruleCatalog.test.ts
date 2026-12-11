import { describe, expect, it } from "vitest";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile, SITE_PROFILES } from "../src/core/profiles";
import { KNOWN_RULE_NAMES } from "../src/core/ruleCatalog";
import { SAMPLE_DOCUMENTS } from "../src/core/samples";

describe("KNOWN_RULE_NAMES", () => {
  it("contains the rule category and the code of every issue the samples produce under every profile", () => {
    const unknown = new Set<string>();
    for (const profile of SITE_PROFILES) {
      const config = { ...createLintConfigForProfile(profile.id), formatStyle: true };
      for (const sample of SAMPLE_DOCUMENTS) {
        for (const issue of analyzeDocument(sample.source, config, "ja")) {
          for (const name of [issue.ruleId, issue.code]) {
            if (!KNOWN_RULE_NAMES.has(name)) {
              unknown.add(`${name} (${sample.id})`);
            }
          }
        }
      }
    }
    expect([...unknown]).toEqual([]);
  });
});
