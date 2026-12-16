// Logger (U1 plan step 9): P10, rotation, standard-error fallback and error records (BR-LOG-1 to
// BR-LOG-6).
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeLog,
  errorMeta,
  log,
  openLog,
  sanitize,
  type LogMeta,
} from "../src/log.js";
import { newId } from "../src/core/schema.js";
import { check } from "./pbt.js";

const ALLOWED = new Set([
  "ts",
  "level",
  "event",
  "runId",
  "pageIndex",
  "tool",
  "outcome",
  "durationMs",
  "counts",
  "migration",
  "errorName",
  "frames",
]);
const FIXED_NOW = () => new Date("2026-12-15T20:09:00.500Z");

let dir: string;
let path: string;
let stderrLines: string[];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp-log-"));
  path = join(dir, "jobapp.log");
  stderrLines = [];
  openLog(path, { writeStderr: (l) => stderrLines.push(l), now: FIXED_NOW });
});

afterEach(() => {
  closeLog();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const nonEmptyLines = (content: string) =>
  content.split("\n").filter((l) => l !== "");

const fileLines = () =>
  readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => JSON.parse(l) as Record<string, unknown>);

describe("log lines (BR-LOG-1 to BR-LOG-3, BR-LOG-7)", () => {
  it("writes one JSON line to the file and the same line to standard error", () => {
    const runId = newId("run");
    log("info", "tool_call", {
      tool: "plan_fill",
      outcome: "ok",
      durationMs: 12.6,
      runId,
      pageIndex: 0,
    });
    expect(fileLines()).toEqual([
      {
        ts: "2026-12-15T20:09:00Z",
        level: "info",
        event: "tool_call",
        tool: "plan_fill",
        outcome: "ok",
        durationMs: 13,
        runId,
        pageIndex: 0,
      },
    ]);
    expect(stderrLines).toEqual([readFileSync(path, "utf8")]);
  });

  it("never writes to standard output", () => {
    const stdout = vi.spyOn(process.stdout, "write");
    log("warn", "permissions_tightened", { counts: { files: 2 } });
    log("error", "tool_call", {
      outcome: "INTERNAL_ERROR",
      ...errorMeta(new Error("x")),
    });
    expect(stdout).not.toHaveBeenCalled();
  });

  it("drops values that break their rule (BR-LOG-2)", () => {
    const out = sanitize(
      "debug",
      "Tool Call",
      {
        runId: newId("job"),
        pageIndex: 1000,
        tool: "plan-fill",
        outcome: "MAYBE",
        durationMs: -1,
        counts: { ok: 1, bad: 1.5 },
        migration: 1.5,
        errorName: "Bad Name",
        frames: ["a@b.js", "c@d.js", "e@f.js", "g@h.js", "i@j.js", "k@l.js"],
      },
      "2026-12-15T20:09:00Z",
    );
    expect(out).toEqual({ ts: "2026-12-15T20:09:00Z" });
  });

  it("keeps up to 20 counts and drops a counts object with 21", () => {
    const counts = (n: number) =>
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [
          `k_${String.fromCharCode(97 + i)}`,
          i,
        ]),
      );
    expect(sanitize("info", "x", { counts: counts(20) }, "t").counts).toEqual(
      counts(20),
    );
    expect(
      sanitize("info", "x", { counts: counts(21) }, "t").counts,
    ).toBeUndefined();
  });

  it("P10: a line holds only allowlisted keys and never a planted value", () => {
    const marker = fc
      .stringMatching(/^[a-z0-9]{6,12}$/)
      .map((s) => `pii#${s}!`);
    const emailLike = fc.constantFrom(
      "jane.doe@example.com",
      "Jane Doe",
      "+1 607 555 0100",
      "C:\\Users\\jane\\resume.pdf",
    );
    check(
      fc.property(
        marker,
        emailLike,
        fc.dictionary(fc.string({ maxLength: 12 }), fc.jsonValue(), {
          maxKeys: 6,
        }),
        (m, pii, noise) => {
          const planted = (v: string) =>
            fc.sample(fc.constantFrom(v, [v], { x: v }, { [v]: 1 }, 5), {
              numRuns: 1,
              seed: m.length,
            })[0];
          const meta: Record<string, unknown> = {
            ...noise,
            [m]: m,
            note: pii,
            message: m,
            runId: m,
            pageIndex: m,
            tool: pii,
            outcome: m,
            durationMs: m,
            counts: { [m]: 1, ok: planted(m) },
            migration: m,
            errorName: pii,
            frames: [pii, `${m}@index.js`, "fn@jane.doe@example.com"],
          };
          stderrLines = [];
          log("info", m, meta as LogMeta);
          log("error", "tool_call", { tool: pii } as LogMeta);
          for (const line of stderrLines) {
            expect(line.endsWith("\n")).toBe(true);
            expect(line.slice(0, -1)).not.toContain("\n");
            expect(line).not.toContain(m);
            expect(line).not.toContain(pii);
            for (const key of Object.keys(JSON.parse(line) as object))
              expect(ALLOWED.has(key)).toBe(true);
          }
        },
      ),
    );
  });
});

