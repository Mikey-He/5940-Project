// Documents on disk (C7, U2): the only server module that reads a student's files (ESLint rule,
// U2 nfr-design-patterns.md 5). One pass under one deadline: stat, open, fstat, the signature on
// the first chunk, the SHA-256 of every byte, and the byte count against stat (sections 2, 2.1, 3
// and 8). Sources: U2 business-rules.md BR-REG-1 to BR-REG-8; NFR U2-SCALE-2, U2-CONC-2,
// U2-AVAIL-1, U2-SEC-1, U2-SEC-2, U2-USE-1. Messages name the document kind, never the path.
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open as fsOpen, stat as fsStat } from "node:fs/promises";
import { basename, extname } from "node:path";
import type { DocumentKind, Result } from "./types.js";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const READ_TIMEOUT_MS = 10_000;
export const CHUNK_BYTES = 64 * 1024;

const KIND_NAME: Record<DocumentKind, string> = {
  resume: "Your résumé",
  cover_letter: "Your cover letter",
};
const KIND_FORMAT: Record<DocumentKind, string> = {
  resume: "a PDF",
  cover_letter: "a PDF or Word (.docx) file",
};
/** Accepted extensions per kind and the first bytes each must start with (Q9 A, BR-REG-3). */
const SIGNATURES: Record<string, Uint8Array> = {
  ".pdf": new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), // %PDF-
  ".docx": new Uint8Array([0x50, 0x4b, 0x03, 0x04]), // PK 0x03 0x04
};
const ACCEPTED: Record<DocumentKind, readonly string[]> = {
  resume: [".pdf"],
  cover_letter: [".pdf", ".docx"],
};

/** The plain messages of U2-USE-1. */
export const documentMessages = {
  type: (k: DocumentKind) =>
    `${KIND_NAME[k]} must be ${KIND_FORMAT[k]} of at most 10 MB.`,
  empty: (k: DocumentKind) =>
    `${KIND_NAME[k]} is empty. It must be ${KIND_FORMAT[k]} of at most 10 MB.`,
  tooLarge: (k: DocumentKind) =>
    `${KIND_NAME[k]} is larger than 10 MB. It must be ${KIND_FORMAT[k]} of at most 10 MB.`,
  missing: (k: DocumentKind) =>
    `${KIND_NAME[k]} could not be found or read. Check that the file is there, then register it again.`,
  slow: (k: DocumentKind) =>
    `${KIND_NAME[k]} could not be read within 10 seconds. If it is in a cloud folder such as OneDrive, iCloud Drive or Dropbox, choose "Always keep on this device" or copy it to a local folder, then register it again.`,
  changedWhileRead: (k: DocumentKind) =>
    `${KIND_NAME[k]} changed while it was being read. Wait until it is saved, then register it again.`,
  changed: (k: DocumentKind) =>
    `${KIND_NAME[k]} changed since you registered it. Register it again to use the current file.`,
};

const WINDOWS_DEVICE_NAMES: ReadonlySet<string> = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, "¹", "²", "³"].flatMap((n) => [
    `com${n}`,
    `lpt${n}`,
  ]),
]);

/**
 * Section 3.2: a Windows device or raw path (`\\.\`, `\\?\`), or a last part whose name before
 * any extension is a reserved device name (`nul.pdf` opens the null device). UNC share paths
 * (`\\server\share\...`) are allowed. Pure, so it is tested on every platform.
 */
export function isWindowsDevicePath(path: string): boolean {
  if (/^[\\/]{2}[.?][\\/]/.test(path)) return true;
  const last = path.split(/[\\/]/).pop() ?? "";
  const name = (last.split(/[.:]/)[0] ?? "").replace(/[ ]+$/, "");
  return WINDOWS_DEVICE_NAMES.has(name.toLowerCase());
}

/** What the reader needs from an opened file; tests inject their own (section 8). */
export type OpenedFile = {
  stat(): Promise<{ isFile(): boolean; size: number }>;
  /** Reads into the buffer from the current position; 0 at the end of the file. */
  read(buffer: Uint8Array): Promise<number>;
  close(): Promise<void>;
};
export type FileOpener = (path: string) => Promise<OpenedFile>;

/** Read-only, and non-blocking where the platform has it, so opening a pipe cannot hang. */
const defaultOpen: FileOpener = async (path) => {
  const handle = await fsOpen(
    path,
    constants.O_RDONLY | (constants.O_NONBLOCK ?? 0),
  );
  return {
    stat: () => handle.stat(),
    read: async (buffer) =>
      (await handle.read(buffer, 0, buffer.length, null)).bytesRead,
    close: () => handle.close(),
  };
};

export type ReadOptions = {
  /** The deadline for the whole read (U2-AVAIL-1: 10 seconds). */
  timeoutMs?: number;
  open?: FileOpener;
  platform?: NodeJS.Platform;
  /** get_document: a size different from the stored one is FILE_CHANGED before any read (2.1). */
  expectedSize?: number;
};

export type DocumentRead = { fileName: string; size: number; sha256: string };

class DeadlinePassed extends Error {}

