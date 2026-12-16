// U5 step 11, through the tools: properties P-U5-6, P-U5-7, P-U5-8 and P-U5-13; all-or-nothing
// writes (U5-REL-1); collisions another session committed first (U5-CONC-2); result sizes
// (U5-SCALE-2); and a pasted message's text in neither the database nor the log (U5-SEC-4).
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import type { Status } from "../../src/types.js";
import { close, count, insert, open, withWrite } from "../../src/db.js";
import { identityKey } from "../../src/core/linkKey.js";
import { isLater, isOpen } from "../../src/core/tracker.js";
import { newId, toTimestamp } from "../../src/core/schema.js";
import { seedSeason } from "../helpers/seed.js";
import { PROPERTY_TIMEOUT_MS, checkAsync } from "../pbt.js";
import { harness, QUESTIONNAIRE, START, type Harness } from "./harness.js";

let h: Harness | undefined;
afterEach(() => {
  h?.end();
  h = undefined;
});
const fresh = (options: { file?: boolean } = {}) => {
  h?.end();
  h = harness(options);
  return h;
};

const STATUSES: Status[] = [
  "ranked",
  "in_progress",
  "submitted",
  "interview_invited",
  "interview_scheduled",
  "offer",
  "rejected",
];
const statusArb = fc.constantFrom(...STATUSES);

/** Applications at given companies and statuses, written directly with their first entry. */
function seedApps(
  t: Harness,
  specs: readonly { company: string; status: Status; edited: boolean }[],
): string[] {
  return withWrite(t.db, () =>
    specs.map((s) => {
      const id = newId("application");
      const at = toTimestamp(t.now);
      insert(t.db, "applications", {
        id,
        company: s.company,
        role: "Analyst",
        link: null,
        link_key: null,
        job_id: null,
        applied_at: null,
        status: s.status,
        student_edited_at: s.edited ? at : null,
        created_at: at,
        updated_at: at,
      });
      insert(t.db, "status_changes", {
        id: newId("change"),
        application_id: id,
        from_status: null,
        to_status: s.status,
        actor: "student",
        source_kind: "student",
        message_id: null,
        evidence: null,
        changed_at: at,
        undone_at: null,
      });
      return id;
    }),
  );
}

const appSpecArb = fc.record({
  company: fc.constantFrom("Acme", "ACME, Inc", "Initech", "Globex"),
  status: statusArb,
  edited: fc.boolean(),
});
const proposalArb = (n: number) =>
  fc.record({
    target: fc.nat(n - 1),
    also: fc.subarray([...Array(n).keys()], { maxLength: Math.min(2, n) }),
    newStatus: statusArb,
    confidence: fc.constantFrom("high", "low"),
    sameId: fc.boolean(),
  });

