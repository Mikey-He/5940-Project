// Test data through the repository (U1-PERF-3, U1-TEST-5; nfr-design-patterns.md section 6).
// The heavy season copies one generated row per table (fixed seed) with new IDs and unique keys,
// so every row still passes the row schemas on insert (BR-VAL-6), and inserts it all in one
// transaction. U2 (U2-SCALE-1, nfr-design-patterns.md 7): 1,000 answers with real question wordings,
// 200 profile records (a quarter confirmed) and a questionnaire, so U2's tools are timed on the
// data a full season would hold.
// U5 (step 11): the first application, the first job and one pending proposal carry the
// registry's sample IDs, so every U5 tool's sample input succeeds on the season. The sample
// application's changes after its first entry can be undone, and the sample job's posting holds
// the sample's quotes.
// U5-SCALE-1 (step 13): 2,000 processed messages, 100 open pending proposals, and a sample posting
// of 20,000 characters holding the 30 quotes of the heavy score_job call (U5-PERF-1).
import fc from "fast-check";
import { all, insert, withWrite, type Db } from "../../src/db.js";
import {
  newId,
  toTimestamp,
  type Row,
  type TableName,
} from "../../src/core/schema.js";
import { rowArbs } from "../arbitraries.js";
import { dedupeKey } from "../../src/core/profile.js";
import { countWords } from "../../src/core/words.js";
import { SAMPLE_IDS } from "../../src/tools/registry.js";

/** Open-question wordings of the kind students save answers for (U2-PERF-2). */
const QUESTIONS = [
  "Why do you want to work here?",
  "Why are you interested in this role?",
  "Describe a project you are proud of.",
  "Tell us about a time you worked on a team.",
  "What are your career goals?",
  "Describe a challenge you overcame.",
  "What makes you a good fit for this position?",
  "Tell us about your experience with data analysis.",
];
const ANSWER_TEXTS = [
  "I enjoy turning messy data into decisions people can act on.",
  "In my capstone I built a dashboard that a local nonprofit still uses every week to plan its volunteers.",
  "I want to grow as an analyst on a team that values clear communication.",
];
const COMPANIES = [
  "Acme",
  "Northwind Analytics",
  "Contoso LLC",
  "Fabrikam Inc.",
];

/** The sample job's posting: it holds every quote of score_job's sample input. */
const SAMPLE_POSTING =
  "Acme is hiring a data analyst for its Healthcare data team. You will write SQL every day, " +
  "with mentoring from senior analysts. We sponsor visas. This role is remote.";
const SAMPLE_MESSAGE_ID = "seed-message@mail.example";

/** U5-PERF-1: 30 quotes, 10 for each judgement, each a sentence of the long posting. */
export const LONG_POSTING_QUOTES: readonly string[] = Array.from(
  { length: 30 },
  (_, i) =>
    `Requirement ${String(i + 1).padStart(2, "0")}: you will ${["build reports", "clean data", "meet clients", "review code", "plan sprints"][i % 5]} with team ${i + 1}.`,
);

/** The sample posting padded to exactly 20,000 characters (the schema bound), quotes spread through it. */
function longPosting(): string {
  const filler =
    "The team works across offices and values careful, well documented analysis. ";
  const parts = [SAMPLE_POSTING];
  for (const q of LONG_POSTING_QUOTES) parts.push(filler.repeat(8), q);
  let text = parts.join(" ");
  while (text.length < 20_000) text += filler;
  return text.slice(0, 20_000);
}
export const LONG_POSTING = longPosting();

