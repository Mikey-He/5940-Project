// Fingerprints (U1 plan step 7): P6, P7 and the BR-FP-4 examples.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  FINGERPRINT_VERSION,
  canonicalJson,
  controlFingerprint,
  pageFingerprint,
} from "../src/core/fingerprint.js";
import { SYNONYM_TABLE } from "../src/core/labels.js";
import type { Field, Section } from "../src/types.js";
import {
  controlStructureArb,
  fieldArb,
  fieldTypeArb,
  headingOf,
  hostArb,
  pathArb,
  refArb,
} from "./arbitraries.js";
import { check } from "./pbt.js";

const CF = /^cf_[0-9a-f]{16}$/;
const PF = /^pf_[0-9a-f]{16}$/;

describe("canonicalJson", () => {
  it("sorts keys at every level and writes no spaces", () => {
    expect(
      canonicalJson({ b: 1, a: { d: null, c: [2, { f: "x", e: true }] } }),
    ).toBe('{"a":{"c":[2,{"e":true,"f":"x"}],"d":null},"b":1}');
  });
});

describe("controlFingerprint (BR-FP-1 to BR-FP-4)", () => {
  it("is version 1", () => {
    expect(FINGERPRINT_VERSION).toBe(1);
  });

  it("School and University in education give the same fingerprint", () => {
    const a = controlFingerprint({
      ref: "a",
      label: "School *",
      section: "Education",
      type: "text",
    });
    const b = controlFingerprint({
      ref: "b",
      label: "University",
      section: "Education 2",
      type: "text",
    });
    expect(a).toBe(b);
    expect(a).toMatch(CF);
  });

  it("End date under education and under work experience never match", () => {
    const edu = controlFingerprint({
      ref: "a",
      label: "End date",
      section: "Education",
      type: "date",
    });
    const work = controlFingerprint({
      ref: "a",
      label: "End date",
      section: "Work Experience 1",
      type: "date",
    });
    expect(edu).not.toBe(work);
  });

  it("an unclear shared label carries its heading", () => {
    const under = (section?: string) =>
      controlFingerprint({
        ref: "a",
        label: "End date",
        type: "date",
        ...(section === undefined ? {} : { section }),
      });
    expect(under("Dates")).toBe(under("dates 2"));
    expect(under("Dates")).not.toBe(under());
  });

  it("ignores the ref, options and word limit", () => {
    const base: Field = { ref: "a", label: "Email", type: "text" };
    expect(
      controlFingerprint({ ...base, ref: "zzz", options: ["x"], wordLimit: 5 }),
    ).toBe(controlFingerprint(base));
  });

  it("uses optionCount only for select and radio (BR-FP-2)", () => {
    const fp = (type: Field["type"], optionCount: number) =>
      controlFingerprint({
        ref: "a",
        label: "Country",
        type,
        structure: { role: "listbox", tag: "div", optionCount },
      });
    expect(fp("combobox", 3)).toBe(fp("combobox", 200));
    expect(fp("select", 3)).not.toBe(fp("select", 200));
    expect(fp("radio", 2)).not.toBe(fp("radio", 3));
  });

  it("P6: within one section every synonym of a key gives the same fingerprint; another type gives another", () => {
    const keyed = fc.constantFrom(...SYNONYM_TABLE).chain((row) => {
      const section = row.key.split(".")[0] as Section;
      return fc.tuple(
        fc.constantFrom(...row.labels),
        fc.constantFrom(...row.labels),
        headingOf(section),
        headingOf(section),
      );
    });
    const types = fc
      .tuple(fieldTypeArb, fieldTypeArb)
      .filter(([a, b]) => a !== b);
    check(
      fc.property(
        keyed,
        types,
        fc.option(controlStructureArb, { nil: undefined }),
        refArb,
        ([l1, l2, h1, h2], [t1, t2], structure, ref) => {
          const extra = structure === undefined ? {} : { structure };
          const a = controlFingerprint({
            ref,
            label: l1,
            section: h1,
            type: t1,
            ...extra,
          });
          const b = controlFingerprint({
            ref: `${ref}x`,
            label: l2,
            section: h2,
            type: t1,
            ...extra,
          });
          const c = controlFingerprint({
            ref,
            label: l1,
            section: h1,
            type: t2,
            ...extra,
          });
          expect(a).toMatch(CF);
          expect(a).toBe(b);
          expect(c).not.toBe(a);
        },
      ),
    );
  });

  it("always has the cf_ format", () => {
    check(
      fc.property(fieldArb, (field) => {
        expect(controlFingerprint(field)).toMatch(CF);
      }),
    );
  });
});

describe("pageFingerprint (BR-FP-5, BR-FP-6, BR-FP-9)", () => {
  const fields: Field[] = [
    { ref: "1", label: "Email", section: "Contact", type: "text" },
    { ref: "2", label: "School", section: "Education", type: "text" },
  ];

  it("drops the query string, fragment and trailing slash, and ignores host case", () => {
    const base = pageFingerprint("https://jobs.example.com/apply/42", fields);
    expect(base).toMatch(PF);
    expect(
      pageFingerprint("https://JOBS.Example.com/apply/42/?step=2#top", fields),
    ).toBe(base);
    expect(
      pageFingerprint("https://jobs.example.com/apply/43", fields),
    ).not.toBe(base);
    expect(
      pageFingerprint("https://other.example.com/apply/42", fields),
    ).not.toBe(base);
  });

  it("keeps duplicate controls", () => {
    const one = pageFingerprint("https://a.example/x", [fields[0] as Field]);
    const two = pageFingerprint("https://a.example/x", [
      fields[0] as Field,
      fields[0] as Field,
    ]);
    expect(one).not.toBe(two);
  });

  it("refuses anything but http and https", () => {
    for (const url of [
      "file:///C:/form.html",
      "ftp://a.example/x",
      "javascript:void(0)",
    ]) {
      expect(() => pageFingerprint(url, fields)).toThrow(TypeError);
    }
  });

  it("P7: shuffling fields or adding a query string or fragment does not change it", () => {
    const page = fc
      .array(fieldArb, { minLength: 1, maxLength: 12 })
      .chain((list) =>
        fc.tuple(
          fc.constant(list),
          fc.shuffledSubarray(list, {
            minLength: list.length,
            maxLength: list.length,
          }),
        ),
      );
    const suffix = fc.tuple(
      fc.option(fc.stringMatching(/^[A-Za-z0-9=&_-]{0,20}$/), {
        nil: undefined,
      }),
      fc.option(fc.stringMatching(/^[A-Za-z0-9_-]{0,12}$/), { nil: undefined }),
      fc.boolean(),
    );
    check(
      fc.property(
        fc.constantFrom("http", "https"),
        hostArb,
        pathArb,
        page,
        suffix,
        (scheme, host, path, [list, shuffled], [query, fragment, slash]) => {
          const url = `${scheme}://${host}${path}`;
          let variant = `${scheme}://${host.toUpperCase()}${path}${slash && path !== "/" ? "/" : ""}`;
          if (query !== undefined) variant += `?${query}`;
          if (fragment !== undefined) variant += `#${fragment}`;
          const a = pageFingerprint(url, list);
          expect(a).toMatch(PF);
          expect(pageFingerprint(variant, shuffled)).toBe(a);
        },
      ),
    );
  });
});
