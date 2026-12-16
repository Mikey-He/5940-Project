// U5 step 11: the tracker tools through U1's tool layer (validation, envelope, log), one test or
// more per rule of the functional design: BR-IDN, BR-TRN, BR-AUTO, BR-STU, BR-SUB, BR-PND, BR-UND,
// BR-NR, BR-CSV (the file side is in export.test.ts), BR-SCR-5, BR-TPV.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { trackerCsv } from "../../src/core/csv.js";
import { exportMessages } from "../../src/files.js";
import { u5Messages } from "../../src/tools/u5.js";
import { insert, withWrite } from "../../src/db.js";
import { newId, toTimestamp } from "../../src/core/schema.js";
import { countsOf, harness, QUESTIONNAIRE, type Harness } from "./harness.js";
import { parseCsv } from "./csvParse.js";

let h: Harness;
beforeEach(() => {
  h = harness();
});
afterEach(() => h.end());

const LINK = "https://careers.example.com/acme/101";
async function logApp(
  company = "Acme",
  role = "Data Analyst",
  link?: string,
): Promise<string> {
  const out = await h.call("log_application", {
    company,
    role,
    ...(link === undefined ? {} : { link }),
  });
  expect(out.ok, JSON.stringify(out)).toBe(true);
  h.tick();
  return out.data.applicationId as string;
}
const app = (id: string) => h.rows("applications").find((a) => a.id === id)!;
const changes = (id: string) =>
  h.rows("status_changes").filter((c) => c.application_id === id);
const message = (
  applicationId: string,
  newStatus: string,
  extra: Record<string, unknown> = {},
) => ({
  applicationId,
  newStatus,
  evidence: "We would like to invite you to an interview.",
  source: { kind: "message", messageId: `<${newId("change")}@mail.example>` },
  confidence: "high",
  ...extra,
});
const student = (applicationId: string, newStatus: string) => ({
  applicationId,
  newStatus,
  evidence: "Acme invited me to interview.",
  source: { kind: "student" },
  confidence: "high",
});
async function submit(id: string, date = "2026-12-10"): Promise<void> {
  const out = await h.call("confirm_submission", { applicationId: id, date });
  expect(out.ok, JSON.stringify(out)).toBe(true);
  h.tick();
}

describe("log_application (BR-IDN-2, BR-IDN-4, DE 3)", () => {
  it("creates an application at In progress with its first entry", async () => {
    const out = await h.call("log_application", {
      company: "Acme",
      role: "Data Analyst",
      link: LINK,
    });
    expect(out).toMatchObject({ ok: true, data: { created: true } });
    const a = app(out.data.applicationId);
    expect(a).toMatchObject({
      status: "in_progress",
      link: LINK,
      link_key: "careers.example.com/acme/101",
      job_id: null,
      applied_at: null,
      student_edited_at: null,
    });
    expect(changes(a.id)).toEqual([
      expect.objectContaining({
        from_status: null,
        to_status: "in_progress",
        actor: "student",
        source_kind: "student",
        message_id: null,
        evidence: null,
      }),
    ]);
    expect(countsOf(h, "log_application")).toEqual({ created: 1 });
  });

  it("updates the application with the same link key, keeping one entry", async () => {
    const id = await logApp("Acme", "Data Analyst", LINK);
    const out = await h.call("log_application", {
      company: "Acme Corp",
      role: "Data Analyst II",
      link: "http://www.careers.example.com/acme/101/?utm_source=mail#apply",
    });
    expect(out).toEqual({
      ok: true,
      data: { applicationId: id, created: false },
    });
    expect(app(id)).toMatchObject({
      company: "Acme Corp",
      role: "Data Analyst II",
    });
    expect(h.rows("applications")).toHaveLength(1);
    expect(changes(id)).toHaveLength(1);
    expect(countsOf(h, "log_application")).toEqual({ created: 0 });
  });

  it("matches an entry without a link by company and role, ignoring case and punctuation", async () => {
    const id = await logApp("Globex, Inc.", "Data Analyst");
    const out = await h.call("log_application", {
      company: "globex inc",
      role: "data  analyst",
    });
    expect(out.data).toEqual({ applicationId: id, created: false });
  });

  it("never merges an entry with a link and one without, nor two different links", async () => {
    const a = await logApp("Acme", "Data Analyst");
    const b = await logApp("Acme", "Data Analyst", LINK);
    const c = await logApp("Acme", "Data Analyst", `${LINK}?gh_jid=2`);
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it("refuses a link that belongs to another application, changing nothing", async () => {
    await logApp("Acme", "Data Analyst", LINK);
    const job = (
      await h.call("save_job", {
        company: "Initech",
        role: "Analyst",
        postingText: "Initech is hiring.",
      })
    ).data.jobId as string;
    const linked = (
      await h.call("log_application", {
        company: "Initech",
        role: "Analyst",
        jobId: job,
      })
    ).data.applicationId as string;
    const before = h.snapshot();
    const out = await h.call("log_application", {
      company: "Initech",
      role: "Analyst",
      link: LINK,
      jobId: job,
    });
    expect(out).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      message: u5Messages.linkTaken,
    });
    expect(h.snapshot()).toBe(before);
    expect(app(linked).link).toBeNull();
  });

  it("is NOT_FOUND for an unknown job", async () => {
    const out = await h.call("log_application", {
      company: "Acme",
      role: "Analyst",
      jobId: newId("job"),
    });
    expect(out).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: u5Messages.noJob("jobId"),
    });
  });
});

