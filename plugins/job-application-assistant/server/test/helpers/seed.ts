// Test data through the repository (U1-PERF-3, U1-TEST-5; nfr-design-patterns.md section 6).
// The heavy season copies one generated row per table (fixed seed) with new IDs and unique keys,
// so every row still passes the row schemas on insert (BR-VAL-6), and inserts it all in one
// transaction.
import fc from "fast-check";
import { insert, withWrite, type Db } from "../../src/db.js";
import {
  newId,
  toTimestamp,
  type Row,
  type TableName,
} from "../../src/core/schema.js";
import { rowArbs } from "../arbitraries.js";

/** The U1-PERF-3 volumes: one heavy job-search season. */
export const SEASON = {
  applications: 500,
  statusChangesPerApplication: 5,
  jobs: 300,
  answers: 200,
  rules: 50,
  runs: 1000,
  fieldsPerRun: 30,
} as const;

function template<T extends TableName>(table: T): Row<T> {
  const arb = rowArbs[table] as unknown as fc.Arbitrary<Row<T>>;
  const [row] = fc.sample(arb, { numRuns: 1, seed: 5940 });
  if (row === undefined) throw new Error(`no sample for ${table}`);
  return row;
}

const hex16 = (n: number) => n.toString(16).padStart(16, "0");

export type SeasonCounts = Record<
  | "applications"
  | "status_changes"
  | "jobs"
  | "rankings"
  | "answers"
  | "rules"
  | "runs"
  | "run_pages"
  | "run_fields",
  number
>;

/** Inserts the U1-PERF-3 season in one transaction. Runs are closed, so startup cleanup skips them. */
export function seedSeason(db: Db, now = new Date()): SeasonCounts {
  const ts = toTimestamp(now);
  const t = {
    applications: template("applications"),
    status_changes: template("status_changes"),
    jobs: template("jobs"),
    rankings: template("rankings"),
    answers: template("answers"),
    rules: template("rules"),
    runs: template("runs"),
    run_pages: template("run_pages"),
    run_fields: template("run_fields"),
  };
  const counts: SeasonCounts = {
    applications: 0,
    status_changes: 0,
    jobs: 0,
    rankings: 0,
    answers: 0,
    rules: 0,
    runs: 0,
    run_pages: 0,
    run_fields: 0,
  };
  withWrite(db, () => {
    for (let i = 0; i < SEASON.jobs; i += 1) {
      const job = {
        ...t.jobs,
        id: newId("job"),
        link: null,
        link_key: null,
        saved_at: ts,
      };
      insert(db, "jobs", job);
      insert(db, "rankings", {
        ...t.rankings,
        id: newId("ranking"),
        job_id: job.id,
        ranked_at: ts,
      });
      counts.jobs += 1;
      counts.rankings += 1;
    }
    for (let i = 0; i < SEASON.applications; i += 1) {
      const app = {
        ...t.applications,
        id: newId("application"),
        link: null,
        link_key: null,
        job_id: null,
        student_edited_at: null,
        created_at: ts,
        updated_at: ts,
      };
      insert(db, "applications", app);
      counts.applications += 1;
      for (let k = 0; k < SEASON.statusChangesPerApplication; k += 1) {
        insert(db, "status_changes", {
          ...t.status_changes,
          id: newId("change"),
          application_id: app.id,
          message_id: null,
          changed_at: ts,
        });
        counts.status_changes += 1;
      }
    }
    for (let i = 0; i < SEASON.answers; i += 1) {
      insert(db, "answers", {
        ...t.answers,
        id: newId("answer"),
        saved_at: ts,
      });
      counts.answers += 1;
    }
    for (let i = 0; i < SEASON.rules; i += 1) {
      insert(db, "rules", {
        ...t.rules,
        id: newId("rule"),
        control_fingerprint: `cf_${hex16(i)}`,
        created_at: ts,
      });
      counts.rules += 1;
    }
    for (let i = 0; i < SEASON.runs; i += 1) {
      const run = {
        ...t.runs,
        id: newId("run"),
        owner_instance: newId("server"),
        started_at: ts,
        last_activity_at: ts,
        closed_at: ts,
        close_reason: "done" as const,
      };
      insert(db, "runs", run);
      insert(db, "run_pages", {
        ...t.run_pages,
        run_id: run.id,
        page_index: 0,
        page_fingerprint: `pf_${hex16(i)}`,
        field_count: SEASON.fieldsPerRun,
        state: "closed",
        planned_at: ts,
        closed_at: ts,
        close_reason: "done",
      });
      counts.runs += 1;
      counts.run_pages += 1;
      for (let f = 0; f < SEASON.fieldsPerRun; f += 1) {
        insert(db, "run_fields", {
          ...t.run_fields,
          run_id: run.id,
          page_index: 0,
          ref: `ref_${f}`,
          rule_id: null,
        });
        counts.run_fields += 1;
      }
    }
  });
  return counts;
}

/** An open run with the given owner, for the two-process test. */
export function openRun(
  owner: { pid: number; instance?: string },
  lastActivity: Date,
): Row<"runs"> {
  const ts = toTimestamp(lastActivity);
  return {
    id: newId("run"),
    mode: "browser",
    owner_pid: owner.pid,
    owner_instance: owner.instance ?? newId("server"),
    started_at: ts,
    last_activity_at: ts,
    closed_at: null,
    close_reason: null,
  };
}

/** One run with `pages` open pages, inserted in one transaction (two-process test, item 2). */
export function insertRunGroup(
  db: Db,
  pid: number,
  pages: number,
  now: Date,
): string {
  const run = openRun({ pid }, now);
  withWrite(db, () => {
    insert(db, "runs", run);
    for (let p = 0; p < pages; p += 1) {
      insert(db, "run_pages", {
        run_id: run.id,
        page_index: p,
        page_fingerprint: `pf_${hex16(p)}`,
        url_host: "jobs.example.com",
        state: "planned",
        field_count: 1,
        planned_at: run.started_at,
        filled_at: null,
        verified_at: null,
        closed_at: null,
        close_reason: null,
      });
    }
  });
  return run.id;
}
