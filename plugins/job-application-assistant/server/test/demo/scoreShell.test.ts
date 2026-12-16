// U6 Code Generation step 16: the scorer shell end to end (patterns 1.3, 1.5, 4.5; U6-PERF-3,
// U6-REL-2, U6-USE-2). Plugin databases are built through U1's db.ts, copied into a run with
// `demo:save`, and scored with the submissions the fixture server would have written.
import fc from "fast-check";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  readChecklist,
  mergeChecklist,
  CHECKLIST_FILE,
} from "../../demo/checklist.js";
import {
  readExpectations,
  readMessages,
  readPostings,
} from "../../demo/fixtures.js";
import { createRun, runName, type Run } from "../../demo/runs.js";
import { saveCopy, type SaveName } from "../../demo/save.js";
import {
  assembleReport,
  main,
  readAllFixtures,
  scoreAll,
  scoreRun,
  withMissing,
  type Fixtures,
} from "../../demo/score.js";
import { writeReport, summaryMarkdown, mdText } from "../../demo/report.js";
import { scoreDrafts } from "../../demo/score/drafts.js";
import { scoreFilling } from "../../demo/score/filling.js";
import { scorePrivacy } from "../../demo/score/privacy.js";
import { summarize } from "../../demo/score/summary.js";
import type { ScoredRun } from "../../demo/score/types.js";
import { checklistOf } from "../../demo/score/types.js";
import {
  close,
  insert,
  migrate,
  open,
  withWrite,
  type Db,
} from "../../src/db.js";
import { newId, type Row, type TableName } from "../../src/core/schema.js";
import { rowArbs } from "../arbitraries.js";
import { check, PROPERTY_TIMEOUT_MS } from "../pbt.js";
import {
  allTicked,
  applicants,
  buildPair,
  catalog,
  key,
  perfectScenario,
  TICKED_AT,
  type Scenario,
} from "./scenario.js";

const sample = <T extends TableName>(table: T): Row<T> =>
  fc.sample(rowArbs[table] as unknown as fc.Arbitrary<Row<T>>, {
    seed: 5940,
    numRuns: 1,
  })[0]!;

let dir: string;
let results: string;
const fx: Fixtures = { ...readAllFixtures(), key };

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "jaa-score-"));
  results = join(dir, "demo-results");
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A plugin data folder built through U1's db.ts, then copied into the run by `demo:save`. */
function saveLive(
  run: Run,
  name: SaveName,
  build: (db: Db) => void,
  logLines: string[] = [],
): void {
  const folder = join(dir, `live-${run.number}-${name}`);
  mkdirSync(folder, { recursive: true });
  const path = join(folder, "jobapp.db");
  const db = open(path);
  try {
    migrate(db);
    withWrite(db, () => build(db));
  } finally {
    close(db);
  }
  writeFileSync(
    join(folder, "jobapp.log"),
    logLines.map((l) => `${l}\n`).join(""),
  );
  saveCopy(name, path, run);
}

/** Inserts the fill runs of one applicant, with a disabled rule for the school field. */
function insertRuns(db: Db, runs: readonly ScoredRun[]): void {
  insert(db, "rules", {
    ...sample("rules"),
    id: "rule_00000000-0000-4000-8000-000000000001",
    enabled: 0,
    disabled_at: TICKED_AT,
  });
  for (const r of runs) {
    const id = newId("run");
    insert(db, "runs", {
      ...sample("runs"),
      id,
      started_at: r.startedAt,
      last_activity_at: r.startedAt,
    });
    const pages = [...new Set(r.fields.map((f) => f.pageIndex))];
    for (const page of pages)
      insert(db, "run_pages", {
        ...sample("run_pages"),
        run_id: id,
        page_index: page,
        field_count: Math.min(
          200,
          Math.max(1, r.fields.filter((f) => f.pageIndex === page).length),
        ),
      });
    r.fields.forEach((f, i) =>
      insert(db, "run_fields", {
        run_id: id,
        page_index: f.pageIndex,
        ref: `f${i}`,
        label: f.label,
        action: "fill",
        rule_id:
          f.ruleId === null
            ? null
            : "rule_00000000-0000-4000-8000-000000000001",
        decided_by: null,
        outcome: f.outcome,
      }),
    );
  }
}

