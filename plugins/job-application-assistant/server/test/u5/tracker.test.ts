// U5 tracker core (step 6): status order, the message and student decisions (BR-AUTO, BR-STU),
// submission and approval (BR-SUB, BR-PND), undo target (DE 6), display status and the list
// (DE 7). Properties P-U5-6, P-U5-8 (core part) and P-U5-12.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  approval,
  candidatesOf,
  compareRows,
  decideMessage,
  decideStudent,
  displayStatus,
  isLater,
  isOpen,
  isSubmissionDateAllowed,
  matchesFilter,
  pageOf,
  STATUS_ORDER,
  submission,
  timelineEntry,
  trackerRows,
  undoTarget,
  type AppRecord,
  type CandidateApp,
} from "../../src/core/tracker.js";
import type { Status } from "../../src/types.js";
import { check } from "../pbt.js";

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
const NOW = new Date("2026-12-16T12:00:00Z");

describe("status order (DE 3)", () => {
  it("orders the statuses, with Offer and Rejected sharing the last place", () => {
    expect(isLater("interview_invited", "in_progress")).toBe(true);
    expect(isLater("in_progress", "interview_invited")).toBe(false);
    expect(isLater("rejected", "offer")).toBe(false);
    expect(isLater("offer", "rejected")).toBe(false);
    expect(STATUS_ORDER.offer).toBe(STATUS_ORDER.rejected);
  });

  it("open means In progress through Interview scheduled (CQ2 A)", () => {
    expect(STATUSES.filter(isOpen)).toEqual([
      "in_progress",
      "submitted",
      "interview_invited",
      "interview_scheduled",
    ]);
  });
});