/** The U1-PERF-3 volumes: one heavy job-search season. */
export const SEASON = {
  applications: 500,
  statusChangesPerApplication: 5,
  jobs: 300,
  answers: 1000,
  profileRecords: 200,
  rules: 200, // U4-PERF-1 (U4 NFR Requirements Q1 A): up to 200 rules, one enabled per control
  runs: 1000,
  fieldsPerRun: 30,
  processedMessages: 2000, // U5-SCALE-1
  pendingProposals: 100, // U5-SCALE-1, all open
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
  | "profile_records"
  | "questionnaire"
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
    profile_records: 0,
    questionnaire: 0,
    rules: 0,
    runs: 0,
    run_pages: 0,
    run_fields: 0,
  };
  withWrite(db, () => {
    for (let i = 0; i < SEASON.jobs; i += 1) {
      const job = {
        ...t.jobs,
        id: i === 0 ? SAMPLE_IDS.job : newId("job"),
        link: null,
        link_key: null,
        ...(i === 0 ? { posting_text: LONG_POSTING } : {}),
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
        id: i === 0 ? SAMPLE_IDS.application : newId("application"),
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
          ...(i === 0
            ? {
                from_status: k === 0 ? null : app.status,
                to_status: app.status,
              }
            : {}),
          message_id: null,
          changed_at: ts,
          undone_at: null,
        });
        counts.status_changes += 1;
      }
    }
    insert(db, "processed_messages", {
      message_id: SAMPLE_MESSAGE_ID,
      processed_at: ts,
      outcome: "pending",
    });
    insert(db, "pending_updates", {
      id: SAMPLE_IDS.proposal,
      application_id: SAMPLE_IDS.application,
      new_status: "interview_invited",
      evidence: "We would like to invite you to an interview.",
      source: { kind: "message", messageId: SAMPLE_MESSAGE_ID },
      confidence: "low",
      created_at: ts,
      decision: null,
      resolved_at: null,
    });
    // U5-SCALE-1: the rest of the processed messages and open proposals, on other applications.
    const appIds = all(db, "applications").map((a) => a.id);
    for (let i = 1; i < SEASON.processedMessages; i += 1)
      insert(db, "processed_messages", {
        message_id: `seed-${i}@mail.example`,
        processed_at: ts,
        outcome: i < SEASON.pendingProposals ? "pending" : "applied",
      });
    for (let i = 1; i < SEASON.pendingProposals; i += 1)
      insert(db, "pending_updates", {
        id: newId("proposal"),
        application_id: appIds[i] ?? SAMPLE_IDS.application,
        new_status: "interview_invited",
        evidence: "We would like to invite you to an interview.",
        source: { kind: "message", messageId: `seed-${i}@mail.example` },
        confidence: "low",
        created_at: ts,
        decision: null,
        resolved_at: null,
      });
    for (let i = 0; i < SEASON.answers; i += 1) {
      const text = ANSWER_TEXTS[i % ANSWER_TEXTS.length] ?? "Yes.";
      const company = COMPANIES[i % COMPANIES.length] ?? "Acme";
      insert(db, "answers", {
        id: newId("answer"),
        question: QUESTIONS[i % QUESTIONS.length] ?? "Why us?",
        text,
        ...(i % 3 === 0
          ? { scope_kind: "general" as const, scope_value: null }
          : { scope_kind: "company" as const, scope_value: company }),
        word_count: countWords(text),
        saved_at: ts,
      });
      counts.answers += 1;
    }
    for (let i = 0; i < SEASON.profileRecords; i += 1) {
      const section =
        i === 0 ? "contact" : i % 2 === 0 ? "education" : "experience";
      const fields: Record<string, string> =
        section === "contact"
          ? {
              first_name: "Alex",
              last_name: "Rivera",
              email: "alex@example.com",
            }
          : section === "education"
            ? {
                school: `Example University ${i}`,
                degree: "BS",
                start_date: "2020-08",
              }
            : {
                company: `Example Company ${i}`,
                title: "Analyst",
                start_date: "2023-06",
              };
      insert(db, "profile_records", {
        id: newId("record"),
        section,
        fields,
        confirmed: i % 4 === 0 ? 1 : 0,
        dedupe_key: dedupeKey(section, fields),
        created_at: ts,
        updated_at: ts,
      });
      counts.profile_records += 1;
    }
    insert(db, "questionnaire", {
      id: 1,
      data: {
        roles: ["Data analyst"],
        industries: ["Technology"],
        locations: ["New York"],
        arrangements: ["hybrid"],
        minPay: 80000,
        mustHaves: ["Visa sponsorship"],
        niceToHaves: ["Mentoring"],
        weights: { skills: 0.5, interest: 0.3, niceToHaves: 0.2 },
        noResponseDays: 21,
      },
      saved_at: ts,
    });
    counts.questionnaire += 1;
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