describe("rotation (BR-LOG-4)", () => {
  it("renames a full log to jobapp.log.1, replacing an older one, and starts a new file", () => {
    openLog(path, {
      writeStderr: () => undefined,
      now: FIXED_NOW,
      maxBytes: 300,
    });
    writeFileSync(`${path}.1`, "old\n");
    for (let i = 0; i < 6; i += 1)
      log("info", "tool_call", {
        tool: "get_profile",
        outcome: "ok",
        durationMs: i,
      });
    const rotated = readFileSync(`${path}.1`, "utf8");
    expect(rotated).not.toContain("old");
    // The size is checked before each write, so a file ends at most one line over the limit.
    const longest = Math.max(
      ...nonEmptyLines(rotated).map((l) => l.length + 1),
    );
    expect(statSync(path).size).toBeLessThan(300 + longest);
    expect(
      rotated.split("\n").filter((l) => l !== "").length + fileLines().length,
    ).toBeLessThanOrEqual(6);
    expect(fileLines().length).toBeGreaterThan(0);
  });

  it("checks the size before every write", () => {
    openLog(path, {
      writeStderr: () => undefined,
      now: FIXED_NOW,
      maxBytes: 1,
    });
    log("info", "a_event");
    log("info", "b_event");
    expect(fileLines().map((l) => l.event)).toEqual(["b_event"]);
    expect(readFileSync(`${path}.1`, "utf8")).toContain("a_event");
  });

  it.runIf(process.platform !== "win32")(
    "creates the file owner-only (0600)",
    () => {
      log("info", "server_started", { migration: 1 });
      expect(statSync(path).mode & 0o777).toBe(0o600);
    },
  );
});

describe("existing log files are made owner-only (BR-LOG-3, BR-DB-2)", () => {
  const reopen = (platform?: NodeJS.Platform) => {
    closeLog();
    stderrLines = [];
    openLog(path, {
      writeStderr: (l) => stderrLines.push(l),
      now: FIXED_NOW,
      ...(platform === undefined ? {} : { platform }),
    });
  };
  const tightenedLines = () =>
    stderrLines
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .filter((l) => l.event === "permissions_tightened");

  it.runIf(process.platform !== "win32")(
    "leaves a folder at the log path unchanged and logs no tightening",
    () => {
      const folder = join(dir, "folder.log");
      mkdirSync(folder);
      chmodSync(folder, 0o755);
      const lines: string[] = [];
      openLog(folder, { writeStderr: (l) => lines.push(l) });
      expect(statSync(folder).mode & 0o777).toBe(0o755);
      expect(lines.join("")).not.toContain("permissions_tightened");
    },
  );

  it.runIf(process.platform !== "win32")(
    "sets an existing jobapp.log and jobapp.log.1 with wider permissions to 0600",
    () => {
      writeFileSync(path, "old line\n", { mode: 0o644 });
      writeFileSync(`${path}.1`, "older line\n", { mode: 0o666 });
      chmodSync(path, 0o644);
      chmodSync(`${path}.1`, 0o666);
      reopen();
      expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(statSync(`${path}.1`).mode & 0o777).toBe(0o600);
      expect(tightenedLines()).toEqual([
        {
          ts: "2026-12-15T20:09:00Z",
          level: "warn",
          event: "permissions_tightened",
          counts: { files: 2 },
        },
      ]);
      // The line names no path, and the file's content is kept.
      expect(stderrLines.join("")).not.toContain(dir);
      expect(readFileSync(path, "utf8")).toContain("old line");
    },
  );

  it.runIf(process.platform !== "win32")(
    "leaves owner-only files alone and logs nothing",
    () => {
      writeFileSync(path, "", { mode: 0o600 });
      chmodSync(path, 0o600);
      reopen();
      expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(tightenedLines()).toEqual([]);
    },
  );

  it("counts each existing log file it tightens (platform given)", () => {
    // Runs on every system: Windows reports group and other bits for a writable file.
    writeFileSync(path, "");
    if (process.platform !== "win32") chmodSync(path, 0o644);
    reopen("linux");
    expect(tightenedLines()).toHaveLength(1);
    expect(tightenedLines()[0]?.counts).toEqual({ files: 1 });
  });

  it("changes nothing on Windows", () => {
    writeFileSync(path, "");
    if (process.platform !== "win32") chmodSync(path, 0o644);
    reopen("win32");
    expect(tightenedLines()).toEqual([]);
    if (process.platform !== "win32") {
      expect(statSync(path).mode & 0o777).toBe(0o644);
    }
  });

  it("does nothing when no log file exists yet", () => {
    rmSync(path, { force: true });
    reopen("linux");
    expect(tightenedLines()).toEqual([]);
    expect(existsSync(path)).toBe(false);
  });
});