describe("candidates (BR-AUTO-3)", () => {
  const app = (id: string, company: string, status: Status): CandidateApp => ({
    id,
    company,
    status,
  });

  it("adds alsoMatches and open applications at the same company, each once", () => {
    const target = app("a", "Globex, Inc.", "submitted");
    const also = [app("b", "Other", "ranked"), app("a", "Globex", "submitted")];
    const open = [
      target,
      app("c", "globex inc", "interview_invited"),
      app("d", "Globex Inc", "ranked"),
      app("e", "Globex Inc", "rejected"),
      app("f", "Initech", "submitted"),
    ];
    expect(candidatesOf(target, also, open).map((c) => c.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });
});

describe("message decision (BR-AUTO-4 to BR-AUTO-8)", () => {
  const target = (status: Status, edited: string | null = null) => ({
    status,
    studentEditedAt: edited,
  });
  const one = (status: Status) => [{ id: "a", status }];
  const high = (newStatus: Status) => ({
    newStatus,
    confidence: "high" as const,
  });

  it("applies a clear, forward move for one candidate", () => {
    expect(
      decideMessage(
        high("interview_invited"),
        target("submitted"),
        one("submitted"),
      ),
    ).toEqual({ kind: "applied" });
    expect(
      decideMessage(
        high("interview_invited"),
        target("in_progress"),
        one("in_progress"),
      ),
    ).toEqual({ kind: "applied" });
  });

  it("is no_change when the single candidate already has the status", () => {
    expect(
      decideMessage(high("rejected"), target("rejected"), one("rejected")),
    ).toEqual({ kind: "no_change" });
  });

  it.each([
    [
      "low confidence",
      { newStatus: "offer", confidence: "low" },
      target("submitted"),
    ],
    ["a move to Submitted", high("submitted"), target("in_progress")],
    ["a Ranked target", high("interview_invited"), target("ranked")],
    ["an Offer target", high("rejected"), target("offer")],
    ["a Rejected target", high("offer"), target("rejected")],
    ["a backward move", high("in_progress"), target("interview_invited")],
    ["a sideways move", high("rejected"), target("offer")],
    [
      "a student edit",
      high("offer"),
      target("submitted", "2026-12-01T00:00:00Z"),
    ],
  ] as const)("sends %s to review", (_name, proposal, t) => {
    expect(decideMessage(proposal, t, one(t.status))).toEqual({
      kind: "pending",
      applicationIds: ["a"],
    });
  });

  it("sends a message with several candidates to review, one row each", () => {
    const two = [
      { id: "a", status: "submitted" as const },
      { id: "b", status: "submitted" as const },
    ];
    expect(decideMessage(high("rejected"), target("submitted"), two)).toEqual({
      kind: "pending",
      applicationIds: ["a", "b"],
    });
    // Two candidates are never no_change, even when both already have the status.
    const done = two.map((c) => ({ ...c, status: "rejected" as const }));
    expect(decideMessage(high("rejected"), target("rejected"), done).kind).toBe(
      "pending",
    );
  });

  it("P-U5-6: a sequence of message proposals never breaks the automatic rules", () => {
    const companies = ["Globex", "globex, inc.", "Initech", "Umbrella"];
    const worldArb = fc.array(
      fc.record({
        company: fc.constantFrom(...companies),
        status: statusArb,
        edited: fc.boolean(),
      }),
      { minLength: 1, maxLength: 6 },
    );
    const stepArb = fc.record({
      target: fc.nat(),
      also: fc.array(fc.nat(), { maxLength: 2 }),
      newStatus: statusArb,
      confidence: fc.constantFrom("high" as const, "low" as const),
    });
    check(
      fc.property(
        worldArb,
        fc.array(stepArb, { maxLength: 15 }),
        (world, steps) => {
          const apps = world.map((w, i) => ({
            id: `a${i}`,
            company: w.company,
            status: w.status,
            studentEditedAt: w.edited ? "2026-12-01T00:00:00Z" : null,
          }));
          for (const s of steps) {
            const t = apps[s.target % apps.length]!;
            const also = s.also
              .map((i) => apps[i % apps.length]!)
              .filter((a) => a.id !== t.id);
            const cands = candidatesOf(t, also, apps);
            const d = decideMessage(s, t, cands);
            if (d.kind !== "applied") continue;
            expect(s.confidence).toBe("high");
            expect(cands).toHaveLength(1);
            expect(s.newStatus).not.toBe("submitted");
            expect(["offer", "rejected", "ranked"]).not.toContain(t.status);
            expect(isLater(s.newStatus, t.status)).toBe(true);
            expect(t.studentEditedAt).toBeNull();
            t.status = s.newStatus;
          }
        },
      ),
    );
  });
});

describe("the student's own edit (BR-TRN-2 to BR-TRN-4)", () => {
  it("applies any move except to Submitted, backwards included", () => {
    expect(decideStudent("offer", "interview_invited")).toEqual({
      kind: "applied",
    });
    expect(decideStudent("in_progress", "submitted")).toEqual({
      kind: "invalid",
    });
    expect(decideStudent("submitted", "submitted")).toEqual({
      kind: "invalid",
    });
    expect(decideStudent("offer", "offer")).toEqual({ kind: "no_change" });
  });
});

describe("submission and approval (BR-SUB, BR-PND)", () => {
  it("moves Ranked and In progress to Submitted; later statuses only get the date", () => {
    expect(submission("ranked", "2026-12-10")).toEqual({
      move: true,
      appliedAt: "2026-12-10",
    });
    expect(submission("in_progress", "2026-12-10").move).toBe(true);
    for (const s of [
      "submitted",
      "interview_invited",
      "offer",
      "rejected",
    ] as const)
      expect(submission(s, "2026-12-10").move).toBe(false);
  });

  it("refuses a submission date later than tomorrow in UTC", () => {
    expect(isSubmissionDateAllowed("2026-12-17", NOW)).toBe(true);
    expect(isSubmissionDateAllowed("2026-12-18", NOW)).toBe(false);
    expect(isSubmissionDateAllowed("2025-01-01", NOW)).toBe(true);
  });

  it("approving a proposal to Submitted uses sentOn, or the day of approval", () => {
    expect(approval("in_progress", "submitted", "2026-12-02", NOW)).toEqual({
      kind: "submission",
      submission: { move: true, appliedAt: "2026-12-02" },
    });
    expect(approval("ranked", "submitted", undefined, NOW)).toEqual({
      kind: "submission",
      submission: { move: true, appliedAt: "2026-12-16" },
    });
  });

  it("approving moves any direction, and changes nothing when the status is the same", () => {
    expect(approval("offer", "interview_invited", undefined, NOW)).toEqual({
      kind: "move",
    });
    expect(approval("rejected", "rejected", undefined, NOW)).toEqual({
      kind: "no_change",
    });
  });
});

describe("undo target (DE 6)", () => {
  const c = (
    id: string,
    fromStatus: Status | null,
    undoneAt: string | null = null,
  ) => ({
    id,
    fromStatus,
    undoneAt,
  });

  it("is the latest change not undone, never the first entry", () => {
    expect(
      undoTarget([c("1", null), c("2", "in_progress"), c("3", "submitted")])
        ?.id,
    ).toBe("3");
    expect(
      undoTarget([
        c("1", null),
        c("2", "in_progress"),
        c("3", "submitted", "t"),
      ])?.id,
    ).toBe("2");
    expect(undoTarget([c("1", null)])).toBeUndefined();
    expect(
      undoTarget([c("1", null), c("2", "in_progress", "t")]),
    ).toBeUndefined();
    expect(undoTarget([])).toBeUndefined();
  });

  it("P-U5-8 (core): undoing walks back exactly the applied moves, one at a time", () => {
    check(
      fc.property(
        statusArb,
        fc.array(statusArb, { maxLength: 10 }),
        (first, moves) => {
          const changes: {
            id: string;
            fromStatus: Status | null;
            to: Status;
            undoneAt: string | null;
          }[] = [{ id: "c0", fromStatus: null, to: first, undoneAt: null }];
          let status = first;
          const history = [first];
          moves.forEach((to, i) => {
            if (to === status) return;
            changes.push({
              id: `c${i + 1}`,
              fromStatus: status,
              to,
              undoneAt: null,
            });
            status = to;
            history.push(to);
          });
          while (history.length > 1) {
            const t = undoTarget(changes)!;
            expect(t.to).toBe(status);
            t.undoneAt = "t";
            status = t.fromStatus!;
            history.pop();
            expect(status).toBe(history[history.length - 1]);
          }
          expect(undoTarget(changes)).toBeUndefined();
        },
      ),
    );
  });
});

describe("display status (DE 7, BR-NR)", () => {
  it("is No response when Submitted and the last change is at least the cutoff old", () => {
    expect(displayStatus("submitted", "2026-11-25T23:59:59Z", 21, NOW)).toBe(
      "no_response",
    );
    expect(displayStatus("submitted", "2026-11-26T00:00:00Z", 21, NOW)).toBe(
      "submitted",
    );
    expect(
      displayStatus("interview_invited", "2025-01-01T00:00:00Z", 21, NOW),
    ).toBe("interview_invited");
  });

  it("P-U5-12: No response exactly when Submitted and old enough", () => {
    check(
      fc.property(
        statusArb,
        fc.integer({ min: 0, max: 400 }),
        fc.integer({ min: 0, max: 86_399 }),
        fc.integer({ min: 1, max: 365 }),
        (status, daysAgo, second, cutoff) => {
          const dayStart =
            Date.parse("2026-12-16T00:00:00Z") - daysAgo * 86_400_000;
          const last = new Date(dayStart + second * 1000)
            .toISOString()
            .replace(/\.\d{3}Z$/, "Z");
          const d = displayStatus(status, last, cutoff, NOW);
          expect(d === "no_response").toBe(
            status === "submitted" && daysAgo >= cutoff,
          );
          if (d !== "no_response") expect(d).toBe(status);
        },
      ),
    );
  });
});

describe("the tracker list (DE 7)", () => {
  const rec = (over: Partial<AppRecord> & { id: string }): AppRecord => ({
    company: "C",
    role: "R",
    link: null,
    appliedAt: null,
    status: "in_progress",
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...over,
  });

  it("orders by date applied, then creation, then ID", () => {
    const rows = [
      rec({ id: "app_c", createdAt: "2026-12-05T00:00:00Z" }),
      rec({ id: "app_a", appliedAt: "2026-12-02", status: "submitted" }),
      rec({ id: "app_b", appliedAt: "2026-12-09", status: "submitted" }),
      rec({ id: "app_e", createdAt: "2026-12-05T00:00:00Z" }),
      rec({
        id: "app_d",
        appliedAt: "2026-12-09",
        status: "offer",
        createdAt: "2026-12-08T00:00:00Z",
      }),
    ];
    expect([...rows].sort(compareRows).map((r) => r.id)).toEqual([
      "app_d",
      "app_b",
      "app_a",
      "app_c",
      "app_e",
    ]);
  });

  it("filters: no_response alone, submitted with No response, others by status", () => {
    expect(matchesFilter("submitted", "no_response", "no_response")).toBe(true);
    expect(matchesFilter("submitted", "submitted", "no_response")).toBe(false);
    expect(matchesFilter("submitted", "no_response", "submitted")).toBe(true);
    expect(matchesFilter("offer", "offer", "rejected")).toBe(false);
    expect(matchesFilter("offer", "offer", undefined)).toBe(true);
  });

  it("builds rows with display status, change counts, and optional link and date", () => {
    const apps = [
      rec({
        id: "app_a",
        appliedAt: "2026-11-01",
        status: "submitted",
        link: "https://a.com/x",
      }),
      rec({ id: "app_b" }),
    ];
    const stats = new Map([
      ["app_a", { lastChangeAt: "2026-11-01T10:00:00Z", changeCount: 2 }],
    ]);
    const rows = trackerRows(apps, stats, 21, NOW);
    expect(rows[0]).toEqual({
      id: "app_a",
      company: "C",
      role: "R",
      link: "https://a.com/x",
      appliedAt: "2026-11-01",
      status: "submitted",
      updatedAt: "2026-12-01T00:00:00Z",
      displayStatus: "no_response",
      lastChangeAt: "2026-11-01T10:00:00Z",
      changeCount: 2,
    });
    expect(rows[1]).not.toHaveProperty("link");
    expect(rows[1]).not.toHaveProperty("appliedAt");
    expect(rows[1]!.changeCount).toBe(0);
    expect(
      trackerRows(apps, stats, 21, NOW, "no_response").map((r) => r.id),
    ).toEqual(["app_a"]);
  });

  it("pages 200 rows from the offset", () => {
    const all = Array.from({ length: 450 }, (_, i) => i);
    expect(pageOf(all, 0)).toHaveLength(200);
    expect(pageOf(all, 400)).toEqual(all.slice(400));
    expect(pageOf(all, 1000)).toEqual([]);
  });

  it("shows a stored change in the timeline without its message ID", () => {
    expect(
      timelineEntry({
        id: "chg_1",
        from_status: "submitted",
        to_status: "rejected",
        actor: "auto",
        source_kind: "message",
        evidence: "We regret",
        changed_at: "2026-12-01T00:00:00Z",
        undone_at: null,
      }),
    ).toEqual({
      changeId: "chg_1",
      from: "submitted",
      to: "rejected",
      actor: "auto",
      sourceKind: "message",
      evidence: "We regret",
      changedAt: "2026-12-01T00:00:00Z",
      undoneAt: null,
    });
  });
});
