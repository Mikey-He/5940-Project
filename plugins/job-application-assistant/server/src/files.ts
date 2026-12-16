// Documents on disk (C7, U2): the only server module that reads a student's files (ESLint rule,
// U2 nfr-design-patterns.md 5). One pass under one deadline: stat, open, fstat, the signature on
// the first chunk, the SHA-256 of every byte, and the byte count against stat (sections 2, 2.1, 3
// and 8). Sources: U2 business-rules.md BR-REG-1 to BR-REG-8; NFR U2-SCALE-2, U2-CONC-2,
// U2-AVAIL-1, U2-SEC-1, U2-SEC-2, U2-USE-1. Messages name the document kind, never the path.
// U5 adds the one file the plugin writes for the student: the tracker export (`writeNewFile`, U5
// nfr-design-patterns.md 3; BR-CSV-3, BR-CSV-4, BR-CSV-7, BR-CSV-8).
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import {
  open as fsOpen,
  lstat as fsLstat,
  realpath as fsRealpath,
  stat as fsStat,
  unlink as fsUnlink,
} from "node:fs/promises";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from "node:path";
import { errorMeta, log } from "./log.js";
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

// ---------- The tracker export (U5 nfr-design-patterns.md 3) ----------

export const WRITE_TIMEOUT_MS = 10_000;
/** How long a failed export waits for its file to close before removing it. */
const CLOSE_WAIT_MS = 1000;

/** The plain messages of BR-CSV-3, BR-CSV-4 and BR-CSV-8; none names the path (BR-CSV-6). */
export const exportMessages = {
  folderMissing:
    "The folder for the export could not be found. Choose a folder that exists, then export again.",
  notAllowed:
    "The export cannot be saved there: the folder is inside a git working folder, the plugin's folder or the plugin's data folder. Choose another folder, such as your Documents folder.",
  exists:
    "A file with that name is already there, and the export never replaces a file. Choose another name, then export again.",
  slow: 'The folder could not be written within 10 seconds. If it is a cloud folder such as OneDrive, iCloud Drive or Dropbox, choose a folder on this computer (or "Always keep on this device"), then export again.',
  failed:
    "The folder could not be written. Choose another folder, then export again.",
};

