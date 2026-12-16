// The scorer, `npm run demo:score` (U6 logical component L10; business-logic-model.md section 4;
// nfr-design-patterns.md sections 1.1, 1.3, 1.5 and 4.5). It scores every run folder: reads the
// fixtures, the run's submissions and database copies (read-only), updates the run's checklist,
// writes `report.md` and `report.json` into the run, then `summary.md` and `summary.json` across
// runs. Missing or invalid inputs make only the criteria that need them `incomplete`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { all, close, openReadOnly, type Db } from "../src/db.js";
import { toTimestamp, type TableName } from "../src/core/schema.js";
import { isEntry } from "./cli.js";
import { readChecklist, updateChecklist, writeAtomic } from "./checklist.js";
import {
  readAnswerKey,
  readApplicants,
  readCatalog,
  readExpectations,
  readMessages,
  readPostings,
} from "./fixtures.js";
import {
  summaryLine,
  summaryMarkdown,
  writeReport,
  type Summary,
} from "./report.js";
import { resultsDir, runName, runNumbers } from "./runs.js";
import { SAVE_NAMES, type SaveName } from "./save.js";
import {
  CapturedSubmissionSchema,
  DemoReportSchema,
  parseJsonWith,
  type ApplicantId,
  type CapturedSubmission,
  type CriterionResult,
  type DemoReport,
  type QuestionnaireId,
} from "./schemas.js";
import { scoreChangedControl, type RuleState } from "./score/changedControl.js";
import { scoreDrafts } from "./score/drafts.js";
import { scoreFilling, type TrackerEntry } from "./score/filling.js";
import { scoreLearning } from "./score/learning.js";
import { PROVISIONAL_OUTCOMES } from "./score/outcomes.js";
import { pairRuns, type Pairing } from "./score/pairing.js";
import {
  SCANNED_TABLES,
  scorePrivacy,
  type DataFolderCopy,
} from "./score/privacy.js";
import { scoreRanking, type QuestionnaireCopy } from "./score/ranking.js";
import { summarize } from "./score/summary.js";
import { messageOutcomes, scoreTracking } from "./score/tracking.js";
import {
  checklistOf,
  type NeededItem,
  type Result,
  type ScoredRun,
} from "./score/types.js";

const APPLICANTS: readonly ApplicantId[] = ["a", "b", "c"];
const QUESTIONNAIRES: readonly QuestionnaireId[] = ["q1", "q2"];

/** Everything read from one saved copy; tables the scorer does not need are not read. */
export type CopyData = {
  name: SaveName;
  read: <T extends TableName>(table: T) => ReturnType<typeof all<T>>;
  logs: { file: string; lines: string[] }[];
};

export type Fixtures = {
  catalog: ReturnType<typeof readCatalog>;
  key: ReturnType<typeof readAnswerKey>;
  applicants: ReturnType<typeof readApplicants>;
  messages: ReturnType<typeof readMessages>;
  postings: ReturnType<typeof readPostings>;
  expectations: ReturnType<typeof readExpectations>;
};

export function readAllFixtures(fixtures?: string): Fixtures {
  return {
    catalog: readCatalog(fixtures),
    key: readAnswerKey(fixtures),
    applicants: readApplicants(fixtures),
    messages: readMessages(fixtures),
    postings: readPostings(fixtures),
    expectations: readExpectations(fixtures),
  };
}

/** Reads the run's submission files; an invalid file is named and skipped. */
export function readSubmissions(runDir: string): {
  submissions: CapturedSubmission[];
  files: string[];
  problems: string[];
} {
  const dir = join(runDir, "submissions");
  const names = existsSync(dir)
    ? readdirSync(dir)
        .filter((n) => n.endsWith(".json"))
        .sort()
    : [];
  const submissions: CapturedSubmission[] = [];
  const problems: string[] = [];
  for (const name of names) {
    const parsed = parseJsonWith(
      CapturedSubmissionSchema,
      `submissions/${name}`,
      readFileSync(join(dir, name), "utf8"),
    );
    if (parsed.ok) submissions.push(parsed.value);
    else problems.push(...parsed.problems);
  }
  return { submissions, files: names, problems };
}

function readLogs(
  dbDir: string,
  name: SaveName,
): { file: string; lines: string[] }[] {
  return [`${name}.jobapp.log`, `${name}.jobapp.log.1`]
    .filter((f) => existsSync(join(dbDir, f)))
    .map((file) => {
      const lines = readFileSync(join(dbDir, file), "utf8").split(/\r?\n/);
      if (lines.at(-1) === "") lines.pop();
      return { file, lines };
    });
}

/**
 * Opens each saved copy read-only and reads it fully, then closes it (BR-RPT-4). A copy that is
 * missing, has another schema version or holds an invalid row is reported by name and error.
 */
