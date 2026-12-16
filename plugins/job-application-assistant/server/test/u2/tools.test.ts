// U2 handlers through U1's tool layer (wrapper validation, envelope, log), one test group per
// business-rule family, and P-U2-11: no log line written during a U2 call holds an input value.
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import fc from "fast-check";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { close, migrate, open, type Db } from "../../src/db.js";
import { closeLog, openLog } from "../../src/log.js";
import { createToolLayer, type ToolLayer } from "../../src/tools/wrapper.js";
import { setReadOptionsForTests } from "../../src/tools/u2.js";
import { documentMessages, type OpenedFile } from "../../src/files.js";
import { newId } from "../../src/core/schema.js";
import { PBT_SEED, PROPERTY_TIMEOUT_MS } from "../pbt.js";

let dir: string;
let db: Db;
let lines: string[];
let layer: ToolLayer;
let now = new Date("2026-12-16T12:00:00Z");

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp u2 tools "));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(() => {
  db = open(":memory:");
  migrate(db);
  lines = [];
  openLog(join(dir, "jobapp.log"), { writeStderr: (l) => lines.push(l) });
  layer = createToolLayer({
    db,
    clearKeptOriginals: () => undefined,
    now: () => now,
  });
});
afterEach(() => {
  closeLog();
  close(db);
  setReadOptionsForTests({});
  now = new Date("2026-12-16T12:00:00Z");
});

async function call(name: string, args: unknown) {
  const out = await layer.callTool(name, args);
  return out.structuredContent as {
    ok: boolean;
    code?: string;
    message?: string;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- results are checked field by field
    data?: any;
  };
}
function pdf(name: string, size = 2000): string {
  const p = join(dir, name);
  const b = Buffer.alloc(size, 0x20);
  Buffer.from("%PDF-1.7\n").copy(b);
  writeFileSync(p, b);
  return p;
}