/** A complete run: applicant copies with learning and the changed control, tracking, rankings. */
function writeCompleteRun(s: Scenario): Run {
  const run = createRun(results);
  // Applicant a fills forms 1 and 2 again after teaching (section 2 step 4): the first runs failed
  // on the taught controls, the later ones did not.
  // keyPairs order: form-1, form-2, form-3, form-3-changed (scenario.ts).
  const runsA = s.runs.get("a")!;
  const taught = new Set<string>(
    applicants.find((x) => x.applicantId === "a")?.taughtControls ?? [],
  );
  (["form-1", "form-2"] as const).forEach((formId, i) => {
    const form = catalog.forms.find((f) => f.formId === formId)!;
    const labels = new Set(
      form.pages.flatMap((p) =>
        p.fields
          .filter((f) => taught.has(f.control))
          .map((f) => `${p.pageIndex}|${f.label}`),
      ),
    );
    for (const f of runsA[i]!.fields)
      if (labels.has(`${f.pageIndex}|${f.label}`)) f.outcome = "failed";
  });
  const later = (["form-1", "form-2"] as const).map((formId, i) =>
    buildPair("a", formId, `run_later${i}`),
  );
  const changed = runsA[3]!;
  const school = changed.fields.find((f) => /school/i.test(f.label))!;
  school.outcome = "readback_mismatch";
  school.ruleId = "rule";
  const submissions = [...s.submissions, ...later.map((b) => b.submission)];
  submissions.forEach((sub, i) =>
    writeFileSync(
      join(
        run.path,
        "submissions",
        `${sub.applicantId}-${sub.formId}-${String(i).padStart(3, "0")}.json`,
      ),
      JSON.stringify({ ...sub, run: run.number }),
    ),
  );
  const log = [
    '{"ts":"2026-12-16T09:00:00Z","level":"info","event":"tool_call","outcome":"ok"}',
  ];
  saveLive(
    run,
    "a",
    (db) => insertRuns(db, [...runsA, ...later.map((b) => b.run)]),
    log,
  );
  for (const id of ["b", "c"] as const)
    saveLive(run, id, (db) => insertRuns(db, s.runs.get(id)!), log);

  const { messages } = readMessages();
  saveLive(run, "tracking", (db) => {
    const application = {
      ...sample("applications"),
      id: newId("application"),
      job_id: null,
      link: null,
      link_key: null,
    };
    insert(db, "applications", application);
    for (const m of messages) {
      if (m.expectedMode === "none" || m.expectedStatus === null) continue;
      insert(db, "processed_messages", {
        message_id: m.messageId,
        processed_at: TICKED_AT,
        outcome: m.expectedMode === "applied" ? "applied" : "pending",
      });
      if (m.expectedMode === "applied")
        insert(db, "status_changes", {
          ...sample("status_changes"),
          id: newId("change"),
          application_id: application.id,
          to_status: m.expectedStatus,
          source_kind: "message",
          actor: "auto",
          message_id: m.messageId,
        });
      else
        insert(db, "pending_updates", {
          ...sample("pending_updates"),
          id: newId("proposal"),
          application_id: application.id,
          new_status: m.expectedStatus,
          source: { kind: "message", messageId: m.messageId },
        });
    }
  });

  const { postings } = readPostings();
  const { expectations } = readExpectations();
  for (const q of ["q1", "q2"] as const)
    saveLive(run, q, (db) => {
      postings.forEach((p, i) => {
        const jobId = newId("job");
        insert(db, "jobs", {
          ...sample("jobs"),
          id: jobId,
          company: p.company,
          role: p.role,
          link: null,
          link_key: null,
        });
        const violations =
          expectations.find(
            (e) => e.questionnaireId === q && e.postingId === p.postingId,
          )?.violations ?? [];
        const ranking = sample("rankings");
        insert(db, "rankings", {
          ...ranking,
          id: newId("ranking"),
          job_id: jobId,
          score: 100 - i,
          deal_breakers: violations.map((v) =>
            v.startsWith("must_have:")
              ? `Missing ${v.slice(10)}`
              : `Breaks ${v}`,
          ),
          judgements: {
            skills: { score: 50, evidence: ["Quote."] },
            interest: { score: 50, evidence: ["Quote."] },
            niceToHaves: { score: 50, evidence: ["Quote."] },
          },
        });
      });
    });
  return run;
}

const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, "utf8"));