export function readCopies(runDir: string): {
  copies: Map<SaveName, CopyData>;
  problems: Map<SaveName, string>;
} {
  const dbDir = join(runDir, "db");
  const copies = new Map<SaveName, CopyData>();
  const problems = new Map<SaveName, string>();
  for (const name of SAVE_NAMES) {
    const path = join(dbDir, `${name}.db`);
    if (!existsSync(path)) {
      problems.set(name, `${name}.db (not saved yet)`);
      continue;
    }
    let db: Db | undefined;
    try {
      db = openReadOnly(path);
      const tables = new Map<TableName, unknown[]>();
      const opened = db;
      const read = <T extends TableName>(table: T) => {
        if (!tables.has(table)) tables.set(table, all(opened, table));
        return tables.get(table) as ReturnType<typeof all<T>>;
      };
      for (const t of [
        ...SCANNED_TABLES,
        "applications",
        "jobs",
        "rankings",
      ] as const)
        read(t);
      copies.set(name, { name, read, logs: readLogs(dbDir, name) });
    } catch (err) {
      problems.set(
        name,
        `${name}.db (${err instanceof Error ? err.name : "error"})`,
      );
    } finally {
      if (db !== undefined) close(db);
    }
  }
  return { copies, problems };
}

/** The fill runs of one applicant copy, with their field rows in row order. */
export function scoredRuns(copy: CopyData): ScoredRun[] {
  const fields = copy.read("run_fields");
  return copy.read("runs").map((r) => ({
    id: r.id,
    startedAt: r.started_at,
    fields: fields
      .filter((f) => f.run_id === r.id)
      .map((f) => ({
        pageIndex: f.page_index,
        label: f.label,
        ruleId: f.rule_id,
        outcome: f.outcome,
      })),
  }));
}

/** Marks a result incomplete with the missing inputs listed first (BR-RPT-2). */
export function withMissing(
  result: Result,
  missing: readonly string[],
): Result {
  if (missing.length === 0) return result;
  const listed = missing.map((m) => `missing: ${m}`);
  // The core says "missing: a.db"; the shell's "missing: a.db (not saved yet)" says it better.
  const covered = (i: string) =>
    listed.includes(i) || listed.some((l) => l.startsWith(`${i} (`));
  return {
    ...result,
    status: "incomplete",
    items: [...listed, ...result.items.filter((i) => !covered(i))],
  };
}

const plain = ({
  id,
  status,
  numbers,
  items,
  checklist,
}: Result): CriterionResult => ({
  id,
  status,
  numbers,
  items,
  checklist,
});

/** The report of one run from its criterion results (checked against the report schema). */
export function assembleReport(
  runNumber: number,
  now: Date,
  inputs: DemoReport["inputs"],
  results: readonly Result[],
): DemoReport {
  const criteria = results.map(plain);
  return DemoReportSchema.parse({
    run: runNumber,
    generatedAt: toTimestamp(now),
    inputs,
    criteria,
    summary: summaryLine(criteria),
  });
}

export type RunScore = {
  report: DemoReport;
  needed: NeededItem[];
  checklistWritable: boolean;
};