describe("documents (BR-REG-1 to BR-REG-8, US-1.1, US-1.4, US-9.1)", () => {
  it("registers, returns the path while unchanged, and refuses once the file changes", async () => {
    const p = pdf("Maya Resume.pdf");
    expect(
      await call("register_document", { path: p, kind: "resume" }),
    ).toEqual({
      ok: true,
      data: { fileName: "Maya Resume.pdf", size: 2000 },
    });
    const got = await call("get_document", { kind: "resume" });
    expect(got).toMatchObject({
      ok: true,
      data: { fileName: "Maya Resume.pdf", path: p, size: 2000 },
    });
    expect(got.data.sha256).toMatch(/^[0-9a-f]{64}$/);
    writeFileSync(
      p,
      Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(1991, 0x21)]),
    );
    expect(await call("get_document", { kind: "resume" })).toEqual({
      ok: false,
      code: "FILE_CHANGED",
      message: documentMessages.changed("resume"),
    });
    // Registering again repeats every check and replaces the stored document (BR-REG-7).
    expect(
      (await call("register_document", { path: p, kind: "resume" })).ok,
    ).toBe(true);
    expect((await call("get_document", { kind: "resume" })).ok).toBe(true);
  });

  it("answers NOT_FOUND before anything is registered and FILE_MISSING once the file is gone", async () => {
    expect(await call("get_document", { kind: "cover_letter" })).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: "No cover letter is registered yet. Register it first.",
    });
    const p = pdf("gone.pdf");
    await call("register_document", { path: p, kind: "cover_letter" });
    rmSync(p);
    expect(await call("get_document", { kind: "cover_letter" })).toMatchObject({
      code: "FILE_MISSING",
    });
  });

  it("refuses a relative path, a wrong type, and stores nothing on refusal", async () => {
    expect(
      await call("register_document", { path: "resume.pdf", kind: "resume" }),
    ).toMatchObject({
      code: "INVALID_INPUT",
    });
    const docx = join(dir, "resume.docx");
    writeFileSync(docx, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]));
    expect(
      await call("register_document", { path: docx, kind: "resume" }),
    ).toEqual({
      ok: false,
      code: "FILE_TYPE_REJECTED",
      message: "Your résumé must be a PDF of at most 10 MB.",
    });
    expect(await call("get_document", { kind: "resume" })).toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("stores nothing when the read passes the deadline (U2-AVAIL-1)", async () => {
    const p = pdf("cloud.pdf");
    const hanging = async (): Promise<OpenedFile> => ({
      stat: async () => ({ isFile: () => true, size: 2000 }),
      read: () => new Promise<number>(() => undefined),
      close: async () => undefined,
    });
    setReadOptionsForTests({ timeoutMs: 30, open: hanging });
    expect(
      await call("register_document", { path: p, kind: "resume" }),
    ).toEqual({
      ok: false,
      code: "FILE_MISSING",
      message: documentMessages.slow("resume"),
    });
    setReadOptionsForTests({});
    expect(await call("get_document", { kind: "resume" })).toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("profile (BR-PRO, US-1.2, US-1.3)", () => {
  const records = [
    {
      section: "contact",
      fields: {
        first_name: "Maya",
        last_name: "Lee",
        email: "maya@example.com",
      },
    },
    {
      section: "education",
      fields: {
        school: "Cornell University",
        degree: "BS",
        start_date: "2022-08",
        graduation_date: "2026-05",
      },
    },
    {
      section: "experience",
      fields: { company: "Acme", title: "Analyst", start_date: "2024-06" },
    },
  ];

  it("saves, reviews, confirms and flattens; a re-run changes nothing", async () => {
    const saved = await call("save_profile_records", { records });
    expect(saved).toMatchObject({
      ok: true,
      data: { added: 3, duplicates: 0, differing: [] },
    });
    expect((await call("get_profile", {})).data.profile).toEqual({});
    for (const section of ["contact", "education"]) {
      expect(await call("confirm_profile_section", { section })).toMatchObject({
        ok: true,
        data: { confirmed: 1 },
      });
    }
    const { data } = await call("get_profile", {});
    expect(data.profile["contact.full_name"]).toBe("Maya Lee");
    expect(data.profile["education[0].school"]).toBe("Cornell University");
    expect(data.profile["experience[0].company"]).toBeUndefined(); // section not confirmed
    expect(data.records).toHaveLength(3);
    expect(await call("save_profile_records", { records })).toMatchObject({
      ok: true,
      data: { added: 0, duplicates: 3, differing: [] },
    });
    const counts = lines
      .map((l) => JSON.parse(l))
      .filter((l) => l.event === "profile_saved")
      .map((l) => l.counts);
    expect(counts).toEqual([
      { added: 3, duplicates: 0, differing: 0 },
      { added: 0, duplicates: 3, differing: 0 },
    ]);
  });

  it("refuses a stored full name and a date that is not YYYY-MM, storing nothing", async () => {
    const out = await call("save_profile_records", {
      records: [
        { section: "contact", fields: { full_name: "Maya Lee" } },
        {
          section: "experience",
          fields: { company: "Acme", end_date: "present" },
        },
      ],
    });
    expect(out).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      message:
        "Invalid input: records[0].fields.full_name: derived from first and last name; records[1].fields.end_date: must be a month written YYYY-MM",
    });
    expect((await call("get_profile", {})).data.records).toEqual([]);
  });

  it("removes and edits in the confirming call (Q5 A, Q6 A)", async () => {
    await call("save_profile_records", { records });
    const { data } = await call("get_profile", {});
    const exp = data.records.find(
      (r: { section: string }) => r.section === "experience",
    );
    expect(
      await call("confirm_profile_section", {
        section: "experience",
        remove: [exp.id],
      }),
    ).toEqual({ ok: true, data: { confirmed: 0, removed: 1, edited: 0 } });
    expect(
      await call("confirm_profile_section", {
        section: "education",
        edits: [{ id: exp.id, fields: { school: "x" } }],
      }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

describe("sensitive answers, questionnaire and saved answers", () => {
  it("stores a sensitive answer without echoing or logging it (BR-SEN-1, BR-SEN-6)", async () => {
    const out = await call("set_sensitive_answer", {
      category: "sexual_orientation",
      question: "Sexual orientation",
      answer: "Planted-Answer-31",
    });
    expect(out).toEqual({ ok: true, data: { category: "sexual_orientation" } });
    expect(JSON.stringify(out)).not.toContain("Planted-Answer-31");
    expect(lines.join("\n")).not.toContain("Planted-Answer-31");
    expect(JSON.stringify((await call("get_profile", {})).data)).not.toContain(
      "Planted-Answer-31",
    );
  });

  it("refuses the removed immigration categories as sensitive answers (U2 change request 1)", async () => {
    for (const category of ["sponsorship", "work_authorization"])
      expect(
        await call("set_sensitive_answer", {
          category,
          question: "Q?",
          answer: "No",
        }),
      ).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });

  it("saves the four immigration facts together, reads them back, and logs no value (BR-IMM-1, BR-IMM-6)", async () => {
    expect(await call("get_immigration_facts", {})).toEqual({
      ok: true,
      data: { facts: null },
    });
    const facts = {
      status: "Planted-Status-47 on OPT",
      authorizedNow: "yes",
      sponsorshipNow: "no",
      sponsorshipFuture: "yes",
    };
    expect(await call("set_immigration_facts", facts)).toEqual({
      ok: true,
      data: { saved: true },
    });
    expect(await call("get_immigration_facts", {})).toEqual({
      ok: true,
      data: { facts: { ...facts, savedAt: "2026-12-16T12:00:00Z" } },
    });
    expect(lines.join("\n")).not.toContain("Planted-Status-47");
    expect(
      await call("set_immigration_facts", { ...facts, authorizedNow: "maybe" }),
    ).toMatchObject({ ok: false, code: "INVALID_INPUT" });
    expect(
      await call("set_immigration_facts", {
        status: facts.status,
        authorizedNow: "yes",
      }),
    ).toMatchObject({ ok: false, code: "INVALID_INPUT" });
  });

  it("saves the questionnaire with defaults and refuses bad weights (BR-QST, US-1.5)", async () => {
    // BR-QST-4 (checkpoint 4 Question 3 A): nothing saved yet is a normal answer, not a failure.
    expect(await call("get_questionnaire", {})).toEqual({
      ok: true,
      data: { questionnaire: null },
    });
    const q = {
      roles: ["Data analyst"],
      industries: [],
      locations: ["New York"],
      arrangements: ["hybrid"],
      minPay: 80000,
      mustHaves: [],
      niceToHaves: [],
    };
    expect(
      await call("save_questionnaire", {
        ...q,
        weights: { skills: 0.6, interest: 0.3, niceToHaves: 0.2 },
      }),
    ).toEqual({
      ok: false,
      code: "WEIGHTS_INVALID",
      message: "The three weights must add up to 100%.",
    });
    expect((await call("save_questionnaire", q)).data.noResponseDays).toBe(21);
    expect(
      await call("save_questionnaire", { ...q, minPay: 95000 }),
    ).toMatchObject({ ok: true, data: { minPay: 95000 } });
    expect(
      (await call("get_questionnaire", {})).data.questionnaire.minPay,
    ).toBe(95000);
  });

  it("saves, finds and checks answers (BR-ANS, US-4.1, US-4.3)", async () => {
    const first = await call("save_answer", {
      text: "I enjoy turning data into decisions.",
      scope: { kind: "company", company: "Acme Inc." },
      question: "Why do you want to work at Acme?",
    });
    expect(first.ok).toBe(true);
    now = new Date("2027-07-01T00:00:00Z");
    const found = await call("find_answers", {
      question: "Why do you want to work here?",
      company: "ACME",
    });
    expect(found).toMatchObject({
      ok: true,
      data: {
        suggestions: [
          { id: first.data.id, old: true, overlap: 2, wordCount: 6 },
        ],
      },
    });
    expect(
      await call("find_answers", {
        question: "Why do you want to work here?",
        company: "Acme",
        wordLimit: 5,
      }),
    ).toEqual({
      ok: true,
      data: { suggestions: [] },
    });
    expect(
      await call("check_answer", { text: "one two three", wordLimit: 2 }),
    ).toEqual({
      ok: true,
      data: { wordCount: 3, wordLimit: 2, fits: false },
    });
    expect(
      await call("save_answer", {
        text: "x",
        scope: { kind: "application", applicationId: newId("application") },
        question: "q",
      }),
    ).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

describe("P-U2-11: no log line holds an input value (BR-PRIV-1)", () => {
  it(
    "keeps every distinctive input value out of the log",
    async () => {
      const marker = fc
        .stringMatching(/^[A-Z][a-z]{3}[0-9]{3}[A-Z][a-z]{2}$/)
        .map((s) => `Zq${s}`);
      await fc.assert(
        fc.asyncProperty(marker, marker, marker, async (a, b, c) => {
          lines = [];
          const p = pdf(`${a}.pdf`, 200);
          const calls: [string, unknown][] = [
            ["register_document", { path: p, kind: "resume" }],
            [
              "register_document",
              { path: join(dir, `${b}.pdf`), kind: "cover_letter" },
            ],
            ["get_document", { kind: "resume" }],
            [
              "save_profile_records",
              {
                records: [
                  {
                    section: "experience",
                    fields: { company: a, title: b, start_date: "2024-01" },
                  },
                ],
              },
            ],
            [
              "save_profile_records",
              { records: [{ section: "contact", fields: { full_name: c } }] },
            ],
            ["confirm_profile_section", { section: "experience" }],
            ["get_profile", {}],
            [
              "set_sensitive_answer",
              { category: "gender", question: b, answer: c },
            ],
            [
              "set_immigration_facts",
              {
                status: a,
                authorizedNow: "yes",
                sponsorshipNow: "no",
                sponsorshipFuture: "yes",
              },
            ],
            ["get_immigration_facts", {}],
            [
              "save_questionnaire",
              {
                roles: [a],
                industries: [b],
                locations: [c],
                arrangements: ["remote"],
                minPay: null,
                mustHaves: [],
                niceToHaves: [],
              },
            ],
            ["get_questionnaire", {}],
            [
              "save_answer",
              {
                text: `${a} ${b}`,
                scope: { kind: "company", company: c },
                question: `${b} why`,
              },
            ],
            ["find_answers", { question: `${b} why`, company: c }],
            ["check_answer", { text: a, wordLimit: 1 }],
          ];
          for (const [name, args] of calls) await layer.callTool(name, args);
          const log = lines.join("\n");
          for (const v of [a, b, c]) expect(log).not.toContain(v);
          expect(lines.some((l) => l.includes('"tool":"save_answer"'))).toBe(
            true,
          );
        }),
        // Each run makes 15 tool calls with real files, so 20 runs; the shared seed replays a failure.
        { seed: PBT_SEED, numRuns: 20 },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});
