import { describe, expect, it } from "vitest";
import {
  createEditHistory,
  recordSnapshot,
  redoHistory,
  undoHistory,
} from "../src/core/editHistory";

describe("editHistory", () => {
  it("supports undo and redo across programmatic changes such as fix/format/clear", () => {
    let history = createEditHistory({ value: "", selectionStart: 0, selectionEnd: 0 });
    history = recordSnapshot(
      history,
      { value: "[[include :scp-wiki:credit:start]]", selectionStart: 34, selectionEnd: 34 },
      { coalesce: false, now: 1000 },
    );
    history = recordSnapshot(
      history,
      { value: "[[include :scp-jp:credit:start]]", selectionStart: 32, selectionEnd: 32 },
      { coalesce: false, now: 1100 },
    );
    history = recordSnapshot(
      history,
      { value: "", selectionStart: 0, selectionEnd: 0 },
      { coalesce: false, now: 1200 },
    );

    const u1 = undoHistory(history);
    expect(u1.snapshot?.value).toBe("[[include :scp-jp:credit:start]]");

    const u2 = undoHistory(u1.state);
    expect(u2.snapshot?.value).toBe("[[include :scp-wiki:credit:start]]");

    const r1 = redoHistory(u2.state);
    expect(r1.snapshot?.value).toBe("[[include :scp-jp:credit:start]]");

    const u3 = undoHistory(u2.state);
    expect(u3.snapshot?.value).toBe("");
    expect(undoHistory(u3.state).snapshot).toBeNull();
  });

  it("coalesces rapid same-line typing while preserving the initial state and newline boundaries", () => {
    let history = createEditHistory({ value: "", selectionStart: 0, selectionEnd: 0 });
    history = recordSnapshot(
      history,
      { value: "a", selectionStart: 1, selectionEnd: 1 },
      { coalesce: true, now: 1000 },
    );
    history = recordSnapshot(
      history,
      { value: "ab", selectionStart: 2, selectionEnd: 2 },
      { coalesce: true, now: 1200 },
    );
    history = recordSnapshot(
      history,
      { value: "abc", selectionStart: 3, selectionEnd: 3 },
      { coalesce: true, now: 1400 },
    );
    expect(history.entries).toHaveLength(2);
    expect(history.entries[1]?.value).toBe("abc");

    history = recordSnapshot(
      history,
      { value: "abc\n", selectionStart: 4, selectionEnd: 4 },
      { coalesce: true, now: 1500 },
    );
    expect(history.entries).toHaveLength(3);

    const u1 = undoHistory(history);
    expect(u1.snapshot?.value).toBe("abc");
    const u2 = undoHistory(u1.state);
    expect(u2.snapshot?.value).toBe("");
  });

  it("discards redo branch on new edit after undo and respects maxEntries cap", () => {
    let history = createEditHistory({ value: "v0", selectionStart: 0, selectionEnd: 0 });
    for (let i = 1; i <= 5; i += 1) {
      history = recordSnapshot(
        history,
        { value: `v${i}`, selectionStart: 2, selectionEnd: 2 },
        { coalesce: false, now: i * 1000, maxEntries: 4 },
      );
    }
    expect(history.entries.map((e) => e.value)).toEqual(["v2", "v3", "v4", "v5"]);

    const u1 = undoHistory(history);
    expect(u1.snapshot?.value).toBe("v4");

    const branched = recordSnapshot(
      u1.state,
      { value: "v4-alt", selectionStart: 6, selectionEnd: 6 },
      { coalesce: false, now: 9000, maxEntries: 4 },
    );
    expect(branched.entries.map((e) => e.value)).toEqual(["v2", "v3", "v4", "v4-alt"]);
    expect(redoHistory(branched).snapshot).toBeNull();
  });
});
