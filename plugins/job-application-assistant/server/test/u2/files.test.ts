import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  CHUNK_BYTES,
  MAX_DOCUMENT_BYTES,
  documentMessages,
  isWindowsDevicePath,
  readDocument,
  verifyDocument,
  type OpenedFile,
} from "../../src/files.js";

let dir: string;
const pdfBytes = (size: number) => {
  const b = Buffer.alloc(size, 0x41);
  Buffer.from("%PDF-1.7\n").copy(b);
  return b;
};
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
function file(name: string, content: Uint8Array | string): string {
  const p = join(dir, name);
  writeFileSync(p, content);
  return p;
}

beforeAll(() => {
  // A folder name with spaces, like a OneDrive folder.
  dir = mkdtempSync(join(tmpdir(), "jobapp files "));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** An opener over fixed behavior, recording whether it was closed (nfr-design-patterns.md 8). */
function fakeOpener(behavior: {
  isFile?: boolean;
  read: (call: number, buffer: Uint8Array) => Promise<number>;
}) {
  const state = { closed: false, reads: 0 };
  const open = async (): Promise<OpenedFile> => ({
    stat: async () => ({ isFile: () => behavior.isFile ?? true, size: 0 }),
    read: (buffer) => behavior.read(state.reads++, buffer),
    close: async () => {
      state.closed = true;
    },
  });
  return { open, state };
}

describe("readDocument: accepted files (BR-REG-3 to BR-REG-5)", () => {
  it("returns the file name, size and SHA-256 of a PDF résumé in a folder with spaces", async () => {
    const bytes = pdfBytes(3 * CHUNK_BYTES + 17);
    const p = file("Maya Resume.pdf", bytes);
    expect(await readDocument(p, "resume")).toEqual({
      ok: true,
      data: {
        fileName: "Maya Resume.pdf",
        size: bytes.length,
        sha256: sha(bytes),
      },
    });
  });

  it("accepts a cover letter as PDF (any case) or DOCX", async () => {
    const pdf = file("letter.PDF", pdfBytes(100));
    expect((await readDocument(pdf, "cover_letter")).ok).toBe(true);
    const docx = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.alloc(50, 1),
    ]);
    const d = file("letter.docx", docx);
    const r = await readDocument(d, "cover_letter");
    expect(r.ok && r.data.sha256).toBe(sha(docx));
  });

  it("accepts a file of exactly 10 MB", async () => {
    const p = file("big.pdf", pdfBytes(MAX_DOCUMENT_BYTES));
    const r = await readDocument(p, "resume");
    expect(r.ok && r.data.size).toBe(MAX_DOCUMENT_BYTES);
  });

  it.skipIf(process.platform === "win32")(
    "follows a symbolic link to the regular file it names",
    async () => {
      const target = file("target.pdf", pdfBytes(40));
      const link = join(dir, "link.pdf");
      symlinkSync(target, link);
      const r = await readDocument(link, "resume");
      expect(r.ok && r.data.fileName).toBe("link.pdf");
    },
  );
});

describe("readDocument: refusals (BR-REG-2 to BR-REG-4, U2-USE-1)", () => {
  it("refuses the wrong type by extension or by first bytes", async () => {
    const docx = file(
      "resume.docx",
      Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2]),
    );
    const renamed = file("renamed.pdf", "just text, not a PDF");
    const txt = file("resume.txt", pdfBytes(20));
    const noExt = file("resume", pdfBytes(20));
    const fakeDocx = file("fake.docx", pdfBytes(20));
    for (const [p, kind] of [
      [docx, "resume"],
      [renamed, "resume"],
      [txt, "resume"],
      [noExt, "resume"],
      [fakeDocx, "cover_letter"],
    ] as const) {
      expect(await readDocument(p, kind)).toEqual({
        ok: false,
        code: "FILE_TYPE_REJECTED",
        message: documentMessages.type(kind),
      });
    }
    expect(documentMessages.type("resume")).toBe(
      "Your résumé must be a PDF of at most 10 MB.",
    );
  });

  it("refuses an empty file and a file over 10 MB without reading it", async () => {
    const empty = file("empty.pdf", "");
    expect(await readDocument(empty, "resume")).toMatchObject({
      code: "FILE_TYPE_REJECTED",
      message: documentMessages.empty("resume"),
    });
    const big = file("huge.pdf", pdfBytes(10));
    truncateSync(big, MAX_DOCUMENT_BYTES + 1);
    const opener = fakeOpener({ read: async () => 0 });
    expect(
      await readDocument(big, "resume", { open: opener.open }),
    ).toMatchObject({
      code: "FILE_TOO_LARGE",
      message: documentMessages.tooLarge("resume"),
    });
    expect(opener.state.reads).toBe(0);
  });

  it("refuses a folder and reports a missing file", async () => {
    const folder = join(dir, "folder.pdf");
    mkdirSync(folder);
    expect(await readDocument(folder, "resume")).toMatchObject({
      code: "FILE_TYPE_REJECTED",
    });
    expect(await readDocument(join(dir, "nope.pdf"), "cover_letter")).toEqual({
      ok: false,
      code: "FILE_MISSING",
      message: documentMessages.missing("cover_letter"),
    });
  });

  it("never puts the path in a message (BR-PRIV-2)", async () => {
    const r = await readDocument(
      join(dir, "Planted-Secret-Name.pdf"),
      "resume",
    );
    expect(JSON.stringify(r)).not.toContain("Planted-Secret-Name");
  });

  it("refuses Windows device paths before touching the disk", async () => {
    const opener = fakeOpener({ read: async () => 0 });
    for (const p of [
      "C:\\Users\\maya\\nul.pdf",
      "\\\\.\\COM1",
      "\\\\?\\C:\\resume.pdf",
    ]) {
      expect(
        await readDocument(p, "resume", {
          platform: "win32",
          open: opener.open,
        }),
      ).toMatchObject({ code: "FILE_TYPE_REJECTED" });
    }
    expect(opener.state.reads).toBe(0);
  });
});