describe("confirm_submission (BR-SUB-1)", () => {
  it("moves In progress to Submitted with the date applied", async () => {
    const id = await logApp();
    const out = await h.call("confirm_submission", {
      applicationId: id,
      date: "2026-12-15",
    });
    expect(out).toEqual({ ok: true, data: { status: "submitted" } });
    expect(app(id)).toMatchObject({
      status: "submitted",
      applied_at: "2026-12-15",
      student_edited_at: null,
    });
    expect(changes(id).at(-1)).toMatchObject({
      from_status: "in_progress",
      to_status: "submitted",
      actor: "student",
      source_kind: "student",
    });
  });

  it("only sets the date when the application is already further on", async () => {
    const id = await logApp();
    await submit(id);
    await h.call("update_status", student(id, "interview_invited"));
    const n = changes(id).length;
    const out = await h.call("confirm_submission", {
      applicationId: id,
      date: "2026-12-01",
    });
    expect(out).toEqual({ ok: true, data: { status: "interview_invited" } });
    expect(app(id).applied_at).toBe("2026-12-01");
    expect(changes(id)).toHaveLength(n);
  });

  it("allows tomorrow (UTC) and refuses a later date", async () => {
    const id = await logApp();
    expect(
      await h.call("confirm_submission", {
        applicationId: id,
        date: "2026-12-18",
      }),
    ).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      message: u5Messages.futureDate,
    });
    expect(
      (
        await h.call("confirm_submission", {
          applicationId: id,
          date: "2026-12-17",
        })
      ).ok,
    ).toBe(true);
  });

  it("is NOT_FOUND for an unknown application", async () => {
    expect(
      await h.call("confirm_submission", {
        applicationId: newId("application"),
        date: "2026-12-15",
      }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

describe("update_status from the student (BR-STU-1, BR-TRN-2 to 4)", () => {
  it("applies at once, in any direction, sets student_edited_at and is not a processed message", async () => {
    const id = await logApp();
    await submit(id);
    const out = await h.call(
      "update_status",
      student(id, "interview_scheduled"),
    );
    expect(out).toMatchObject({ ok: true, data: { outcome: "applied" } });
    expect(changes(id).at(-1)).toMatchObject({
      id: out.data.undoId,
      to_status: "interview_scheduled",
      actor: "student",
      source_kind: "student",
      evidence: "Acme invited me to interview.",
    });
    expect(app(id).student_edited_at).toBe(toTimestamp(h.now));
    h.tick();
    expect(
      (await h.call("update_status", student(id, "in_progress"))).data.outcome,
    ).toBe("applied");
    expect(h.rows("processed_messages")).toEqual([]);
    expect(countsOf(h, "update_status")).toEqual({ applied: 1 });
  });

  it("refuses Submitted and changes nothing for the same status", async () => {
    const id = await logApp();
    expect(await h.call("update_status", student(id, "submitted"))).toEqual({
      ok: false,
      code: "STATUS_TRANSITION_INVALID",
      message: u5Messages.submittedByStudent,
    });
    expect(await h.call("update_status", student(id, "in_progress"))).toEqual({
      ok: true,
      data: { outcome: "no_change" },
    });
    expect(changes(id)).toHaveLength(1);
  });

  it("refuses alsoMatches with the student as source", async () => {
    const id = await logApp();
    const other = await logApp("Other", "Role");
    expect(
      await h.call("update_status", {
        ...student(id, "interview_invited"),
        alsoMatches: [other],
      }),
    ).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });
});

describe("update_status from a message (BR-AUTO-1 to BR-AUTO-8)", () => {
  it("applies a clear forward move with one candidate as an automatic update", async () => {
    const id = await logApp();
    await submit(id);
    const input = message(id, "interview_invited", {
      source: { kind: "message", messageId: "<abc@mail.example>" },
    });
    const out = await h.call("update_status", input);
    expect(out).toMatchObject({ ok: true, data: { outcome: "applied" } });
    expect(changes(id).at(-1)).toMatchObject({
      id: out.data.undoId,
      from_status: "submitted",
      to_status: "interview_invited",
      actor: "auto",
      source_kind: "message",
      message_id: "abc@mail.example",
    });
    expect(app(id).student_edited_at).toBeNull();
    expect(h.rows("processed_messages")).toEqual([
      expect.objectContaining({
        message_id: "abc@mail.example",
        outcome: "applied",
      }),
    ]);
    expect(countsOf(h, "update_status")).toEqual({ applied: 1, candidates: 1 });
  });

  it("ignores the same message again, with or without the angle brackets, changing nothing", async () => {
    const id = await logApp();
    await submit(id);
    await h.call(
      "update_status",
      message(id, "interview_invited", {
        source: { kind: "message", messageId: "<abc@mail.example>" },
      }),
    );
    const before = h.snapshot();
    const again = await h.call(
      "update_status",
      message(id, "rejected", {
        source: { kind: "message", messageId: "abc@mail.example" },
      }),
    );
    expect(again).toEqual({
      ok: false,
      code: "DUPLICATE_IGNORED",
      message: u5Messages.duplicate,
    });
    expect(h.snapshot()).toBe(before);
  });

  it("gives a pasted text one ID across case and spacing changes", async () => {
    const id = await logApp();
    await submit(id);
    const text = "Dear Maya,\nWe would like to invite you to an interview.";
    await h.call(
      "update_status",
      message(id, "interview_invited", {
        source: { kind: "message", messageId: undefined, messageText: text },
      }),
    );
    const again = await h.call(
      "update_status",
      message(id, "interview_invited", {
        source: {
          kind: "message",
          messageText: `  DEAR maya,\u00a0 we would like to invite you to an interview. `,
        },
      }),
    );
    expect(again.code).toBe("DUPLICATE_IGNORED");
    expect(h.rows("processed_messages")[0]?.message_id).toMatch(
      /^txt-[0-9a-f]{64}$/,
    );
  });

  it.each([
    ["low confidence", "interview_invited", { confidence: "low" }, true],
    ["a proposal to Submitted", "submitted", {}, false],
    ["a backward move", "in_progress", {}, true],
  ])("sends %s to review", async (_name, newStatus, extra, submitted) => {
    const id = await logApp();
    if (submitted) await submit(id);
    const before = app(id).status;
    const out = await h.call("update_status", message(id, newStatus, extra));
    expect(out).toMatchObject({ ok: true, data: { outcome: "pending" } });
    expect(out.data.pendingIds).toHaveLength(1);
    expect(app(id).status).toBe(before);
    expect(h.rows("processed_messages")[0]?.outcome).toBe("pending");
  });

  it.each(["ranked", "offer", "rejected"])(
    "never applies a message to a %s application",
    async (status) => {
      const id = await logApp();
      withWrite(h.db, () =>
        h.db.raw
          .prepare('UPDATE "applications" SET "status" = ? WHERE "id" = ?')
          .run(status, id),
      );
      const out = await h.call(
        "update_status",
        message(
          id,
          status === "ranked" ? "interview_invited" : "interview_scheduled",
        ),
      );
      expect(out.data.outcome).toBe("pending");
      expect(app(id).status).toBe(status);
    },
  );

  it("sends a message to review after the student's own edit (Q7 A)", async () => {
    const id = await logApp();
    await submit(id);
    await h.call("update_status", student(id, "interview_invited"));
    h.tick();
    const out = await h.call(
      "update_status",
      message(id, "interview_scheduled"),
    );
    expect(out.data.outcome).toBe("pending");
  });

  it("makes one proposal per candidate: other open applications at the same company and alsoMatches", async () => {
    const id = await logApp("Acme", "Data Analyst");
    const same = await logApp("ACME", "Data Engineer");
    const other = await logApp("Initech", "Analyst");
    const closed = await logApp("Acme", "Intern");
    withWrite(h.db, () =>
      h.db.raw
        .prepare(
          'UPDATE "applications" SET "status" = \'rejected\' WHERE "id" = ?',
        )
        .run(closed),
    );
    const out = await h.call(
      "update_status",
      message(id, "interview_invited", {
        alsoMatches: [other],
        source: {
          kind: "message",
          messageId: "<group@mail.example>",
          sentOn: "2026-12-14",
        },
      }),
    );
    expect(out).toMatchObject({ ok: true, data: { outcome: "pending" } });
    const pending = h.rows("pending_updates");
    expect(pending.map((p) => p.application_id).sort()).toEqual(
      [id, same, other].sort(),
    );
    expect(new Set(pending.map((p) => JSON.stringify(p.source))).size).toBe(1);
    expect(pending[0]?.source).toMatchObject({ sentOn: "2026-12-14" });
    expect(countsOf(h, "update_status")).toEqual({ pending: 1, candidates: 3 });
  });

  it("records no_change for one candidate already at the status", async () => {
    const id = await logApp();
    await submit(id);
    const out = await h.call("update_status", message(id, "submitted"));
    expect(out).toEqual({ ok: true, data: { outcome: "no_change" } });
    expect(h.rows("processed_messages")[0]?.outcome).toBe("no_change");
  });

  it("is NOT_FOUND for an unknown application and does not record the message", async () => {
    const id = await logApp();
    expect(
      await h.call("update_status", message(newId("application"), "offer")),
    ).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: u5Messages.noApplication("applicationId"),
    });
    expect(
      await h.call(
        "update_status",
        message(id, "offer", { alsoMatches: [newId("application")] }),
      ),
    ).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: u5Messages.noApplication("alsoMatches[0]"),
    });
    expect(h.rows("processed_messages")).toEqual([]);
  });
});

