// BR-CHK-3: the committed answer key equals a fresh derivation from applicant.json and the
// catalog, which also checks BR-KEY-1 to BR-KEY-6 (test/demo/key.test.ts) on the committed file.
import { describe, expect, it } from "vitest";
import {
  readAnswerKey,
  readApplicants,
  readCatalog,
} from "../../demo/fixtures.js";
import { deriveKey } from "../../demo/key.js";

describe("BR-CHK-3: the answer key", () => {
  it("equals a fresh derivation", () => {
    const fresh = deriveKey(readApplicants(), readCatalog());
    const committed = readAnswerKey();
    expect(committed.decisions.length).toBe(fresh.decisions.length);
    for (let i = 0; i < fresh.decisions.length; i++) {
      const c = committed.decisions[i];
      const f = fresh.decisions[i];
      // Name the decision on failure, not its value (U6-SEC-5).
      expect(c, `${f?.applicantId} ${f?.formId} ${f?.fieldId}`).toStrictEqual(
        f,
      );
    }
  });

  it("has at least 60 decisions (BR-KEY-2)", () => {
    expect(readAnswerKey().decisions.length).toBeGreaterThanOrEqual(60);
  });
});