describe("readDocument: the deadline and read errors (U2-AVAIL-1, BR-REG-8, section 8)", () => {
  it("stops a read that never finishes with FILE_MISSING and the keep-on-device message", async () => {
    const p = file("cloud.pdf", pdfBytes(100));
    const opener = fakeOpener({
      read: () => new Promise<number>(() => undefined),
    });
    const started = performance.now();
    const r = await readDocument(p, "resume", {
      timeoutMs: 50,
      open: opener.open,
    });
    expect(r).toEqual({
      ok: false,
      code: "FILE_MISSING",
      message: documentMessages.slow("resume"),
    });
    expect(documentMessages.slow("resume")).toContain(
      "Always keep on this device",
    );
    expect(performance.now() - started).toBeLessThan(2_000);
    await vi.waitFor(() => expect(opener.state.closed).toBe(true));
  });

  it("stops an open that never finishes, and closes the handle if it arrives late", async () => {
    const p = file("late.pdf", pdfBytes(100));
    let closed = false;
    const late = (): Promise<OpenedFile> =>
      new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              stat: async () => ({ isFile: () => true, size: 100 }),
              read: async () => 0,
              close: async () => {
                closed = true;
              },
            }),
          120,
        ),
      );
    const r = await readDocument(p, "resume", { timeoutMs: 30, open: late });
    expect(r).toMatchObject({
      code: "FILE_MISSING",
      message: documentMessages.slow("resume"),
    });
    await vi.waitFor(() => expect(closed).toBe(true));
  });

  it("returns FILE_MISSING, not a partial hash, when the read fails after the first chunk", async () => {
    const p = file("flaky.pdf", pdfBytes(200));
    const opener = fakeOpener({
      read: async (call, buffer) => {
        if (call > 0) throw new Error("EIO");
        buffer.set(pdfBytes(64));
        return 64;
      },
    });
    expect(await readDocument(p, "resume", { open: opener.open })).toEqual({
      ok: false,
      code: "FILE_MISSING",
      message: documentMessages.missing("resume"),
    });
    expect(opener.state.closed).toBe(true);
  });

  it("refuses a path swapped for something else between stat and open (fstat check)", async () => {
    const p = file("swapped.pdf", pdfBytes(100));
    const opener = fakeOpener({ isFile: false, read: async () => 0 });
    expect(
      await readDocument(p, "resume", { open: opener.open }),
    ).toMatchObject({
      code: "FILE_TYPE_REJECTED",
    });
    expect(opener.state.reads).toBe(0);
    expect(opener.state.closed).toBe(true);
  });

  it("reports a file that grew or shrank while it was read", async () => {
    const p = file("moving.pdf", pdfBytes(100));
    const grows = fakeOpener({
      read: async (_call, buffer) => {
        buffer.set(pdfBytes(CHUNK_BYTES));
        return CHUNK_BYTES;
      },
    });
    expect(await readDocument(p, "resume", { open: grows.open })).toMatchObject(
      {
        code: "FILE_CHANGED",
        message: documentMessages.changedWhileRead("resume"),
      },
    );
    expect(grows.state.reads).toBe(MAX_DOCUMENT_BYTES / CHUNK_BYTES + 1);
    const shrinks = fakeOpener({
      read: async (call, buffer) => {
        if (call > 0) return 0;
        buffer.set(pdfBytes(50));
        return 50;
      },
    });
    expect(
      await readDocument(p, "resume", { open: shrinks.open }),
    ).toMatchObject({
      code: "FILE_CHANGED",
    });
    const vanished = fakeOpener({ read: async () => 0 });
    expect(
      await readDocument(p, "resume", { open: vanished.open }),
    ).toMatchObject({
      code: "FILE_CHANGED",
    });
  });

  it("treats a first chunk shorter than the signature as a mismatch", async () => {
    const p = file("short-first.pdf", pdfBytes(100));
    const opener = fakeOpener({
      read: async (_call, buffer) => {
        buffer.set(Buffer.from("%PD"));
        return 3;
      },
    });
    expect(
      await readDocument(p, "resume", { open: opener.open }),
    ).toMatchObject({
      code: "FILE_TYPE_REJECTED",
    });
  });

  it.skipIf(process.platform === "win32")(
    "refuses a real named pipe with no writer before any read (U2-SEC-2, macOS and Ubuntu)",
    async () => {
      const fifo = join(dir, "pipe.pdf");
      execFileSync("mkfifo", [fifo]);
      const started = performance.now();
      expect(
        await readDocument(fifo, "resume", { timeoutMs: 5_000 }),
      ).toMatchObject({
        code: "FILE_TYPE_REJECTED",
      });
      expect(performance.now() - started).toBeLessThan(1_000);
    },
  );
});

