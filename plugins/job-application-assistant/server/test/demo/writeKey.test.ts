// `npm run demo:key` (U6 Code Generation step 18): writes the answer key the fixture check expects.
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fixturesDir } from "../../demo/paths.js";
import { main } from "../../demo/writeKey.js";

let dir: string | undefined;
afterEach(() => {
  if (dir !== undefined) rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("demo:key", () => {
  it("writes the committed answer key byte for byte", () => {
    dir = mkdtempSync(join(tmpdir(), "jaa-key-"));
    for (const part of ["applicants", "forms.json"])
      cpSync(join(fixturesDir(), part), join(dir, part), { recursive: true });
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(main([], dir)).toBe(0);
    expect(readFileSync(join(dir, "answer-key.json"), "utf8")).toBe(
      readFileSync(join(fixturesDir(), "answer-key.json"), "utf8"),
    );
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Wrote fixtures\/answer-key\.json \(\d+ decisions\)\.$/,
      ),
    );
  });

  it("refuses arguments and reports unreadable fixtures", () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    expect(main(["x"])).toBe(1);
    dir = mkdtempSync(join(tmpdir(), "jaa-key-"));
    expect(main([], dir)).toBe(1);
    expect(error).toHaveBeenCalledWith("Usage: npm run demo:key");
  });
});
