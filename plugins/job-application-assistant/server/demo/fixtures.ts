// Fixture loaders shared by the demo programs and the fixture checks (U6 logical component L1).
// Every file is parsed through its schema (NFR design patterns 4.3); a failure throws with
// value-free problems.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { fixturesDir } from "./paths.js";
import {
  AnswerKeySchema,
  ApplicantSchema,
  ExpectationsFileSchema,
  FormCatalogSchema,
  MessagesFileSchema,
  PostingsFileSchema,
  QuestionnairesFileSchema,
  parseJsonWith,
  type Applicant,
  type ApplicantId,
} from "./schemas.js";

export const APPLICANT_IDS: readonly ApplicantId[] = ["a", "b", "c"];

/** Reads and parses one fixture file (path relative to fixtures/). */
export function readFixture<T>(
  schema: z.ZodType<T>,
  rel: string,
  fixtures: string = fixturesDir(),
): T {
  const parsed = parseJsonWith(
    schema,
    rel,
    readFileSync(join(fixtures, rel), "utf8"),
  );
  if (!parsed.ok) throw new Error(parsed.problems.join("\n"));
  return parsed.value;
}

export const readApplicant = (id: ApplicantId, fixtures?: string): Applicant =>
  readFixture(ApplicantSchema, `applicants/${id}/applicant.json`, fixtures);
export const readApplicants = (fixtures?: string): Applicant[] =>
  APPLICANT_IDS.map((id) => readApplicant(id, fixtures));
export const readCatalog = (fixtures?: string) =>
  readFixture(FormCatalogSchema, "forms.json", fixtures);
export const readAnswerKey = (fixtures?: string) =>
  readFixture(AnswerKeySchema, "answer-key.json", fixtures);
export const readMessages = (fixtures?: string) =>
  readFixture(MessagesFileSchema, "messages/messages.json", fixtures);
export const readPostings = (fixtures?: string) =>
  readFixture(PostingsFileSchema, "postings/postings.json", fixtures);
export const readQuestionnaires = (fixtures?: string) =>
  readFixture(
    QuestionnairesFileSchema,
    "postings/questionnaires.json",
    fixtures,
  );
export const readExpectations = (fixtures?: string) =>
  readFixture(ExpectationsFileSchema, "postings/expectations.json", fixtures);