describe("verifyDocument (BR-REG-6, nfr-design-patterns.md 2.1)", () => {
  it("returns the document when the size and hash are unchanged", async () => {
    const bytes = pdfBytes(500);
    const p = file("stable.pdf", bytes);
    const r = await verifyDocument(p, "resume", {
      size: 500,
      sha256: sha(bytes),
    });
    expect(r).toEqual({
      ok: true,
      data: { fileName: "stable.pdf", size: 500, sha256: sha(bytes) },
    });
  });

  it("reports a changed size without reading, and a same-size edit by its hash", async () => {
    const bytes = pdfBytes(500);
    const p = file("edited.pdf", bytes);
    const opener = fakeOpener({ read: async () => 0 });
    expect(
      await verifyDocument(
        p,
        "resume",
        { size: 499, sha256: sha(bytes) },
        { open: opener.open },
      ),
    ).toEqual({
      ok: false,
      code: "FILE_CHANGED",
      message: documentMessages.changed("resume"),
    });
    expect(opener.state.reads).toBe(0);
    const edited = Buffer.from(bytes);
    edited[400] = 0x42;
    writeFileSync(p, edited);
    expect(
      await verifyDocument(p, "resume", { size: 500, sha256: sha(bytes) }),
    ).toMatchObject({
      code: "FILE_CHANGED",
    });
    expect(documentMessages.changed("resume")).toBe(
      "Your résumé changed since you registered it. Register it again to use the current file.",
    );
  });

  it("reports a missing file as FILE_MISSING and a file that is no longer a PDF as changed", async () => {
    expect(
      await verifyDocument(join(dir, "moved.pdf"), "cover_letter", {
        size: 1,
        sha256: "0".repeat(64),
      }),
    ).toMatchObject({ code: "FILE_MISSING" });
    const p = file("now-text.pdf", "x".repeat(10));
    expect(
      await verifyDocument(p, "resume", { size: 10, sha256: "0".repeat(64) }),
    ).toMatchObject({
      code: "FILE_CHANGED",
    });
  });
});

describe("isWindowsDevicePath (nfr-design-patterns.md 3.2)", () => {
  it.each([
    "C:\\Users\\maya\\nul.pdf",
    "C:\\Users\\maya\\NUL",
    "C:\\x\\con.tar.gz",
    "C:\\x\\Aux .pdf",
    "C:\\x\\com1.pdf",
    "C:\\x\\LPT9",
    "C:\\x\\com¹.pdf",
    "C:\\x\\prn:stream",
    "\\\\.\\PhysicalDrive0",
    "\\\\?\\C:\\Users\\maya\\resume.pdf",
    "//./COM3",
  ])("refuses %s", (p) => {
    expect(isWindowsDevicePath(p)).toBe(true);
  });

  it.each([
    "C:\\Users\\maya\\OneDrive - Cornell University\\resume.pdf",
    "\\\\server\\share\\resume.pdf",
    "C:\\x\\console.pdf",
    "C:\\x\\com10.pdf",
    "C:\\x\\nullable.pdf",
    "C:\\nul\\resume.pdf",
    "/home/maya/nul-resume.pdf",
  ])("allows %s", (p) => {
    expect(isWindowsDevicePath(p)).toBe(false);
  });
});
