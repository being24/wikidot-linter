import { describe, expect, it } from "vitest";
import { formatWikidot } from "../src/core/formatterCore";
import { analyzeDocument } from "../src/core/linterCore";
import { createLintConfigForProfile } from "../src/core/profiles";
import { SAMPLE_DOCUMENTS } from "../src/core/samples";
import { countBodyCharacters } from "../src/core/wordCounterCore";

describe("wikidot-linter core suite", () => {
  it("validates built-in clean-jp sample has zero issues and lossless formatting", () => {
    const clean = SAMPLE_DOCUMENTS.find((s) => s.id === "clean-jp");
    expect(clean).toBeDefined();
    expect(
      analyzeDocument(clean!.source, createLintConfigForProfile("scp-jp"), "ja"),
    ).toEqual([]);

    const formatted = formatWikidot(clean!.source);
    expect(formatWikidot(formatted)).toBe(formatted);
    expect(countBodyCharacters(formatted).total).toBe(
      countBodyCharacters(clean!.source).total,
    );
  });

  it("excludes credit blocks and ruby annotations from body character count", () => {
    const source = [
      "[[include :scp-jp:credit:start-preview]]",
      "**タイトル:** テスト",
      "**著者:** [[*user tester]]",
      "**作成年:** 2026",
      "[[include :scp-jp:credit:end-preview]]",
      '[[span class="ruby"]]収容[[span class="rt"]]しゅうよう[[/span]][[/span]]完了',
    ].join("\n");

    expect(countBodyCharacters(source)).toEqual({ total: 4 });
  });

  it("validates translation-check sample catches :scp-wiki: without false-positive on 著作権者", () => {
    const trans = SAMPLE_DOCUMENTS.find((s) => s.id === "translation-check");
    expect(trans).toBeDefined();
    const issues = analyzeDocument(
      trans!.source,
      createLintConfigForProfile("scp-jp"),
      "ja",
    );
    expect(issues.filter((i) => i.ruleId === "cross-site-include")).toHaveLength(4);
    expect(issues.some((i) => i.ruleId === "credit-missing-field")).toBe(false);
  });
});
