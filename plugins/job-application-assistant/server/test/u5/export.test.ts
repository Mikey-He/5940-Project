// U5 step 10: the export's file access (files.ts writeNewFile; U5 nfr-design-patterns.md 3,
// BR-CSV-3, BR-CSV-4, BR-CSV-7, BR-CSV-8; U5-REL-2, U5-SEC-1, U5-SEC-2, U5-COMP-2). Every folder is
// under a temporary folder whose name has spaces, as Windows profile folders often do.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  exportMessages,
  isInsideFolder,
  writeNewFile,
  type FileCreator,
} from "../../src/files.js";
import { closeLog, openLog } from "../../src/log.js";

const BYTES = new TextEncoder().encode("﻿Company\r\nAcme\r\n");
let root: string;
let n = 0;
const folder = () => {
  const d = join(root, `folder ${++n}`);
  mkdirSync(d);
  return d;
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "jobapp u5 export "));
});
afterAll(() => rmSync(root, { recursive: true, force: true }));
afterEach(() => closeLog());

describe("writeNewFile", () => {
  it("writes every byte to a new file", async () => {
    const path = join(folder(), "my tracker.csv");
    const r = await writeNewFile(path, BYTES);
    expect(r).toEqual({ ok: true, data: { bytes: BYTES.length } });
    expect(new Uint8Array(readFileSync(path))).toEqual(BYTES);
  });

  it.skipIf(process.platform === "win32")(
    "creates the file owner-only (0600) on macOS and Linux",
    async () => {
      const path = join(folder(), "tracker.csv");
      expect((await writeNewFile(path, BYTES)).ok).toBe(true);
      expect(statSync(path).mode & 0o777).toBe(0o600);
    },
  );

  it("never replaces an existing file", async () => {
    const path = join(folder(), "tracker.csv");
    writeFileSync(path, "keep me");
    const r = await writeNewFile(path, BYTES);
    expect(r).toEqual({
      ok: false,
      code: "FILE_EXISTS",
      message: exportMessages.exists,
    });
    expect(readFileSync(path, "utf8")).toBe("keep me");
  });

  it("refuses a missing folder", async () => {
    const r = await writeNewFile(join(root, "no such folder", "t.csv"), BYTES);
    expect(r).toMatchObject({ ok: false, code: "FILE_MISSING" });
    expect(r.ok ? "" : r.message).toBe(exportMessages.folderMissing);
  });

  it("refuses a folder inside a git working folder, at any depth", async () => {
    const repo = folder();
    mkdirSync(join(repo, ".git"));
    const deep = join(repo, "a b", "c");
    mkdirSync(deep, { recursive: true });
    for (const d of [repo, deep]) {
      const path = join(d, "t.csv");
      const r = await writeNewFile(path, BYTES, { refuseInsideGit: true });
      expect(r).toEqual({
        ok: false,
        code: "PATH_NOT_ALLOWED",
        message: exportMessages.notAllowed,
      });
      expect(existsSync(path)).toBe(false);
    }
    // A worktree or submodule has a .git file instead of a folder.
    const worktree = folder();
    writeFileSync(join(worktree, ".git"), "gitdir: elsewhere");
    expect(
      await writeNewFile(join(worktree, "t.csv"), BYTES, {
        refuseInsideGit: true,
      }),
    ).toMatchObject({ ok: false, code: "PATH_NOT_ALLOWED" });
  });

  it("refuses the plugin folder and the data folder, and folders inside them", async () => {
    const plugin = folder();
    const data = folder();
    mkdirSync(join(plugin, "server"));
    for (const d of [plugin, join(plugin, "server"), data]) {
      expect(
        await writeNewFile(join(d, "t.csv"), BYTES, {
          forbidden: [plugin, data],
        }),
      ).toMatchObject({ ok: false, code: "PATH_NOT_ALLOWED" });
    }
    // A sibling whose name starts with the forbidden folder's name is not inside it.
    const sibling = `${data} copy`;
    mkdirSync(sibling);
    expect(
      (await writeNewFile(join(sibling, "t.csv"), BYTES, { forbidden: [data] }))
        .ok,
    ).toBe(true);
  });

  it("resolves links before comparing folders", async (ctx) => {
    const data = folder();
    const link = join(root, `link ${++n}`);
    try {
      symlinkSync(data, link, "junction");
    } catch {
      ctx.skip();
    }
    expect(
      await writeNewFile(join(link, "t.csv"), BYTES, { forbidden: [data] }),
    ).toMatchObject({ ok: false, code: "PATH_NOT_ALLOWED" });
  });

  it("refuses a Windows device name", async () => {
    expect(
      await writeNewFile(join(folder(), "nul.csv"), BYTES, {
        platform: "win32",
      }),
    ).toMatchObject({ ok: false, code: "PATH_NOT_ALLOWED" });
  });

  /** Creates the real file (so its removal can be checked), then writes as `write` says. */
  const creator =
    (write: () => Promise<void>, closed: { count: number }): FileCreator =>
    (path) => {
      writeFileSync(path, "partial", { flag: "wx" });
      return Promise.resolve({
        write,
        close: () => {
          closed.count++;
          return Promise.resolve();
        },
      });
    };

  it("removes the partial file when a write stalls past the deadline", async () => {
    const path = join(folder(), "t.csv");
    const closed = { count: 0 };
    const r = await writeNewFile(path, BYTES, {
      timeoutMs: 50,
      create: creator(() => new Promise(() => undefined), closed),
    });
    expect(r).toEqual({
      ok: false,
      code: "FILE_MISSING",
      message: exportMessages.slow,
    });
    expect(existsSync(path)).toBe(false);
    expect(closed.count).toBe(1);
  });

  it("removes the partial file when a write fails after opening", async () => {
    const path = join(folder(), "t.csv");
    const closed = { count: 0 };
    const r = await writeNewFile(path, BYTES, {
      create: creator(() => Promise.reject(new Error("ENOSPC")), closed),
    });
    expect(r).toEqual({
      ok: false,
      code: "FILE_MISSING",
      message: exportMessages.failed,
    });
    expect(existsSync(path)).toBe(false);
  });

  it("reports a failed open and a slow open plainly", async () => {
    const failing: FileCreator = () => Promise.reject(new Error("EACCES"));
    expect(
      await writeNewFile(join(folder(), "t.csv"), BYTES, { create: failing }),
    ).toMatchObject({ code: "FILE_MISSING", message: exportMessages.failed });
    const late = join(folder(), "t.csv");
    const slow: FileCreator = (path) =>
      new Promise((resolve) =>
        setTimeout(() => {
          writeFileSync(path, "late");
          resolve({
            write: () => Promise.resolve(),
            close: () => Promise.resolve(),
          });
        }, 100),
      );
    expect(
      await writeNewFile(late, BYTES, { timeoutMs: 20, create: slow }),
    ).toMatchObject({ code: "FILE_MISSING", message: exportMessages.slow });
    // A file created after the deadline is closed and removed as soon as it arrives.
    await new Promise((r) => setTimeout(r, 200));
    expect(existsSync(late)).toBe(false);
  });

  it("still returns the error when the partial file cannot be removed, and logs only the error class", async () => {
    const lines: string[] = [];
    openLog(join(folder(), "jobapp.log"), {
      writeStderr: (l) => lines.push(l),
    });
    const d = folder();
    const r = await writeNewFile(join(d, "secret name.csv"), BYTES, {
      create: creator(() => Promise.reject(new Error("EIO")), { count: 0 }),
      remove: () => Promise.reject(new TypeError(`cannot remove ${d}`)),
    });
    expect(r).toMatchObject({ ok: false, code: "FILE_MISSING" });
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({
      event: "export_cleanup_failed",
      errorName: "TypeError",
    });
    expect(lines[0]).not.toContain("secret");
    expect(lines[0]).not.toContain("folder");
  });
});

describe("isInsideFolder", () => {
  it("compares whole folder names, ignoring case on Windows and macOS", () => {
    const base = join(root, "Data");
    expect(isInsideFolder(base, base)).toBe(true);
    expect(isInsideFolder(join(base, "x"), base)).toBe(true);
    expect(isInsideFolder(`${base} copy`, base)).toBe(false);
    expect(isInsideFolder(root, base)).toBe(false);
    expect(isInsideFolder(join(root, "data", "x"), base, "win32")).toBe(true);
    expect(isInsideFolder(join(root, "data", "x"), base, "darwin")).toBe(true);
    // Node compares Windows paths without case itself, so case counts only on other hosts.
    if (process.platform !== "win32")
      expect(isInsideFolder(join(root, "data", "x"), base, "linux")).toBe(
        false,
      );
    expect(isInsideFolder(join(root, "..data"), root)).toBe(true);
  });
});