describe("pending proposals (BR-PND-1 to BR-PND-5, BR-SUB-3)", () => {
  async function pendingFor(
    ids: string[],
    newStatus: string,
    source: Record<string, unknown> = {},
  ): Promise<string[]> {
    const [first, ...rest] = ids;
    const out = await h.call(
      "update_status",
      message(first!, newStatus, {
        confidence: "low",
        ...(rest.length > 0 ? { alsoMatches: rest } : {}),
        ...(Object.keys(source).length > 0
          ? {
              source: {
                kind: "message",
                messageId: `<${newId("change")}@x>`,
                ...source,
              },
            }
          : {}),
      }),
    );
    expect(out.data.outcome).toBe("pending");
    h.tick();
    return out.data.pendingIds as string[];
  }

  it("lists the open proposals oldest first, at most 100, with the total", async () => {
    const id = await logApp();
    await submit(id);
    for (let i = 0; i < 102; i++) await pendingFor([id], "interview_invited");
    const out = await h.call("list_pending_updates", {});
    expect(out.data.total).toBe(102);
    expect(out.data.proposals).toHaveLength(100);
    const created = h.rows("pending_updates").map((p) => p.id);
    expect(out.data.proposals.map((p: { id: string }) => p.id)).toEqual(
      created.slice(0, 100),
    );
    expect(out.data.proposals[0]).toEqual({
      id: created[0],
      applicationId: id,
      newStatus: "interview_invited",
      evidence: "We would like to invite you to an interview.",
      source: { kind: "message", messageId: expect.any(String) },
      confidence: "low",
    });
    expect(countsOf(h, "list_pending_updates")).toEqual({
      returned: 100,
      total: 102,
    });
  });

  it("approving applies the change as the student's, clears student_edited_at and rejects the rest of the group", async () => {
    const a = await logApp("Acme", "Analyst");
    const b = await logApp("Acme", "Engineer");
    await submit(a);
    await submit(b);
    await h.call("update_status", student(a, "submitted"));
    await h.call("update_status", student(a, "interview_invited"));
    h.tick();
    const [pa, pb] = await pendingFor([a, b], "interview_scheduled");
    const out = await h.call("resolve_pending_update", {
      proposalId: pa,
      decision: "approve",
    });
    expect(out).toEqual({ ok: true, data: { status: "interview_scheduled" } });
    expect(changes(a).at(-1)).toMatchObject({
      to_status: "interview_scheduled",
      actor: "student",
      source_kind: "message",
      message_id: expect.any(String),
    });
    expect(app(a).student_edited_at).toBeNull();
    const rows = h.rows("pending_updates");
    expect(rows.find((r) => r.id === pa)).toMatchObject({
      decision: "approve",
    });
    expect(rows.find((r) => r.id === pb)).toMatchObject({
      decision: "reject",
      resolved_at: toTimestamp(h.now),
    });
    expect(app(b).status).toBe("submitted");
    expect(countsOf(h, "resolve_pending_update")).toEqual({
      approved: 1,
      group_rejected: 1,
    });
  });

  it("may move backwards on approval (US-11.4)", async () => {
    const id = await logApp();
    await submit(id);
    const [p] = await pendingFor([id], "in_progress");
    expect(
      (
        await h.call("resolve_pending_update", {
          proposalId: p,
          decision: "approve",
        })
      ).data,
    ).toEqual({ status: "in_progress" });
  });

  it("treats approving Submitted as the submission, dated sentOn or the day of approval", async () => {
    const a = await logApp("Acme", "Analyst");
    const [p1] = await pendingFor([a], "submitted", { sentOn: "2026-12-12" });
    await h.call("resolve_pending_update", {
      proposalId: p1,
      decision: "approve",
    });
    expect(app(a)).toMatchObject({
      status: "submitted",
      applied_at: "2026-12-12",
    });
    const b = await logApp("Initech", "Analyst");
    const [p2] = await pendingFor([b], "submitted");
    await h.call("resolve_pending_update", {
      proposalId: p2,
      decision: "approve",
    });
    expect(app(b)).toMatchObject({
      status: "submitted",
      applied_at: "2026-12-16",
    });
    // Already further on: only the date is set.
    const c = await logApp("Globex", "Analyst");
    await submit(c);
    await h.call("update_status", student(c, "offer"));
    const [p3] = await pendingFor([c], "submitted", { sentOn: "2026-12-01" });
    const n = changes(c).length;
    expect(
      (
        await h.call("resolve_pending_update", {
          proposalId: p3,
          decision: "approve",
        })
      ).data,
    ).toEqual({ status: "offer" });
    expect(app(c).applied_at).toBe("2026-12-01");
    expect(changes(c)).toHaveLength(n);
  });

  it("rejecting changes no status; approving the current status resolves it only", async () => {
    const id = await logApp();
    await submit(id);
    const [p1] = await pendingFor([id], "offer");
    expect(
      await h.call("resolve_pending_update", {
        proposalId: p1,
        decision: "reject",
      }),
    ).toEqual({ ok: true, data: { status: "submitted" } });
    const [p2, p3] = await pendingFor(
      [id, await logApp("Other", "Role")],
      "submitted",
    );
    const n = changes(id).length;
    expect(
      (
        await h.call("resolve_pending_update", {
          proposalId: p2,
          decision: "approve",
        })
      ).data,
    ).toEqual({ status: "submitted" });
    expect(changes(id)).toHaveLength(n);
    expect(h.rows("pending_updates").find((r) => r.id === p3)?.decision).toBe(
      "reject",
    );
    expect(countsOf(h, "resolve_pending_update")).toEqual({
      approved: 1,
      group_rejected: 1,
    });
  });

  it("refuses a resolved or unknown proposal", async () => {
    const id = await logApp();
    const [p] = await pendingFor([id], "offer");
    await h.call("resolve_pending_update", {
      proposalId: p,
      decision: "reject",
    });
    const before = h.snapshot();
    expect(
      await h.call("resolve_pending_update", {
        proposalId: p,
        decision: "approve",
      }),
    ).toEqual({
      ok: false,
      code: "STATUS_TRANSITION_INVALID",
      message: u5Messages.alreadyResolved,
    });
    expect(h.snapshot()).toBe(before);
    expect(
      await h.call("resolve_pending_update", {
        proposalId: newId("proposal"),
        decision: "approve",
      }),
    ).toEqual({ ok: false, code: "NOT_FOUND", message: u5Messages.noProposal });
  });
});