describe("demo:score end to end", () => {
  it("scores an empty run as incomplete and writes the checklist, reports and summary", () => {
    const run = createRun(results);
    const summary = scoreAll(results, fx);
    expect(summary.runs).toContain(run.number);
    const report = readJson(join(run.path, "report.json")) as {
      criteria: { status: string }[];
    };
    expect(report.criteria.map((c) => c.status)).toEqual(
      Array(7).fill("incomplete"),
    );
    const list = readChecklist(run.path);
    expect(list.ok && list.items.length).toBeGreaterThan(0);
    expect(list.ok && list.items.every((i) => !i.checked)).toBe(true);
    expect(readFileSync(join(run.path, "report.md"), "utf8")).toContain(
      "- missing: a.db (not saved yet)",
    );
    expect(summary.incomplete.map((r) => r.run)).toContain(run.number);
    expect(existsSync(join(results, "summary.md"))).toBe(true);
  });

  it(
    "scores a complete run, keeps ticked items and counts it in the summary (U6-PERF-3)",
    () => {
      const run = writeCompleteRun(perfectScenario());
      const started = performance.now();
      scoreAll(results, fx, new Date("2026-12-16T13:00:00Z"));
      const first = readJson(join(run.path, "report.json")) as {
        criteria: { id: string; status: string }[];
      };
      const status = (r: typeof first, id: string) =>
        r.criteria.find((c) => c.id === id)?.status;
      expect(status(first, "SC5")).toBe("manual");

      // A teammate ticks every item with name and time; the scorer keeps them as they are.
      const path = join(run.path, CHECKLIST_FILE);
      const ticked = (readJson(path) as { items: { id: string }[] }).items.map(
        (i) => ({
          ...i,
          checked: true,
          by: "Mikey He",
          at: TICKED_AT,
        }),
      );
      writeFileSync(path, JSON.stringify({ items: ticked }));
      scoreAll(results, fx, new Date("2026-12-16T13:05:00Z"));
      const elapsed = performance.now() - started;
      expect((readJson(path) as { items: unknown[] }).items).toEqual(ticked);
      const second = readJson(join(run.path, "report.json")) as typeof first;
      for (const id of ["SC1", "SC2", "SC3", "SC4", "SC5", "SC6"])
        expect([id, status(second, id)]).toEqual([id, "pass"]);
      // The committed top-3 records are agreed by the team (BR-SC7-9, 2026-12-16), so a complete,
      // ticked run passes SC7 too.
      expect(status(second, "SC7")).toBe("pass");
      const summary = readJson(join(results, "summary.json")) as {
        criteria: { id: string; passed: number }[];
      };
      expect(
        summary.criteria.find((c) => c.id === "SC1")?.passed,
      ).toBeGreaterThanOrEqual(1);
      expect(elapsed).toBeLessThan(10_000);
    },
    PROPERTY_TIMEOUT_MS,
  );

  it("reports an invalid submission file and a broken copy without failing the run", () => {
    const run = createRun(results);
    writeFileSync(
      join(run.path, "submissions", "a-form-1-x.json"),
      '{"formId":"form-1","values":{"x":"Secret value"}}',
    );
    writeFileSync(join(run.path, "db", "a.db"), "not a database");
    const { report } = scoreRun(run.number, run.path, fx, new Date());
    const sc1 = report.criteria.find((c) => c.id === "SC1")!;
    expect(sc1.status).toBe("incomplete");
    expect(
      sc1.items.some((i) =>
        i.startsWith("missing: submissions/a-form-1-x.json: "),
      ),
    ).toBe(true);
    expect(sc1.items.some((i) => /^missing: a\.db \(\w+\)$/.test(i))).toBe(
      true,
    );
    expect(JSON.stringify(report)).not.toContain("Secret value");
  });

  it("leaves an invalid checklist alone and makes the criteria that need it incomplete", () => {
    const run = createRun(results);
    writeFileSync(
      join(run.path, CHECKLIST_FILE),
      '{"items":[{"id":"bad id"}]}',
    );
    scoreAll(results, fx);
    expect(readFileSync(join(run.path, CHECKLIST_FILE), "utf8")).toBe(
      '{"items":[{"id":"bad id"}]}',
    );
    const report = readJson(join(run.path, "report.json")) as {
      criteria: { id: string; items: string[] }[];
    };
    expect(
      report.criteria
        .find((c) => c.id === "SC5")
        ?.items.some((i) => i.startsWith("missing: checklist.json: ")),
    ).toBe(true);
  });

  it("main prints each run's summary line and refuses arguments", () => {
    const lines: string[] = [];
    const log = console.log;
    const error = console.error;
    console.log = (m: string) => lines.push(m);
    console.error = (m: string) => lines.push(m);
    try {
      expect(main(["--x"], results)).toBe(1);
      expect(main([], results)).toBe(0);
      expect(main([], join(dir, "nothing-here"))).toBe(0);
    } finally {
      console.log = log;
      console.error = error;
    }
    expect(lines[0]).toBe("Usage: npm run demo:score");
    expect(lines.some((l) => l.startsWith(`${runName(1)}: `))).toBe(true);
    expect(lines.at(-1)).toBe(
      "No run folders yet. Start one with npm run demo:serve -- --new-run.",
    );
  });
});

