// delete_my_data leaves no deleted value readable on disk (BR-DEL-6, U1-REL-3; U1 change request,
// WAL privacy fix, 2026-12-16). Mikey He's Windows walkthrough found deleted values in
// jobapp.db-wal after the delete, while Claude Code was still open; the older tests only looked at
// the tables. These tests read the raw bytes of the three database files with the connection open.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { close, migrate, open, type Db } from "../src/db.js";
import { closeLog, openLog } from "../src/log.js";
import { DELETE_INCOMPLETE_MESSAGE } from "../src/tools/registry.js";
import { createToolLayer, type ToolLayer } from "../src/tools/wrapper.js";

// Distinctive synthetic values, one per kind of stored data.
const VALUES = [
  "Zqcobbleford",
  "Zqvreeland",
  "Zqgullwing",
  "Zqadeyemi",
  "Zqstatus",
  "Zqanswer",
  "Zqsensitive",
] as const;

let dir: string;
let path: string;
let db: Db;
let layer: ToolLayer;
let lines: string[];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp-delete-files-"));
  path = join(dir, "jobapp.db");
  db = open(path, { busyTimeoutMs: 100 });
  migrate(db);
  lines = [];
  openLog(join(dir, "jobapp.log"), { writeStderr: (l) => lines.push(l) });
  layer = createToolLayer({
    db,
    clearKeptOriginals: vi.fn(),
    now: () => new Date("2026-12-16T12:00:00Z"),
  });
});

afterEach(() => {
  closeLog();
  close(db);
  rmSync(dir, { recursive: true, force: true });
});

async function saveValues(): Promise<void> {
  const [a, b, c, d, status, answer, sensitive] = VALUES;
  const calls: [string, unknown][] = [
    [
      "save_profile_records",
      {
        records: [
          { section: "contact", fields: { first_name: a, last_name: b } },
          { section: "education", fields: { school: `${c} University` } },
          { section: "experience", fields: { company: d, title: "Analyst" } },
        ],
      },
    ],
    [
      "set_immigration_facts",
      {
        status,
        authorizedNow: "yes",
        sponsorshipNow: "no",
        sponsorshipFuture: "no",
      },
    ],
    [
      "set_sensitive_answer",
      { category: "gender", question: "Gender", answer: sensitive },
    ],
    [
      "save_answer",
      {
        text: `${answer} because the work matters`,
        scope: { kind: "general" },
        question: "Why this role?",
      },
    ],
  ];
  for (const [name, args] of calls) {
    const out = await layer.callTool(name, args);
    expect(out.structuredContent.ok, name).toBe(true);
  }
}

/** Every value found in any of the three files, as `file: value`. */
function found(): string[] {
  const hits: string[] = [];
  for (const file of [path, `${path}-wal`, `${path}-shm`]) {
    if (!existsSync(file)) continue;
    const bytes = readFileSync(file).toString("latin1");
    for (const v of VALUES) if (bytes.includes(v)) hits.push(`${file}: ${v}`);
  }
  return hits;
}

describe("delete_my_data and the files on disk (BR-DEL-6)", () => {
  it("leaves no saved value in jobapp.db, -wal or -shm while the connection is still open", async () => {
    await saveValues();
    // The values are on disk before the delete: the search itself works.
    expect(found().length).toBeGreaterThan(0);
    const out = await layer.callTool("delete_my_data", { confirm: true });
    expect(out.structuredContent.ok).toBe(true);
    expect(found()).toEqual([]);
    // The -wal file is empty, not just free of these values.
    if (existsSync(`${path}-wal`))
      expect(readFileSync(`${path}-wal`).length).toBe(0);
  });

  it("reports DELETE_INCOMPLETE while another session holds a read open, and finishes when run again", async () => {
    await saveValues();
    const other = open(path, { busyTimeoutMs: 100 });
    try {
      other.raw.exec("BEGIN");
      other.raw.prepare("SELECT count(*) FROM profile_records").get();
      const out = await layer.callTool("delete_my_data", { confirm: true });
      expect(out.structuredContent).toEqual({
        ok: false,
        code: "DELETE_INCOMPLETE",
        message: DELETE_INCOMPLETE_MESSAGE,
      });
      expect(
        lines.some(
          (l) =>
            l.includes('"event":"wal_checkpoint_incomplete"') ||
            l.includes('"event":"vacuum_failed"'),
        ),
      ).toBe(true);
      for (const v of VALUES) expect(lines.join("\n")).not.toContain(v);
      other.raw.exec("COMMIT");
    } finally {
      close(other);
    }
    const again = await layer.callTool("delete_my_data", { confirm: true });
    expect(again.structuredContent.ok).toBe(true);
    expect(found()).toEqual([]);
  });
});
