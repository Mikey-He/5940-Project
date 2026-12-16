// U2-TEST-4 (nfr-design-patterns.md 4.4; Code Generation plan Q2 A): the sensitive phrase list
// checked against wordings a teammate labeled by hand. Until the labels are in (checkpoint 3
// stop) only labeled entries are checked; checkpoint 4 makes at least 40 labeled entries required.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classify, SENSITIVE_CATEGORIES } from "../../src/core/sensitive.js";

type Entry = {
  wording: string;
  expected: string;
  source: string;
  collectedBy: string;
  labeledBy: string;
};
const { entries } = JSON.parse(
  readFileSync(
    new URL("../fixtures/sensitive-wordings.json", import.meta.url),
    "utf8",
  ),
) as { entries: Entry[] };
// U2 change request 1: one immigration label for the whole family, then the demographic categories.
const LABELS: ReadonlySet<string> = new Set([
  "immigration",
  ...SENSITIVE_CATEGORIES,
  "ambiguous",
  "not_sensitive",
]);
const labeled = entries.filter((e) => e.expected !== "");

describe("the labeled wording list (U2-TEST-4)", () => {
  it("holds at least 40 distinct wordings, each with its source and collector", () => {
    expect(entries.length).toBeGreaterThanOrEqual(40);
    expect(new Set(entries.map((e) => e.wording)).size).toBe(entries.length);
    for (const e of entries) {
      expect(e.wording.trim(), e.wording).toBe(e.wording);
      expect(e.wording).not.toBe("");
      expect(e.source).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/); // a host only
      expect(e.collectedBy).not.toBe("");
    }
  });

  it("gives every label a known value and a teammate as labeler, never Claude", () => {
    for (const e of entries) {
      if (e.expected === "") {
        expect(e.labeledBy, e.wording).toBe("");
        continue;
      }
      expect(LABELS.has(e.expected), `${e.wording}: ${e.expected}`).toBe(true);
      expect(e.labeledBy.trim(), e.wording).not.toBe("");
      expect(e.labeledBy, e.wording).not.toMatch(/claude/i);
    }
  });

  // Checkpoint 4 (plan Question 2 A): the labels are in, so the list must stay labeled.
  it("has at least 40 labeled entries and no unlabeled one (U2-TEST-4)", () => {
    expect(labeled.length).toBeGreaterThanOrEqual(40);
    expect(labeled).toHaveLength(entries.length);
  });

  it.each(labeled.map((e) => [e.wording, e.expected] as const))(
    "classifies %j as %s",
    (wording, expected) => {
      expect(classify(wording) ?? "not_sensitive").toBe(expected);
    },
  );
});