describe("failures never fail the caller (BR-LOG-6)", () => {
  it("writes to standard error when the file cannot be written", () => {
    const blocked = join(dir, "blocked");
    mkdirSync(blocked);
    openLog(blocked, {
      writeStderr: (l) => stderrLines.push(l),
      now: FIXED_NOW,
    });
    expect(() => log("warn", "startup_cleanup_skipped")).not.toThrow();
    expect(stderrLines).toHaveLength(1);
    expect(stderrLines[0]).toContain("startup_cleanup_skipped");
  });

  it("does not throw when standard error also fails", () => {
    openLog(join(dir, "missing", "jobapp.log"), {
      writeStderr: () => {
        throw new Error("EPIPE");
      },
    });
    expect(() => log("error", "server_stopped")).not.toThrow();
    expect(existsSync(join(dir, "missing"))).toBe(false);
  });

  it("writes to standard error only before openLog", () => {
    closeLog();
    const writes: string[] = [];
    const spy = vi
      .spyOn(process.stderr, "write")
      .mockImplementation((chunk: string | Uint8Array) => {
        writes.push(String(chunk));
        return true;
      });
    log("info", "early_event");
    spy.mockRestore();
    expect(existsSync(path)).toBe(false);
    expect(writes.join("")).toContain("early_event");
  });
});

describe("error records (BR-LOG-5)", () => {
  function thrower(message: string): Error {
    return new Error(message);
  }

  it("records the class name and frames, never the message", () => {
    const err = thrower("jane.doe@example.com has SSN 123-45-6789");
    const meta = errorMeta(err);
    expect(meta.errorName).toBe("Error");
    expect(meta.frames.length).toBeGreaterThan(0);
    expect(meta.frames.length).toBeLessThanOrEqual(5);
    expect(meta.frames[0]).toBe("thrower@log.test.ts");
    expect(JSON.stringify(meta)).not.toMatch(/jane|123-45|SSN/);
    for (const frame of meta.frames) expect(frame).toMatch(/^[^@]+@[^@\\/]+$/);
  });

  it("never reads a frame out of a message", () => {
    const err = new TypeError(
      "bad\n    at secretFunction (C:\\Users\\jane\\secret.js:1:1)",
    );
    const meta = errorMeta(err);
    expect(meta.errorName).toBe("TypeError");
    expect(JSON.stringify(meta)).not.toContain("secret");
  });

  it("records no frames when the stack does not start with the header", () => {
    const err = new Error("x");
    err.stack = "something else\n    at leak (C:\\leak.js:1:1)";
    expect(errorMeta(err)).toEqual({ errorName: "Error", frames: [] });
  });

  it("records a thrown non-Error as NonError", () => {
    expect(errorMeta("jane@example.com")).toEqual({
      errorName: "NonError",
      frames: [],
    });
    expect(errorMeta({ message: "x" })).toEqual({
      errorName: "NonError",
      frames: [],
    });
  });

  it("writes Error for a class name that breaks the rule", () => {
    const err = new Error("x");
    err.name = "jane doe";
    expect(errorMeta(err).errorName).toBe("Error");
  });

  it("names Node's own frames node and other files unknown", () => {
    const err = new Error("x");
    err.stack = [
      "Error: x",
      "    at Module._compile (node:internal/modules/cjs/loader:1554:14)",
      "    at handler (file:///C:/Users/jane/plugin/server/dist/index.js:10:5)",
      "    at C:\\Users\\jane\\notes.txt:1:1",
      "    at new Thing (/home/jane/app/src/thing.ts:3:9)",
      "    at async Promise.all (index 0)",
      "    at sixth (/x/y.js:1:1)",
    ].join("\n");
    expect(errorMeta(err).frames).toEqual([
      "Module._compile@node",
      "handler@index.js",
      "<anonymous>@unknown",
      "new Thing@thing.ts",
      "async Promise.all@unknown",
    ]);
  });
});