/** Scores one run folder (reads only; the caller writes). */
export function scoreRun(
  runNumber: number,
  runDir: string,
  fx: Fixtures,
  now: Date,
): RunScore {
  const subs = readSubmissions(runDir);
  const { copies, problems } = readCopies(runDir);
  const list = readChecklist(runDir);
  const checklist = checklistOf(list.ok ? list.items : []);
  const checklistProblems = list.ok ? [] : list.problems;
  const missingOf = (...names: SaveName[]) =>
    names.flatMap((n) => problems.get(n) ?? []);

  const pairings = new Map<ApplicantId, Pairing[]>();
  const applications = new Map<ApplicantId, TrackerEntry[]>();
  for (const id of APPLICANTS) {
    const copy = copies.get(id);
    if (copy === undefined) continue;
    pairings.set(
      id,
      pairRuns(
        scoredRuns(copy),
        subs.submissions.filter((s) => s.applicantId === id),
        fx.catalog,
      ),
    );
    applications.set(
      id,
      copy
        .read("applications")
        .map((a) => ({ company: a.company, role: a.role })),
    );
  }
  const outcomes = PROVISIONAL_OUTCOMES;
  const sc1 = scoreFilling({
    key: fx.key,
    catalog: fx.catalog,
    submissions: subs.submissions,
    pairings,
    applications,
    checklist,
    outcomes,
  }).result;
  const applicantA = fx.applicants.find((a) => a.applicantId === "a");
  const sc2 =
    applicantA === undefined
      ? {
          id: "SC2" as const,
          status: "incomplete" as const,
          numbers: {},
          items: ["missing: applicant a"],
          checklist: [],
        }
      : scoreLearning({
          applicant: applicantA,
          key: fx.key,
          catalog: fx.catalog,
          pairings: pairings.get("a") ?? [],
          checklist,
          outcomes,
        });
  const dataCopies: DataFolderCopy[] = [...copies.values()].map((c) => ({
    name: c.name,
    tables: Object.fromEntries(
      SCANNED_TABLES.map((t) => [t, c.read(t) as Record<string, unknown>[]]),
    ),
    logs: c.logs,
  }));
  const sc3 = scorePrivacy(dataCopies, fx.applicants, [...problems.values()]);
  const rules: RuleState[] = copies.get("a")?.read("rules") ?? [];
  const sc4 = scoreChangedControl(
    copies.has("a") ? (pairings.get("a") ?? []) : undefined,
    rules,
    fx.catalog,
    outcomes,
  );
  const sc5 = scoreDrafts(fx.key, fx.catalog, subs.submissions, checklist);
  const tracking = copies.get("tracking");
  const sc6 = scoreTracking(
    tracking === undefined
      ? undefined
      : messageOutcomes(
          fx.messages.messages,
          tracking.read("status_changes"),
          tracking.read("pending_updates"),
        ),
    fx.messages.messages,
  );
  const rankingCopies = new Map<QuestionnaireId, QuestionnaireCopy | undefined>(
    QUESTIONNAIRES.map((q) => {
      const c = copies.get(q);
      return [
        q,
        c === undefined
          ? undefined
          : { jobs: c.read("jobs"), rankings: c.read("rankings") },
      ];
    }),
  );
  const sc7 = scoreRanking({
    postings: fx.postings.postings,
    expectations: fx.expectations.expectations,
    top3: fx.expectations.top3,
    copies: rankingCopies,
    checklist,
  });

  const submissionProblems = [
    ...subs.problems,
    ...(subs.files.length === 0 ? ["submissions (none yet)"] : []),
  ];
  const results: Result[] = [
    withMissing(sc1, [
      ...submissionProblems,
      ...missingOf("a", "b", "c"),
      ...checklistProblems,
    ]),
    withMissing(sc2, [
      ...submissionProblems,
      ...missingOf("a"),
      ...checklistProblems,
    ]),
    sc3,
    withMissing(sc4, missingOf("a")),
    withMissing(sc5, [...submissionProblems, ...checklistProblems]),
    withMissing(sc6, missingOf("tracking")),
    withMissing(sc7, [...missingOf("q1", "q2"), ...checklistProblems]),
  ];
  const report = assembleReport(
    runNumber,
    now,
    {
      submissions: subs.files,
      databases: [...copies.keys()].map((n) => `${n}.db`),
    },
    results,
  );
  return {
    report,
    needed: results.flatMap((r) => r.needed ?? []),
    checklistWritable: list.ok,
  };
}

/** Scores every run, writes each run's checklist and reports, then the summary across runs. */
export function scoreAll(
  dir: string,
  fx: Fixtures,
  now: Date = new Date(),
): Summary {
  const reports: DemoReport[] = [];
  const runs = runNumbers(dir);
  for (const n of runs) {
    const runDir = join(dir, runName(n));
    const { report, needed } = scoreRun(n, runDir, fx, now);
    const list = readChecklist(runDir);
    if (list.ok) updateChecklist(runDir, list.items, list.exists, needed);
    const { markdown, json } = writeReport(report);
    writeAtomic(join(runDir, "report.md"), markdown);
    writeAtomic(join(runDir, "report.json"), json);
    reports.push(report);
  }
  const summary: Summary = {
    generatedAt: toTimestamp(now),
    runs,
    incomplete: reports
      .filter((r) => r.criteria.some((c) => c.status === "incomplete"))
      .map((r) => ({
        run: r.run,
        missing: [
          ...new Set(
            r.criteria.flatMap((c) =>
              c.items
                .filter((i) => i.startsWith("missing: "))
                .map((i) => i.slice(9)),
            ),
          ),
        ],
      })),
    criteria: summarize(reports),
  };
  writeAtomic(join(dir, "summary.md"), summaryMarkdown(summary));
  writeAtomic(
    join(dir, "summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  return summary;
}

export function main(
  argv: readonly string[],
  dir: string = resultsDir(),
  fixtures?: string,
): number {
  if (argv.length > 0) {
    console.error("Usage: npm run demo:score");
    return 1;
  }
  let fx: Fixtures;
  try {
    fx = readAllFixtures(fixtures);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
  if (runNumbers(dir).length === 0) {
    console.log(
      "No run folders yet. Start one with npm run demo:serve -- --new-run.",
    );
    return 0;
  }
  try {
    const summary = scoreAll(dir, fx);
    for (const n of summary.runs) {
      const report = JSON.parse(
        readFileSync(join(dir, runName(n), "report.json"), "utf8"),
      ) as DemoReport;
      console.log(`${runName(n)}: ${report.summary}`);
    }
    console.log(
      "Wrote report.md and report.json in each run, and summary.md and summary.json.",
    );
    return 0;
  } catch (err) {
    console.error(
      `The reports could not be written: ${err instanceof Error ? err.name : "error"}.`,
    );
    return 1;
  }
}

if (isEntry("score")) process.exitCode = main(process.argv.slice(2));