describe("checklist and report helpers", () => {
  it("adds needed items unticked after the existing ones and never changes an existing item", () => {
    const existing = [
      {
        id: "SC7:final",
        text: "Changed by hand.",
        checked: true,
        by: "A",
        at: TICKED_AT,
      },
    ];
    const merged = mergeChecklist(existing, [
      { id: "SC7:final", text: "Original." },
      { id: "SAFETY:sign-in", text: "Stop." },
      { id: "SAFETY:sign-in", text: "Stop." },
    ]);
    expect(merged).toEqual([
      ...existing,
      {
        id: "SAFETY:sign-in",
        text: "Stop.",
        checked: false,
        by: null,
        at: null,
      },
    ]);
  });

  it("escapes Markdown in items", () => {
    expect(mdText("education[0].school | *x* (y)")).toBe(
      "education\\[0\\].school \\| \\*x\\* (y)",
    );
  });

  it("marks a criterion incomplete with its missing inputs first", () => {
    const r = withMissing(
      { id: "SC4", status: "pass", numbers: {}, items: ["x"], checklist: [] },
      ["a.db (not saved yet)"],
    );
    expect(r).toMatchObject({
      status: "incomplete",
      items: ["missing: a.db (not saved yet)", "x"],
    });
  });
});

// ---------- Report privacy (business-logic-model.md section 6; patterns 4.5) ----------

describe("report privacy in the written reports (BR-RPT-3, U6-SEC-5)", () => {
  it(
    "no planted value appears in report.md, report.json, summary.md or summary.json",
    () => {
      const plantArb = fc.stringMatching(/^Plnt[a-z]{6,10}$/);
      check(
        fc.property(plantArb, plantArb, (plantA, plantB) => {
          const planted = applicants.map((a) => ({
            ...a,
            profile: {
              ...a.profile,
              contact: { ...a.profile.contact, email: `${plantA}@example.com` },
            },
          }));
          const s = perfectScenario();
          const d = key.decisions.find((x) => x.kind === "value")!;
          const submissions = s.submissions.map((x) =>
            x.applicantId === d.applicantId && x.formId === d.formId
              ? { ...x, values: { ...x.values, [d.fieldId]: plantB } }
              : x,
          );
          const checklist = checklistOf(allTicked());
          const sc1 = scoreFilling({
            key,
            catalog,
            submissions,
            pairings: new Map(),
            applications: new Map(),
            checklist,
            outcomes: { flagged: [], failed: [], readBackMismatch: [] },
          }).result;
          const sc3 = scorePrivacy(
            [
              {
                name: "a",
                tables: { run_fields: [{ label: plantA }] },
                logs: [
                  {
                    file: "a.jobapp.log",
                    lines: [plantB, `${plantA}@example.com`],
                  },
                ],
              },
            ],
            planted,
            [],
          );
          const sc5 = scoreDrafts(key, catalog, submissions, checklist);
          const report = assembleReport(
            1,
            new Date(TICKED_AT),
            { submissions: ["a-form-1-001.json"], databases: ["a.db"] },
            [sc1, sc1, sc3, sc1, sc5, sc1, sc1].map((r, i) => ({
              ...r,
              id: `SC${i + 1}` as "SC1",
            })),
          );
          const { markdown, json } = writeReport(report);
          const summary = {
            generatedAt: TICKED_AT,
            runs: [1],
            incomplete: [],
            criteria: summarize([report]),
          };
          const text = [
            markdown,
            json,
            summaryMarkdown(summary),
            JSON.stringify(summary),
          ]
            .join("\n")
            .toLowerCase();
          expect(text).not.toContain(plantA.toLowerCase());
          expect(text).not.toContain(plantB.toLowerCase());
          expect(sc3.status).toBe("fail");
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});
