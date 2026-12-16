// The manual checklist of a run (U6 logical component L10; nfr-design-patterns.md section 1.3).
// The scorer creates `checklist.json` with every item unticked, adds the items it newly needs,
// never changes an existing item, and writes through a temporary file and a rename.
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  ChecklistFileSchema,
  parseJsonWith,
  type ChecklistItem,
} from "./schemas.js";
import type { NeededItem } from "./score/types.js";

export const CHECKLIST_FILE = "checklist.json";

export type ReadChecklist =
  | { ok: true; items: ChecklistItem[]; exists: boolean }
  | { ok: false; problems: string[] };

/** Reads a run's checklist; a missing file is an empty list, an invalid one is reported. */
export function readChecklist(runDir: string): ReadChecklist {
  const path = join(runDir, CHECKLIST_FILE);
  if (!existsSync(path)) return { ok: true, items: [], exists: false };
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return { ok: false, problems: [`${CHECKLIST_FILE}: (root): unreadable`] };
  }
  const parsed = parseJsonWith(ChecklistFileSchema, CHECKLIST_FILE, text);
  return parsed.ok
    ? { ok: true, items: parsed.value.items, exists: true }
    : { ok: false, problems: parsed.problems };
}

/** The existing items unchanged, then every needed item not there yet, unticked. */
export function mergeChecklist(
  existing: readonly ChecklistItem[],
  needed: readonly NeededItem[],
): ChecklistItem[] {
  const have = new Set(existing.map((i) => i.id));
  const added: ChecklistItem[] = [];
  for (const n of needed) {
    if (have.has(n.id)) continue;
    have.add(n.id);
    added.push({ id: n.id, text: n.text, checked: false, by: null, at: null });
  }
  return [...existing, ...added];
}

/** Writes a file through a temporary file beside it and a rename. */
export function writeAtomic(path: string, content: string): void {
  const tmp = join(dirname(path), `.${process.pid}.${Date.now()}.tmp`);
  try {
    writeFileSync(tmp, content, { encoding: "utf8", flag: "wx" });
    renameSync(tmp, path);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}

/** Writes the merged checklist when it changed; returns how many items were added. */
export function updateChecklist(
  runDir: string,
  existing: readonly ChecklistItem[],
  exists: boolean,
  needed: readonly NeededItem[],
): number {
  const merged = mergeChecklist(existing, needed);
  const added = merged.length - existing.length;
  if (added > 0 || !exists)
    writeAtomic(
      join(runDir, CHECKLIST_FILE),
      `${JSON.stringify({ items: merged }, null, 2)}\n`,
    );
  return added;
}