describe("P-U5-6: message proposals never break the tracker's rules", () => {
  it(
    "after any sequence, no application moved back, to Submitted, out of a final status, by a doubtful or contested message, or after a student edit",
    async () => {
      await checkAsync(
        fc.asyncProperty(
          fc.array(appSpecArb, { minLength: 1, maxLength: 4 }).chain((apps) =>
            fc.tuple(
              fc.constant(apps),
              fc.array(proposalArb(apps.length), {
                minLength: 1,
                maxLength: 8,
              }),
            ),
          ),
          async ([specs, proposals]) => {
            const t = fresh();
            const ids = seedApps(t, specs);
            let last = "first";
            for (const p of proposals) {
              const before = new Map(
                t.rows("applications").map((a) => [a.id, a]),
              );
              const target = before.get(ids[p.target]!)!;
              const also = p.also
                .map((i) => ids[i]!)
                .filter((id) => id !== target.id);
              if (!p.sameId) last = newId("change");
              const out = await t.call("update_status", {
                applicationId: target.id,
                newStatus: p.newStatus,
                evidence: "An outcome sentence.",
                source: { kind: "message", messageId: `<${last}@m>` },
                confidence: p.confidence,
                ...(also.length > 0 ? { alsoMatches: also } : {}),
              });
              const after = new Map(
                t.rows("applications").map((a) => [a.id, a]),
              );
              const changed = [...after.values()].filter(
                (a) => a.status !== before.get(a.id)!.status,
              );
              if (out.ok && out.data.outcome === "applied") {
                const company = identityKey(target.company);
                const candidates = new Set([
                  target.id,
                  ...also,
                  ...[...before.values()]
                    .filter(
                      (a) =>
                        isOpen(a.status) && identityKey(a.company) === company,
                    )
                    .map((a) => a.id),
                ]);
                expect(candidates.size).toBe(1);
                expect(p.confidence).toBe("high");
                expect(p.newStatus).not.toBe("submitted");
                expect(["ranked", "offer", "rejected"]).not.toContain(
                  target.status,
                );
                expect(isLater(p.newStatus, target.status)).toBe(true);
                expect(target.student_edited_at).toBeNull();
                expect(changed.map((a) => a.id)).toEqual([target.id]);
              } else {
                expect(changed).toEqual([]);
              }
              t.tick();
            }
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("P-U5-7: the same message twice", () => {
  it(
    "the second call is DUPLICATE_IGNORED and the database is unchanged",
    async () => {
      await checkAsync(
        fc.asyncProperty(
          fc.array(appSpecArb, { minLength: 1, maxLength: 3 }),
          proposalArb(1),
          fc.oneof(
            fc
              .stringMatching(/^[\x21-\x7e]{1,40}$/)
              .map((id) => ({ messageId: id })),
            fc
              .string({ minLength: 1, maxLength: 200 })
              .filter((s) => s.trim() !== "")
              .map((text) => ({ messageText: text })),
          ),
          async (specs, p, id) => {
            const t = fresh();
            const [target] = seedApps(t, specs);
            const input = {
              applicationId: target,
              newStatus: p.newStatus,
              evidence: "An outcome sentence.",
              source: { kind: "message", ...id },
              confidence: p.confidence,
            };
            await t.call("update_status", input);
            const before = t.snapshot();
            t.tick();
            const again = await t.call("update_status", input);
            expect(again.code).toBe("DUPLICATE_IGNORED");
            expect(t.snapshot()).toBe(before);
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("P-U5-8: undo restores the status and the date applied", () => {
  it(
    "an applied change followed by undo_last_change restores what was there",
    async () => {
      await checkAsync(
        fc.asyncProperty(
          statusArb.filter((s) => s !== "ranked"),
          fc.constantFrom("student", "submission", "message"),
          statusArb,
          async (start, kind, next) => {
            const t = fresh();
            const [id] = seedApps(t, [
              { company: "Acme", status: start, edited: false },
            ]);
            t.tick();
            const before = t.rows("applications")[0]!;
            const out =
              kind === "submission"
                ? await t.call("confirm_submission", {
                    applicationId: id,
                    date: "2026-12-15",
                  })
                : await t.call("update_status", {
                    applicationId: id,
                    newStatus: next,
                    evidence: "Words.",
                    source:
                      kind === "student"
                        ? { kind: "student" }
                        : { kind: "message", messageId: "<m@x>" },
                    confidence: "high",
                  });
            const moved = t.rows("applications")[0]!.status !== before.status;
            t.tick();
            const undo = await t.call("undo_last_change", {
              applicationId: id,
            });
            if (!moved) {
              expect(undo.code).toBe("STATUS_TRANSITION_INVALID");
              return;
            }
            expect(out.ok).toBe(true);
            expect(undo).toEqual({ ok: true, data: { status: before.status } });
            expect(t.rows("applications")[0]).toMatchObject({
              status: before.status,
              applied_at: before.applied_at,
            });
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("P-U5-13 and U5-SEC-4: no text from the input in the log", () => {
  const marked = fc
    .stringMatching(/^[A-Za-z][A-Za-z .,'-]{5,40}$/)
    .map((s) => `Qz${s}`);
  it(
    "no company, role, link, evidence, quote or posting text reaches a log line",
    async () => {
      await checkAsync(
        fc.asyncProperty(
          fc.record({
            company: marked,
            role: marked,
            // Marked like the texts, so a short path cannot match words of the log line itself.
            path: fc.stringMatching(/^[a-z]{4,12}$/).map((p) => `qz${p}`),
            evidence: marked,
            posting: marked,
          }),
          async (v) => {
            const t = fresh();
            const link = `https://jobs.example.com/${v.path}qz`;
            const texts = [
              v.company,
              v.role,
              link,
              v.evidence,
              v.posting,
              v.path,
            ];
            await t.call("save_questionnaire", {
              ...QUESTIONNAIRE,
              mustHaves: [],
              niceToHaves: [],
            });
            const app = (
              await t.call("log_application", {
                company: v.company,
                role: v.role,
                link,
              })
            ).data.applicationId as string;
            await t.call("update_status", {
              applicationId: app,
              newStatus: "interview_invited",
              evidence: v.evidence,
              source: { kind: "message", messageText: v.posting },
              confidence: "low",
            });
            await t.call("list_pending_updates", {});
            await t.call("list_applications", { applicationId: app });
            const posting = `${v.posting} ${v.evidence}`;
            const job = (
              await t.call("save_job", {
                company: v.company,
                role: v.role,
                link,
                postingText: posting,
              })
            ).data.jobId as string;
            const scored = await t.call("score_job", {
              jobId: job,
              facts: {
                location: v.company,
                arrangement: "onsite",
                payMax: null,
                mustHaves: [],
              },
              skills: { score: 50, evidence: [v.evidence] },
              interest: { score: 50, evidence: [v.posting] },
              niceToHaves: { score: 0, evidence: [] },
            });
            expect(scored.code ?? "ok").toMatch(/ok|EVIDENCE_MISSING/);
            await t.call("compare_jobs", { jobIds: [job] });
            for (const line of t.lines)
              for (const text of texts) expect(line).not.toContain(text);
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it("keeps a pasted message's text out of the database and the log (BR-TPV-2)", async () => {
    const t = fresh();
    const [id] = seedApps(t, [
      { company: "Acme", status: "submitted", edited: false },
    ]);
    const text =
      "Hello Maya, thank you for applying to Acme. We would like to invite you to an interview next Tuesday.";
    for (const confidence of ["high", "low"]) {
      await t.call("update_status", {
        applicationId: id,
        newStatus: "interview_invited",
        evidence: "We would like to invite you to an interview",
        source: { kind: "message", messageText: `${text} ${confidence}` },
        confidence,
      });
    }
    const all = `${t.snapshot()}\n${t.lines.join("\n")}`;
    expect(all).not.toContain("Hello Maya");
    expect(all).not.toContain("next Tuesday");
  });
});

describe("U5-REL-1: a failure inside the transaction leaves the database unchanged", () => {
  const failOn = (t: Harness, when: string) =>
    t.db.raw.exec(
      `CREATE TEMP TRIGGER fail_u5 ${when} BEGIN SELECT RAISE(ABORT, 'test'); END`,
    );

  it.each([
    [
      "update_status (pending, second proposal)",
      "BEFORE INSERT ON pending_updates WHEN (SELECT COUNT(*) FROM pending_updates) >= 1",
      "update_status",
      (ids: string[]) => ({
        applicationId: ids[0],
        newStatus: "interview_invited",
        evidence: "x",
        source: { kind: "message", messageId: "<m@x>" },
        confidence: "high",
        alsoMatches: [ids[1]],
      }),
    ],
    [
      "update_status (applied, status write)",
      "BEFORE UPDATE ON applications",
      "update_status",
      (ids: string[]) => ({
        applicationId: ids[2],
        newStatus: "interview_invited",
        evidence: "x",
        source: { kind: "message", messageId: "<m@x>" },
        confidence: "high",
      }),
    ],
    [
      "log_application (first entry)",
      "BEFORE INSERT ON status_changes",
      "log_application",
      () => ({ company: "New", role: "Role" }),
    ],
    [
      "confirm_submission",
      "BEFORE INSERT ON status_changes",
      "confirm_submission",
      (ids: string[]) => ({ applicationId: ids[3], date: "2026-12-15" }),
    ],
    [
      "undo_last_change",
      "BEFORE UPDATE ON applications",
      "undo_last_change",
      (ids: string[]) => ({ applicationId: ids[4] }),
    ],
  ])("%s", async (_name, trigger, tool, args) => {
    const t = fresh();
    const ids = seedApps(t, [
      { company: "Acme", status: "submitted", edited: false },
      { company: "Initech", status: "submitted", edited: false },
      { company: "Globex", status: "submitted", edited: false },
      { company: "Hooli", status: "in_progress", edited: false },
      { company: "Umbrella", status: "in_progress", edited: false },
    ]);
    t.tick();
    await t.call("confirm_submission", {
      applicationId: ids[4],
      date: "2026-12-14",
    });
    const before = t.snapshot();
    failOn(t, trigger);
    expect(await t.call(tool, args(ids))).toMatchObject({
      ok: false,
      code: "INTERNAL_ERROR",
    });
    t.db.raw.exec("DROP TRIGGER fail_u5");
    expect(t.snapshot()).toBe(before);
  });

  it("resolve_pending_update keeps the proposal and its group open", async () => {
    const t = fresh();
    const ids = seedApps(t, [
      { company: "Acme", status: "submitted", edited: false },
      { company: "Acme", status: "submitted", edited: false },
    ]);
    const out = await t.call("update_status", {
      applicationId: ids[0],
      newStatus: "interview_invited",
      evidence: "x",
      source: { kind: "message", messageId: "<g@x>" },
      confidence: "high",
    });
    const before = t.snapshot();
    failOn(t, "BEFORE INSERT ON status_changes");
    expect(
      await t.call("resolve_pending_update", {
        proposalId: out.data.pendingIds[0],
        decision: "approve",
      }),
    ).toMatchObject({ code: "INTERNAL_ERROR" });
    t.db.raw.exec("DROP TRIGGER fail_u5");
    expect(t.snapshot()).toBe(before);
  });

  it("score_job saves neither the ranking nor the Ranked entry", async () => {
    const t = fresh();
    await t.call("save_questionnaire", {
      ...QUESTIONNAIRE,
      mustHaves: [],
      niceToHaves: [],
    });
    const job = (
      await t.call("save_job", {
        company: "Acme",
        role: "Analyst",
        postingText: "SQL daily.",
      })
    ).data.jobId as string;
    const before = t.snapshot();
    failOn(t, "BEFORE INSERT ON applications");
    expect(
      await t.call("score_job", {
        jobId: job,
        facts: {
          location: null,
          arrangement: "remote",
          payMax: 90000,
          mustHaves: [],
        },
        skills: { score: 50, evidence: ["SQL"] },
        interest: { score: 50, evidence: ["daily"] },
        niceToHaves: { score: 0, evidence: [] },
      }),
    ).toMatchObject({ code: "INTERNAL_ERROR" });
    t.db.raw.exec("DROP TRIGGER fail_u5");
    expect(t.snapshot()).toBe(before);
  });
});

describe("U5-CONC-2: a row another session committed first gives the designed outcome", () => {
  it("a processed message, an existing link and an existing Ranked entry", async () => {
    const t = fresh({ file: true });
    const other = open(t.db.path!);
    try {
      const [app] = seedApps(t, [
        { company: "Acme", status: "submitted", edited: false },
      ]);
      withWrite(other, () =>
        insert(other, "processed_messages", {
          message_id: "first@mail.example",
          processed_at: toTimestamp(START),
          outcome: "pending",
        }),
      );
      expect(
        await t.call("update_status", {
          applicationId: app,
          newStatus: "interview_invited",
          evidence: "x",
          source: { kind: "message", messageId: "<first@mail.example>" },
          confidence: "high",
        }),
      ).toMatchObject({ ok: false, code: "DUPLICATE_IGNORED" });

      const linked = newId("application");
      withWrite(other, () =>
        insert(other, "applications", {
          id: linked,
          company: "Initech",
          role: "Analyst",
          link: "https://jobs.example.com/1",
          link_key: "jobs.example.com/1",
          job_id: null,
          applied_at: null,
          status: "in_progress",
          student_edited_at: null,
          created_at: toTimestamp(START),
          updated_at: toTimestamp(START),
        }),
      );
      expect(
        (
          await t.call("log_application", {
            company: "Initech",
            role: "Analyst",
            link: "https://jobs.example.com/1/",
          })
        ).data,
      ).toEqual({ applicationId: linked, created: false });

      await t.call("save_questionnaire", {
        ...QUESTIONNAIRE,
        mustHaves: [],
        niceToHaves: [],
      });
      const job = (
        await t.call("save_job", {
          company: "Hooli",
          role: "Analyst",
          postingText: "SQL daily.",
        })
      ).data.jobId as string;
      withWrite(other, () =>
        other.raw
          .prepare('UPDATE "applications" SET "job_id" = ? WHERE "id" = ?')
          .run(job, app!),
      );
      expect(
        (
          await t.call("score_job", {
            jobId: job,
            facts: {
              location: null,
              arrangement: "remote",
              payMax: 90000,
              mustHaves: [],
            },
            skills: { score: 50, evidence: ["SQL"] },
            interest: { score: 50, evidence: ["daily"] },
            niceToHaves: { score: 0, evidence: [] },
          })
        ).ok,
      ).toBe(true);
      expect(count(t.db, "applications")).toBe(2);
    } finally {
      close(other);
    }
  });
});

describe("U5-SCALE-2: result sizes", () => {
  const size = (out: unknown) => Buffer.byteLength(JSON.stringify(out), "utf8");

  it("each listing result stays under 100 KB on the season data", async () => {
    const t = fresh();
    seedSeason(t.db, START);
    const jobs = t
      .rows("jobs")
      .slice(0, 20)
      .map((j) => j.id);
    const app = t.rows("applications")[0]!.id;
    const results = {
      table: await t.call("list_applications", {}),
      one: await t.call("list_applications", { applicationId: app }),
      pending: await t.call("list_pending_updates", {}),
      compare: await t.call("compare_jobs", { jobIds: jobs }),
    };
    for (const [name, out] of Object.entries(results)) {
      expect(out.ok, name).toBe(true);
      expect(size(out), name).toBeLessThan(100 * 1024);
    }
    expect(results.table.data.applications).toHaveLength(200);
    expect(results.table.data.total).toBe(500);
    expect(results.compare.data.jobs).toHaveLength(20);
  });

  it("each listing result stays under 1 MB with every text at its bound", async () => {
    const t = fresh();
    const at = toTimestamp(START);
    const long = (c: string, n: number) => c.repeat(n);
    const ids: string[] = [];
    const jobIds: string[] = [];
    withWrite(t.db, () => {
      for (let i = 0; i < 201; i++) {
        const id = newId("application");
        ids.push(id);
        const link = `https://jobs.example.com/${String(i).padStart(4, "0")}${long("p", 2048 - 30)}`;
        insert(t.db, "applications", {
          id,
          company: long("C", 200),
          role: long("R", 200),
          link,
          link_key: `${i}`,
          job_id: null,
          applied_at: "2026-12-01",
          status: "submitted",
          student_edited_at: null,
          created_at: at,
          updated_at: at,
        });
      }
      insert(t.db, "processed_messages", {
        message_id: long("m", 256),
        processed_at: at,
        outcome: "pending",
      });
      for (let i = 0; i < 101; i++) {
        insert(t.db, "status_changes", {
          id: newId("change"),
          application_id: ids[0]!,
          from_status: "submitted",
          to_status: "interview_invited",
          actor: "auto",
          source_kind: "message",
          message_id: long("m", 256),
          evidence: long("e", 500),
          changed_at: at,
          undone_at: null,
        });
        insert(t.db, "pending_updates", {
          id: newId("proposal"),
          application_id: ids[i]!,
          new_status: "interview_invited",
          evidence: long("e", 500),
          source: {
            kind: "message",
            messageId: long("m", 256),
            sentOn: "2026-12-01",
          },
          confidence: "low",
          created_at: at,
          decision: null,
          resolved_at: null,
        });
      }
      for (let i = 0; i < 20; i++) {
        const id = newId("job");
        jobIds.push(id);
        insert(t.db, "jobs", {
          id,
          company: long("C", 200),
          role: long("R", 200),
          link: `https://jobs.example.com/${i}${long("p", 2000)}`,
          link_key: `job${i}`,
          posting_text: long("t", 20_000),
          saved_at: at,
        });
        const judgement = {
          score: 50,
          evidence: Array(10).fill(long("q", 500)),
        };
        insert(t.db, "rankings", {
          id: newId("ranking"),
          job_id: id,
          score: 35,
          deal_breakers: Array(20).fill(long("d", 300)),
          unknowns: Array(20).fill(long("u", 300)),
          facts: {
            location: null,
            arrangement: null,
            payMax: null,
            mustHaves: [],
          },
          judgements: {
            skills: judgement,
            interest: judgement,
            niceToHaves: judgement,
          },
          weights: { skills: 0.5, interest: 0.3, niceToHaves: 0.2 },
          ranked_at: at,
        });
      }
    });
    const results = {
      table: await t.call("list_applications", {}),
      one: await t.call("list_applications", { applicationId: ids[0] }),
      pending: await t.call("list_pending_updates", {}),
      compare: await t.call("compare_jobs", { jobIds }),
    };
    for (const [name, out] of Object.entries(results)) {
      expect(out.ok, `${name} ${JSON.stringify(out).slice(0, 200)}`).toBe(true);
      expect(size(out), name).toBeLessThan(1024 * 1024);
    }
    expect(results.table.data).toMatchObject({ total: 201 });
    expect(results.table.data.applications).toHaveLength(200);
    expect(results.one.data.applications[0].timeline).toHaveLength(100);
    expect(results.pending.data).toMatchObject({ total: 101 });
    expect(results.pending.data.proposals).toHaveLength(100);
  });
});
