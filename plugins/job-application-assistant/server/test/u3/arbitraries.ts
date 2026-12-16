// U3 generators (U3-TEST-2): pages with numbered or unnumbered repeated sections and the profile
// they are planned against, sensitive questions, and rules keyed by a field's fingerprint.
import fc from "fast-check";
import type { Field, Profile, Rule } from "../../src/types.js";
import { controlFingerprint } from "../../src/core/fingerprint.js";
import {
  IMMIGRATION_PHRASES,
  SENSITIVE_PHRASES,
} from "../../src/core/sensitive.js";

type Kind = "education" | "experience";

/** Labels of one entry per kind, each mapped to its index-free profile key in its section. */
export const ENTRY_LABELS: Readonly<
  Record<Kind, readonly (readonly [label: string, key: string])[]>
> = {
  education: [
    ["School *", "school"],
    ["Degree", "degree"],
    ["Field of study", "major"],
  ],
  experience: [
    ["Company", "company"],
    ["Job title", "title"],
    ["End date", "end_date"],
  ],
};

const SECTION_HEADING: Readonly<Record<Kind, string>> = {
  education: "Education",
  experience: "Work Experience",
};

/** A distinct profile value per key, never equal to another and never an option label. */
export const valueFor = (key: string): string => `value of ${key}`;

export type GeneratedPage = {
  fields: Field[];
  profile: Profile;
  /** The entry each repeated field belongs to, by ref (BR-ENT-1). */
  entryOf: Map<string, number>;
  /** The flattened profile key each repeated field fills, by ref. */
  keyOf: Map<string, string>;
  pageEntries: Record<Kind, number>;
  profileEntries: Record<Kind, number>;
};

const kindPartArb = fc.record({
  page: fc.integer({ min: 0, max: 3 }),
  profile: fc.integer({ min: 0, max: 3 }),
  numbered: fc.boolean(),
});

/** P-U3-5: a page with a contact part and repeated sections, and the profile planned against. */
export const generatedPageArb: fc.Arbitrary<GeneratedPage> = fc
  .record({ education: kindPartArb, experience: kindPartArb })
  .map((parts) => {
    const fields: Field[] = [
      {
        ref: "c-first",
        label: "First name",
        section: "Contact information",
        type: "text",
      },
      {
        ref: "c-email",
        label: "Email *",
        section: "Contact information",
        type: "text",
      },
    ];
    const profile: Profile = {
      "contact.first_name": valueFor("contact.first_name"),
      "contact.email": valueFor("contact.email"),
    };
    const entryOf = new Map<string, number>();
    const keyOf = new Map<string, string>();
    for (const kind of ["education", "experience"] as const) {
      const part = parts[kind];
      for (let e = 0; e < part.profile; e++)
        for (const [, key] of ENTRY_LABELS[kind]) {
          const flat = `${kind}[${e}].${key}`;
          profile[flat] = valueFor(flat);
        }
      for (let e = 0; e < part.page; e++)
        for (const [label, key] of ENTRY_LABELS[kind]) {
          const ref = `${kind}-${e}-${key}`;
          const field: Field = {
            ref,
            label,
            section: SECTION_HEADING[kind],
            type: "text",
          };
          if (part.numbered)
            field.entryHeading = `${SECTION_HEADING[kind]} ${e + 1}`;
          fields.push(field);
          entryOf.set(ref, e);
          keyOf.set(ref, `${kind}[${e}].${key}`);
        }
    }
    return {
      fields,
      profile,
      entryOf,
      keyOf,
      pageEntries: {
        education: parts.education.page,
        experience: parts.experience.page,
      },
      profileEntries: {
        education: parts.education.profile,
        experience: parts.experience.profile,
      },
    };
  });

const phraseText = (words: readonly string[]) => words.join(" ");
const sensitivePhrases: string[] = [
  ...IMMIGRATION_PHRASES.map(phraseText),
  ...Object.values(SENSITIVE_PHRASES).flatMap((list) => list.map(phraseText)),
];

/** A question label containing at least one sensitive or immigration phrase. */
export const sensitiveLabelArb = fc
  .tuple(
    fc.constantFrom(...sensitivePhrases),
    fc.constantFrom("", "What is your", "Please state your", "Do you have a"),
    fc.constantFrom("", "?", " *", " (optional)"),
  )
  .map(([phrase, before, after]) =>
    `${before} ${phrase}${after}`.trim().slice(0, 300),
  );

/** An enabled rule for the field, filling the contact email (always resolvable when set). */
export function ruleFor(field: Field, id = "rule_1"): Rule {
  return {
    id,
    controlFingerprint: controlFingerprint(field),
    label: field.label,
    fieldType: field.type,
    steps: [
      { type: "type", target: "control", value: "{{profile.contact.email}}" },
      { type: "read_back", target: "control" },
    ],
    enabled: true,
  };
}

/** Rules for every field, by fingerprint. */
export function rulesFor(fields: readonly Field[]): Map<string, Rule> {
  return new Map(
    fields.map((f, i) => {
      const r = ruleFor(f, `rule_${i}`);
      return [r.controlFingerprint, r];
    }),
  );
}