/** One deadline for every step; `race` rejects with DeadlinePassed once it has passed. */
function startDeadline(ms: number) {
  let passed = false;
  const waiting = new Set<() => void>();
  const timer = setTimeout(() => {
    passed = true;
    for (const reject of waiting) reject();
  }, ms);
  return {
    get passed() {
      return passed;
    },
    race<T>(work: Promise<T>): Promise<T> {
      if (passed) {
        work.catch(() => undefined);
        return Promise.reject(new DeadlinePassed());
      }
      return new Promise<T>((resolve, reject) => {
        const onDeadline = () => reject(new DeadlinePassed());
        waiting.add(onDeadline);
        work.then(
          (value) => {
            waiting.delete(onDeadline);
            resolve(value);
          },
          (err: unknown) => {
            waiting.delete(onDeadline);
            reject(err instanceof Error ? err : new Error("read failed"));
          },
        );
      });
    },
    stop() {
      clearTimeout(timer);
    },
  };
}

function startsWith(chunk: Uint8Array, signature: Uint8Array): boolean {
  if (chunk.length < signature.length) return false;
  return signature.every((byte, i) => chunk[i] === byte);
}

const fail = (
  code:
    "FILE_MISSING" | "FILE_CHANGED" | "FILE_TYPE_REJECTED" | "FILE_TOO_LARGE",
  message: string,
) => ({ ok: false, code, message }) as const;

/**
 * Section 2: reads a document once and returns its file name, size and SHA-256, or a refusal.
 * Nothing is stored here; the caller writes the row after this returns (U2-REL-1).
 */
export async function readDocument(
  path: string,
  kind: DocumentKind,
  options: ReadOptions = {},
): Promise<Result<DocumentRead>> {
  const platform = options.platform ?? process.platform;
  if (platform === "win32" && isWindowsDevicePath(path)) {
    return fail("FILE_TYPE_REJECTED", documentMessages.type(kind));
  }
  const deadline = startDeadline(options.timeoutMs ?? READ_TIMEOUT_MS);
  const openFile = options.open ?? defaultOpen;
  let file: OpenedFile | undefined;
  try {
    let st: { isFile(): boolean; size: number };
    try {
      st = await deadline.race(fsStat(path));
    } catch (err) {
      if (err instanceof DeadlinePassed) throw err;
      return fail("FILE_MISSING", documentMessages.missing(kind));
    }
    if (!st.isFile())
      return fail("FILE_TYPE_REJECTED", documentMessages.type(kind));
    if (
      options.expectedSize !== undefined &&
      st.size !== options.expectedSize
    ) {
      return fail("FILE_CHANGED", documentMessages.changed(kind));
    }
    if (st.size === 0)
      return fail("FILE_TYPE_REJECTED", documentMessages.empty(kind));
    if (st.size > MAX_DOCUMENT_BYTES) {
      return fail("FILE_TOO_LARGE", documentMessages.tooLarge(kind));
    }
    const ext = extname(path).toLowerCase();
    const signature = SIGNATURES[ext];
    if (!ACCEPTED[kind].includes(ext) || signature === undefined) {
      return fail("FILE_TYPE_REJECTED", documentMessages.type(kind));
    }
    const opening = openFile(path);
    try {
      file = await deadline.race(opening);
    } catch (err) {
      // A handle that arrives after the deadline is closed as soon as it does.
      opening.then((late) => late.close()).catch(() => undefined);
      throw err;
    }
    // Section 3.1: the opened file is checked again, so a path swapped after stat is caught.
    const fst = await deadline.race(file.stat());
    if (!fst.isFile())
      return fail("FILE_TYPE_REJECTED", documentMessages.type(kind));

    const hash = createHash("sha256");
    const buffer = new Uint8Array(CHUNK_BYTES);
    let count = 0;
    for (;;) {
      const n = await deadline.race(file.read(buffer));
      if (n === 0) break;
      const chunk = buffer.subarray(0, n);
      if (count === 0 && !startsWith(chunk, signature)) {
        return fail("FILE_TYPE_REJECTED", documentMessages.type(kind));
      }
      count += n;
      if (count > MAX_DOCUMENT_BYTES) {
        return fail("FILE_CHANGED", documentMessages.changedWhileRead(kind));
      }
      hash.update(chunk);
    }
    if (count !== st.size) {
      return fail("FILE_CHANGED", documentMessages.changedWhileRead(kind));
    }
    return {
      ok: true,
      data: {
        fileName: basename(path),
        size: count,
        sha256: hash.digest("hex"),
      },
    };
  } catch (err) {
    // BR-REG-8: a read error or the deadline is FILE_MISSING, never a partial hash.
    return err instanceof DeadlinePassed
      ? fail("FILE_MISSING", documentMessages.slow(kind))
      : fail("FILE_MISSING", documentMessages.missing(kind));
  } finally {
    const passed = deadline.passed;
    deadline.stop();
    if (file !== undefined) {
      // After the deadline a pending read may never finish, so closing is not awaited then.
      const closing = file.close().catch(() => undefined);
      if (!passed) await closing;
    }
  }
}

/**
 * Section 2.1 (BR-REG-6): before every upload the file must still be there, with the stored size
 * (compared first, without reading) and the stored SHA-256 (always read again). Every refusal is
 * FILE_MISSING or FILE_CHANGED.
 */
export async function verifyDocument(
  path: string,
  kind: DocumentKind,
  stored: { size: number; sha256: string },
  options: Omit<ReadOptions, "expectedSize"> = {},
): Promise<Result<DocumentRead>> {
  const read = await readDocument(path, kind, {
    ...options,
    expectedSize: stored.size,
  });
  if (!read.ok) {
    return read.code === "FILE_MISSING"
      ? read
      : fail("FILE_CHANGED", documentMessages.changed(kind));
  }
  if (read.data.sha256 !== stored.sha256) {
    return fail("FILE_CHANGED", documentMessages.changed(kind));
  }
  return read;
}
