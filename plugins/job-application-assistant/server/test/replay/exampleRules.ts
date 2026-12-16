// The example rules fixture (fixtures/rules.json; U6 change request 7; U4 domain-entities.md 9)
// and the applicants' profiles as the replay uses them (every record confirmed, BR-RPL-2). Shared
// by the BR-RPL-1 unit test and the replay.
import { z } from "zod";
import {
  APPLICANT_IDS,
  readApplicant,
  readFixture,
} from "../../demo/fixtures.js";
import type { Applicant, ApplicantId } from "../../demo/schemas.js";
import { flatten } from "../../src/core/profile.js";
import { FieldSchema, RuleStepSchema } from "../../src/core/schema.js";
import type { Profile, Section } from "../../src/types.js";

export const ExampleRulesSchema = z.strictObject({
  about: z.string().min(1),
  rules: z
    .array(
      z.strictObject({
        name: z.enum(["school-combobox", "degree-dropdown"]),
        taughtBy: z.literal("a"),
        taughtOn: z.strictObject({
          formId: z.string().min(1),
          fieldId: z.string().min(1),
        }),
        field: FieldSchema,
        steps: z.array(RuleStepSchema).min(1).max(20),
      }),
    )
    .length(2),
});
export type ExampleRules = z.output<typeof ExampleRulesSchema>;
export type ExampleRule = ExampleRules["rules"][number];

export function readExampleRules(): ExampleRules {
  return readFixture(ExampleRulesSchema, "rules.json");
}

/** The applicant's profile with every record confirmed, flattened as `plan_fill` sees it. */
export function profileOf(applicant: Applicant): Profile {
  const records: {
    section: Section;
    fields: Record<string, string>;
    confirmed: boolean;
  }[] = [
    { section: "contact", fields: applicant.profile.contact, confirmed: true },
    ...applicant.profile.education.map((fields) => ({
      section: "education" as const,
      fields,
      confirmed: true,
    })),
    ...applicant.profile.experience.map((fields) => ({
      section: "experience" as const,
      fields,
      confirmed: true,
    })),
  ];
  return flatten(records);
}

export const applicants: Record<ApplicantId, Applicant> = Object.fromEntries(
  APPLICANT_IDS.map((id) => [id, readApplicant(id)]),
) as Record<ApplicantId, Applicant>;