describe("undo_last_change (BR-UND-1 to BR-UND-5)", () => {
  it("walks back one change at a time, clears the date applied and sets student_edited_at", async () => {
    const id = await logApp();
    await submit(id, "2026-12-11");
    await h.call("update_status", message(id, "interview_invited"));
    h.tick();
    const first = await h.call("undo_last_change", { applicationId: id });
    expect(first).toEqual({ ok: true, data: { status: "submitted" } });
    expect(app(id)).toMatchObject({
      applied_at: "2026-12-11",
      student_edited_at: toTimestamp(h.now),
    });
    h.tick();
    expect(
      (await h.call("undo_last_change", { applicationId: id })).data,
    ).toEqual({
      status: "in_progress",
    });
    expect(app(id).applied_at).toBeNull();
    expect(await h.call("undo_last_change", { applicationId: id })).toEqual({
      ok: false,
      code: "STATUS_TRANSITION_INVALID",
      message: u5Messages.nothingToUndo,
    });
    expect(changes(id).map((c) => c.undone_at !== null)).toEqual([
      false,
      true,
      true,
    ]);
    expect(countsOf(h, "undo_last_change")).toEqual({ undone: 1 });
  });

  it("keeps an undone automatic update's message processed (BR-UND-4)", async () => {
    const id = await logApp();
    await submit(id);
    const input = message(id, "interview_invited");
    await h.call("update_status", input);
    await h.call("undo_last_change", { applicationId: id });
    expect((await h.call("update_status", input)).code).toBe(
      "DUPLICATE_IGNORED",
    );
  });

  it("is NOT_FOUND for an unknown application", async () => {
    expect(
      await h.call("undo_last_change", { applicationId: newId("application") }),
    ).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("list_applications (DE 7, BR-NR-1 to BR-NR-4)", () => {
  it("orders by date applied, then newest created, and pages 200 rows with the total", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 203; i++)
      ids.push(await logApp(`Company ${i}`, "Analyst"));
    await submit(ids[5]!, "2026-12-01");
    await submit(ids[6]!, "2026-12-03");
    const page = await h.call("list_applications", {});
    expect(page.data.total).toBe(203);
    expect(page.data.applications).toHaveLength(200);
    const order = page.data.applications.map((r: { id: string }) => r.id);
    expect(order.slice(0, 3)).toEqual([ids[6], ids[5], ids[202]]);
    const rest = await h.call("list_applications", { offset: 200 });
    expect(rest.data.applications).toHaveLength(3);
    expect(rest.data.applications.at(-1).id).toBe(ids[0]);
    expect(countsOf(h, "list_applications")).toEqual({
      returned: 3,
      total: 203,
    });
    expect(page.data.applications[0]).toEqual({
      id: ids[6],
      company: "Company 6",
      role: "Analyst",
      status: "submitted",
      appliedAt: "2026-12-03",
      updatedAt: expect.any(String),
      displayStatus: "submitted",
      lastChangeAt: expect.any(String),
      changeCount: 2,
    });
  });

  it("shows No response after the questionnaire's cutoff (21 days without one), and filters by it", async () => {
    const quiet = await logApp("Quiet", "Analyst");
    const busy = await logApp("Busy", "Analyst");
    await submit(quiet);
    await submit(busy);
    h.tick(60 * 24 * 15);
    const show = async (status?: string) =>
      (
        await h.call(
          "list_applications",
          status === undefined ? {} : { status },
        )
      ).data.applications.map((r: { id: string; displayStatus: string }) => [
        r.id,
        r.displayStatus,
      ]);
    expect(await show("no_response")).toEqual([]);
    expect((await h.call("save_questionnaire", QUESTIONNAIRE)).ok).toBe(true);
    expect(await show("no_response")).toEqual([
      [busy, "no_response"],
      [quiet, "no_response"],
    ]);
    await h.call("update_status", student(busy, "interview_invited"));
    expect(await show("no_response")).toEqual([[quiet, "no_response"]]);
    expect(await show("submitted")).toEqual([[quiet, "no_response"]]);
    // An undo back to Submitted keeps the change it undid out of the last change.
    await h.call("undo_last_change", { applicationId: busy });
    expect(await show("no_response")).toEqual([
      [busy, "no_response"],
      [quiet, "no_response"],
    ]);
  });

  it("returns one application with its latest 100 changes, oldest first, without message IDs", async () => {
    const id = await logApp();
    await submit(id);
    await h.call(
      "update_status",
      message(id, "interview_invited", {
        source: { kind: "message", messageId: "<secret-id@mail.example>" },
      }),
    );
    h.tick();
    for (let i = 0; i < 60; i++) {
      await h.call(
        "update_status",
        student(id, i % 2 === 0 ? "offer" : "rejected"),
      );
      h.tick();
    }
    await h.call("undo_last_change", { applicationId: id });
    const out = await h.call("list_applications", { applicationId: id });
    expect(out.data.total).toBe(1);
    const [row] = out.data.applications;
    expect(row.changeCount).toBe(62);
    expect(row.timeline).toHaveLength(63);
    expect(row.timeline[0]).toMatchObject({ from: null, to: "in_progress" });
    expect(row.timeline[2]).toEqual({
      changeId: expect.any(String),
      from: "submitted",
      to: "interview_invited",
      actor: "auto",
      sourceKind: "message",
      evidence: "We would like to invite you to an interview.",
      changedAt: expect.any(String),
      undoneAt: null,
    });
    expect(row.timeline.at(-1).undoneAt).not.toBeNull();
    expect(JSON.stringify(out)).not.toContain("secret-id");
  });

  it("keeps a timeline to the latest 100 changes", async () => {
    const id = await logApp();
    for (let i = 0; i < 120; i++) {
      await h.call(
        "update_status",
        student(id, i % 2 === 0 ? "offer" : "rejected"),
      );
      h.tick();
    }
    const [row] = (await h.call("list_applications", { applicationId: id }))
      .data.applications;
    expect(row.timeline).toHaveLength(100);
    expect(row.changeCount).toBe(121);
    expect(row.timeline.at(-1).to).toBe("rejected");
  });

  it("refuses an application ID with a filter or offset, and an unknown ID", async () => {
    const id = await logApp();
    expect(
      await h.call("list_applications", { applicationId: id, offset: 0 }),
    ).toMatchObject({ code: "INVALID_INPUT" });
    expect(
      await h.call("list_applications", {
        applicationId: newId("application"),
      }),
    ).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("export_tracker_csv (BR-CSV-1 to BR-CSV-6)", () => {
  const exportDir = () => {
    const d = join(h.dir, "My Exports");
    mkdirSync(d, { recursive: true });
    return d;
  };

  it("writes every matching application, the same rows as the table, and returns the count", async () => {
    await logApp('=HYPERLINK("x")', "Analyst", LINK);
    const s = await logApp("Initech", "Data Analyst");
    await submit(s);
    const path = join(exportDir(), "tracker.csv");
    const out = await h.call("export_tracker_csv", { path });
    expect(out).toEqual({ ok: true, data: { path, rows: 2 } });
    const table = (await h.call("list_applications", {})).data.applications;
    expect(new Uint8Array(readFileSync(path))).toEqual(trackerCsv(table));
    const cells = parseCsv(new Uint8Array(readFileSync(path)));
    expect(cells[2]?.[0]).toBe('\'=HYPERLINK("x")');
    expect(countsOf(h, "export_tracker_csv")).toEqual({ rows: 2 });
    // The status filter, and a header-only file when nothing matches.
    const submitted = join(exportDir(), "submitted.CSV");
    expect(
      (
        await h.call("export_tracker_csv", {
          path: submitted,
          status: "submitted",
        })
      ).data.rows,
    ).toBe(1);
    const none = join(exportDir(), "offers.csv");
    expect(
      (await h.call("export_tracker_csv", { path: none, status: "offer" }))
        .data,
    ).toEqual({ path: none, rows: 0 });
    expect(parseCsv(new Uint8Array(readFileSync(none)))).toHaveLength(1);
  });

  it("refuses a name not ending in .csv, an existing file and the data folder, never naming the path", async () => {
    const d = exportDir();
    expect(
      await h.call("export_tracker_csv", { path: join(d, "tracker.xlsx") }),
    ).toEqual({ ok: false, code: "INVALID_INPUT", message: u5Messages.notCsv });
    const existing = join(d, "existing.csv");
    writeFileSync(existing, "keep");
    const out = await h.call("export_tracker_csv", { path: existing });
    expect(out).toEqual({
      ok: false,
      code: "FILE_EXISTS",
      message: exportMessages.exists,
    });
    expect(out.message).not.toContain("existing");
    expect(readFileSync(existing, "utf8")).toBe("keep");
    expect(
      await h.call("export_tracker_csv", { path: "relative/tracker.csv" }),
    ).toMatchObject({ code: "INVALID_INPUT" });
  });

  it("refuses the data folder of a file database", async () => {
    const f = harness({ file: true });
    try {
      const path = join(f.dir, "data", "tracker.csv");
      expect(await f.call("export_tracker_csv", { path })).toMatchObject({
        ok: false,
        code: "PATH_NOT_ALLOWED",
      });
      expect(existsSync(path)).toBe(false);
    } finally {
      f.end();
    }
  });
});

describe("log_application with a job (BR-SCR-5)", () => {
  async function job(company = "Acme", role = "Data Analyst", link?: string) {
    const out = await h.call("save_job", {
      company,
      role,
      ...(link === undefined ? {} : { link }),
      postingText:
        "Acme is hiring a data analyst who writes SQL. We sponsor visas.",
    });
    return out.data.jobId as string;
  }

  it("moves the job's Ranked entry to In progress", async () => {
    const j = await job();
    const ranked = (
      await h.call("log_application", { company: "Acme", role: "Data Analyst" })
    ).data.applicationId as string;
    withWrite(h.db, () =>
      h.db.raw
        .prepare(
          'UPDATE "applications" SET "status" = \'ranked\', "job_id" = ? WHERE "id" = ?',
        )
        .run(j, ranked),
    );
    const out = await h.call("log_application", {
      company: "Acme",
      role: "Data Analyst",
      jobId: j,
    });
    expect(out.data).toEqual({ applicationId: ranked, created: false });
    expect(app(ranked).status).toBe("in_progress");
    expect(changes(ranked).at(-1)).toMatchObject({
      from_status: "ranked",
      to_status: "in_progress",
    });
  });

  it("links the same entry when the job has none, and creates one otherwise", async () => {
    const j1 = await job("Acme", "Data Analyst", LINK);
    const existing = await logApp("Acme", "Data Analyst", LINK);
    expect(
      (
        await h.call("log_application", {
          company: "Acme",
          role: "Data Analyst",
          link: LINK,
          jobId: j1,
        })
      ).data,
    ).toEqual({ applicationId: existing, created: false });
    expect(app(existing).job_id).toBe(j1);
    const j2 = await job("Initech", "Analyst");
    const out = await h.call("log_application", {
      company: "Initech",
      role: "Analyst",
      jobId: j2,
    });
    expect(out.data.created).toBe(true);
    expect(app(out.data.applicationId).job_id).toBe(j2);
  });

  it("leaves an entry linked to another job as it is", async () => {
    const j1 = await job("Acme", "Data Analyst");
    const a = (
      await h.call("log_application", {
        company: "Acme",
        role: "Data Analyst",
        jobId: j1,
      })
    ).data.applicationId as string;
    const j2 = await job("Acme", "Data Analyst", LINK);
    const out = await h.call("log_application", {
      company: "Acme",
      role: "Data Analyst",
      jobId: j2,
    });
    expect(out.data).toEqual({ applicationId: a, created: false });
    expect(app(a).job_id).toBe(j1);
  });
});

describe("direct rows", () => {
  it("counts only changes not undone in the table (DE 7)", async () => {
    const id = await logApp();
    withWrite(h.db, () =>
      insert(h.db, "status_changes", {
        id: newId("change"),
        application_id: id,
        from_status: "in_progress",
        to_status: "submitted",
        actor: "student",
        source_kind: "student",
        message_id: null,
        evidence: null,
        changed_at: toTimestamp(h.now),
        undone_at: toTimestamp(h.now),
      }),
    );
    const [row] = (await h.call("list_applications", {})).data.applications;
    expect(row.changeCount).toBe(1);
  });
});
