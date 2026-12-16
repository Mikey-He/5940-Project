// BR-CHK-1: every fixture JSON file parses against its schema (U6-TEST-3).
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  AnswerKeySchema,
  ApplicantSchema,
  ExpectationsFileSchema,
  FormCatalogSchema,
  MessagesFileSchema,
  PostingsFileSchema,
  QuestionnairesFileSchema,
  parseJsonWith,
} from "../../demo/schemas.js";
import { ExampleRulesSchema } from "../replay/exampleRules.js";
import { fixtureFiles, readText } from "./files.js";

// Widened to one schema type so each entry can go through parseJsonWith's generic parameter.
const SCHEMAS: Record<string, z.ZodType<unknown>> = {
  "forms.json": FormCatalogSchema,
  "answer-key.json": AnswerKeySchema,
  "applicants/a/applicant.json": ApplicantSchema,
  "applicants/b/applicant.json": ApplicantSchema,
  "applicants/c/applicant.json": ApplicantSchema,
  "messages/messages.json": MessagesFileSchema,
  "postings/postings.json": PostingsFileSchema,
  "postings/questionnaires.json": QuestionnairesFileSchema,
  "postings/expectations.json": ExpectationsFileSchema,
  // U6 change request 7: U4's example rules, also checked by test/u4/exampleRules.test.ts.
  "rules.json": ExampleRulesSchema,
};

describe("BR-CHK-1: fixture files parse against their schemas", () => {
  it.each(Object.entries(SCHEMAS))("%s", (rel, schema) => {
    const parsed = parseJsonWith(schema, rel, readText(rel));
    expect(parsed.ok ? [] : parsed.problems).toEqual([]);
  });

  it("has a schema for every JSON file under fixtures/", () => {
    const json = fixtureFiles().filter((f) => f.endsWith(".json"));
    expect(json.sort()).toEqual(Object.keys(SCHEMAS).sort());
  });

  it("each applicant file names its own applicant", () => {
    for (const id of ["a", "b", "c"]) {
      const rel = `applicants/${id}/applicant.json`;
      const parsed = parseJsonWith(ApplicantSchema, rel, readText(rel));
      expect(parsed.ok && parsed.value.applicantId).toBe(id);
    }
  });
});
