// U2 tool handlers (C6, C7, C8, C9, C21): profile, documents, sensitive answers, questionnaire and
// saved answers. Each handler gets input the wrapper has already validated (U1 5.1), checks the
// business rules, then calls a core, files.ts or a store; every write is one transaction, and a
// file is read before its write, never inside it (U1 nfr-design-patterns.md 1.1). Logs carry only
// the tool name and counts (BR-PRIV-1). Sources: U2 business-rules.md, domain-entities.md.
import type { z } from "zod";
import type { Questionnaire, Result } from "../types.js";
import type { toolInputSchemas } from "../core/schema.js";
import { fieldProblems } from "../core/profile.js";
import { checkAnswer } from "../core/answers.js";
import { readDocument, verifyDocument, type ReadOptions } from "../files.js";
import { log } from "../log.js";
import {
  confirmProfileSection,
  getProfile,
  saveProfileRecords,
} from "../store/profile.js";
import { getDocumentRow, putDocument } from "../store/documents.js";
import { findAnswers, saveAnswer } from "../store/answers.js";
import {
  immigrationFacts,
  setImmigrationFacts,
  setSensitiveAnswer,
} from "../store/sensitive.js";
import { getQuestionnaire, saveQuestionnaire } from "../store/questionnaire.js";
import type { ToolContext } from "./registry.js";

type In<N extends keyof typeof toolInputSchemas> = z.output<
  (typeof toolInputSchemas)[N]
>;

/** Test seam: the file reader's options (deadline, opener). Production uses the defaults. */
let readOptions: Omit<ReadOptions, "expectedSize"> = {};
export function setReadOptionsForTests(
  options: Omit<ReadOptions, "expectedSize">,
): void {
  readOptions = options;
}

const MAX_PROBLEMS = 5;
const KIND_LABEL = { resume: "résumé", cover_letter: "cover letter" } as const;

function invalid(problems: string[]): Result<never> {
  const shown = problems.slice(0, MAX_PROBLEMS).join("; ");
  const more = problems.length - MAX_PROBLEMS;
  return {
    ok: false,
    code: "INVALID_INPUT",
    message: `Invalid input: ${shown}${more > 0 ? ` (and ${more} more)` : ""}`,
  };
}

/** BR-REG-1 to BR-REG-5: read and check the file, then store it, replacing the earlier one. */
export async function registerDocument(
  input: In<"register_document">,
  ctx: ToolContext,
): Promise<Result<{ fileName: string; size: number }>> {
  const read = await readDocument(input.path, input.kind, readOptions);
  if (!read.ok) return read;
  putDocument(
    ctx.db,
    { kind: input.kind, path: input.path, ...read.data },
    ctx.now,
  );
  return {
    ok: true,
    data: { fileName: read.data.fileName, size: read.data.size },
  };
}

/** BR-REG-6: the path only after the file is confirmed there and unchanged. */
export async function getDocument(
  input: In<"get_document">,
  ctx: ToolContext,
): Promise<
  Result<{ fileName: string; path: string; size: number; sha256: string }>
> {
  const row = getDocumentRow(ctx.db, input.kind);
  if (row === undefined) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: `No ${KIND_LABEL[input.kind]} is registered yet. Register it first.`,
    };
  }
  const checked = await verifyDocument(
    row.path,
    input.kind,
    { size: row.size_bytes, sha256: row.sha256 },
    readOptions,
  );
  if (!checked.ok) return checked;
  return {
    ok: true,
    data: {
      fileName: row.file_name,
      path: row.path,
      size: row.size_bytes,
      sha256: row.sha256,
    },
  };
}

/** BR-PRO-2 to BR-PRO-6: field checks first, so a bad record stores nothing. */
export function saveProfile(
  input: In<"save_profile_records">,
  ctx: ToolContext,
) {
  const problems = input.records.flatMap((r, i) =>
    fieldProblems(r.section, r.fields).map(
      (p) => `records[${i}].fields.${p.key}: ${p.message}`,
    ),
  );
  if (problems.length > 0) return invalid(problems);
  const result = saveProfileRecords(ctx.db, input.records, ctx.now);
  log("info", "profile_saved", {
    tool: "save_profile_records",
    counts: {
      added: result.added,
      duplicates: result.duplicates,
      differing: result.differing.length,
    },
  });
  return { ok: true, data: result } as const;
}

/** BR-PRO-7 to BR-PRO-10. */
export function confirmSection(
  input: In<"confirm_profile_section">,
  ctx: ToolContext,
) {
  const result = confirmProfileSection(
    ctx.db,
    input.section,
    input.edits,
    input.remove,
    ctx.now,
  );
  if (result.ok) {
    log("info", "section_confirmed", {
      tool: "confirm_profile_section",
      counts: result.data,
    });
  }
  return result;
}

export function getProfileTool(_input: In<"get_profile">, ctx: ToolContext) {
  return { ok: true, data: getProfile(ctx.db) } as const;
}

/** BR-SEN-1: the answer is stored, never echoed or logged (BR-SEN-6). */
export function setSensitive(
  input: In<"set_sensitive_answer">,
  ctx: ToolContext,
) {
  setSensitiveAnswer(ctx.db, input, ctx.now);
  return { ok: true, data: { category: input.category } } as const; // business-logic-model 3.5
}

/** BR-IMM-1, BR-IMM-6: the four facts are stored together, never echoed or logged. */
export function setImmigrationFactsTool(
  input: In<"set_immigration_facts">,
  ctx: ToolContext,
) {
  setImmigrationFacts(ctx.db, input, ctx.now);
  return { ok: true, data: { saved: true } } as const;
}

/** BR-IMM-2, BR-IMM-6: the facts go to Claude only, for a proposal the student approves. */
export function getImmigrationFactsTool(
  _input: In<"get_immigration_facts">,
  ctx: ToolContext,
) {
  return { ok: true, data: { facts: immigrationFacts(ctx.db) } } as const;
}

export function saveQuestionnaireTool(
  input: In<"save_questionnaire">,
  ctx: ToolContext,
) {
  return saveQuestionnaire(ctx.db, input, ctx.now);
}

export function getQuestionnaireTool(
  _input: In<"get_questionnaire">,
  ctx: ToolContext,
): Result<{ questionnaire: Questionnaire | null }> {
  // BR-QST-4 (checkpoint 4 Question 3 A): null when none is saved, never a failure.
  return { ok: true, data: { questionnaire: getQuestionnaire(ctx.db) } };
}

/** BR-ANS-1 to BR-ANS-3. */
export function findAnswersTool(input: In<"find_answers">, ctx: ToolContext) {
  const suggestions = findAnswers(ctx.db, input, ctx.now);
  log("info", "answers_found", {
    tool: "find_answers",
    counts: { returned: suggestions.length },
  });
  return { ok: true, data: { suggestions } } as const;
}

/** BR-ANS-8. */
export function checkAnswerTool(input: In<"check_answer">) {
  return { ok: true, data: checkAnswer(input.text, input.wordLimit) } as const;
}

/** BR-ANS-5 to BR-ANS-7. */
export function saveAnswerTool(input: In<"save_answer">, ctx: ToolContext) {
  return saveAnswer(ctx.db, input, ctx.now);
}