/** What the writer needs from a newly created file; tests inject their own. */
export type CreatedFile = {
  /** Writes every byte, from the start of the file. */
  write(bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
};
/** Creates the file only if it does not exist (exclusive), with the given mode. */
export type FileCreator = (path: string, mode: number) => Promise<CreatedFile>;

const defaultCreate: FileCreator = async (path, mode) => {
  const handle = await fsOpen(path, "wx", mode);
  return {
    write: async (bytes) => {
      let offset = 0;
      while (offset < bytes.length) {
        const { bytesWritten } = await handle.write(
          bytes,
          offset,
          bytes.length - offset,
          offset,
        );
        offset += bytesWritten;
      }
    },
    close: () => handle.close(),
  };
};

export type WriteOptions = {
  /** The deadline for the checks and the write (BR-CSV-8: 10 seconds). */
  timeoutMs?: number;
  /** BR-CSV-7: owner-only; ignored on Windows. */
  mode?: number;
  /** Folders the file must not be inside (the plugin folder and the data folder). */
  forbidden?: readonly string[];
  /** BR-CSV-3: refuse a folder with a `.git` entry in itself or any parent. */
  refuseInsideGit?: boolean;
  create?: FileCreator;
  /** Removes a partial file; replaced only by tests. */
  remove?: (path: string) => Promise<void>;
  platform?: NodeJS.Platform;
};

/** True when `folder` is `parent` or inside it; both are real paths. */
export function isInsideFolder(
  folder: string,
  parent: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  const caseless = platform === "win32" || platform === "darwin";
  const a = caseless ? folder.toLowerCase() : folder;
  const b = caseless ? parent.toLowerCase() : parent;
  const rel = relative(b, a);
  return (
    rel === "" ||
    (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
  );
}

async function exists(path: string): Promise<boolean> {
  try {
    await fsLstat(path);
    return true;
  } catch {
    return false;
  }
}

async function insideGit(folder: string): Promise<boolean> {
  for (let d = folder; ; d = dirname(d)) {
    if (await exists(join(d, ".git"))) return true;
    if (dirname(d) === d) return false;
  }
}

const refuse = (
  code: "FILE_MISSING" | "FILE_EXISTS" | "PATH_NOT_ALLOWED",
  message: string,
) => ({ ok: false, code, message }) as const;

/**
 * Section 3: writes `bytes` to a new file at `path` under one deadline. The folder must exist
 * (FILE_MISSING) and must not be inside a forbidden or git folder after its links are resolved
 * (PATH_NOT_ALLOWED); the file must not exist (FILE_EXISTS, exclusive create). On any failure
 * after the file is created, including the deadline, the file is closed and removed.
 */
export async function writeNewFile(
  path: string,
  bytes: Uint8Array,
  options: WriteOptions = {},
): Promise<Result<{ bytes: number }>> {
  const platform = options.platform ?? process.platform;
  if (platform === "win32" && isWindowsDevicePath(path))
    return refuse("PATH_NOT_ALLOWED", exportMessages.notAllowed);
  const deadline = startDeadline(options.timeoutMs ?? WRITE_TIMEOUT_MS);
  const create = options.create ?? defaultCreate;
  const remove = options.remove ?? fsUnlink;
  let file: CreatedFile | undefined;
  let created = false;
  let target = path;
  try {
    let folder: string;
    try {
      folder = await deadline.race(fsRealpath(dirname(path)));
    } catch (err) {
      if (err instanceof DeadlinePassed) throw err;
      return refuse("FILE_MISSING", exportMessages.folderMissing);
    }
    for (const f of options.forbidden ?? []) {
      const real = await deadline.race(fsRealpath(f).catch(() => resolve(f)));
      if (isInsideFolder(folder, real, platform))
        return refuse("PATH_NOT_ALLOWED", exportMessages.notAllowed);
    }
    if (
      options.refuseInsideGit === true &&
      (await deadline.race(insideGit(folder)))
    )
      return refuse("PATH_NOT_ALLOWED", exportMessages.notAllowed);
    target = join(folder, basename(path));
    const opening = create(target, options.mode ?? 0o600);
    try {
      file = await deadline.race(opening);
    } catch (err) {
      opening
        .then(async (late) => {
          await late.close();
          await remove(target);
        })
        .catch(() => undefined);
      if (err instanceof DeadlinePassed) throw err;
      return (err as { code?: unknown }).code === "EEXIST"
        ? refuse("FILE_EXISTS", exportMessages.exists)
        : refuse("FILE_MISSING", exportMessages.failed);
    }
    created = true;
    await deadline.race(file.write(bytes));
    await deadline.race(file.close());
    file = undefined;
    created = false;
    return { ok: true, data: { bytes: bytes.length } };
  } catch (err) {
    return err instanceof DeadlinePassed
      ? refuse("FILE_MISSING", exportMessages.slow)
      : refuse("FILE_MISSING", exportMessages.failed);
  } finally {
    deadline.stop();
    if (created) await discard(file, target, remove);
  }
}

/** Closes (waiting at most CLOSE_WAIT_MS) and removes a partial file; logs only the error class. */
async function discard(
  file: CreatedFile | undefined,
  path: string,
  remove: (path: string) => Promise<void>,
): Promise<void> {
  if (file !== undefined) {
    const wait = startDeadline(CLOSE_WAIT_MS);
    try {
      await wait.race(file.close());
    } catch {
      // A close that fails or does not finish still lets the removal be tried.
    } finally {
      wait.stop();
    }
  }
  try {
    await remove(path);
  } catch (err) {
    log("warn", "export_cleanup_failed", {
      errorName: errorMeta(err).errorName,
    });
  }
}
