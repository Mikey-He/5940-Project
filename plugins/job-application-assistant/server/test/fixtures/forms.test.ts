// BR-CHK-2 and BR-CHK-4: the pages match the catalog, every hard control is on two forms, and
// the variant differs from form 3 only in the school control (U6-TEST-3).
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalogProblems, htmlFields } from "../../demo/checks.js";
import { readCatalog } from "../../demo/fixtures.js";
import { HardControlSchema } from "../../demo/schemas.js";
import { FORMS_DIR, readText } from "./files.js";

const catalog = readCatalog();
const pageOf = (path: string) => readText(`forms${path}`);

describe("BR-CHK-2: pages and catalog agree", () => {
  it.each(catalog.forms.map((f) => [f.formId, f] as const))(
    "%s",
    (_id, form) => {
      expect(
        catalogProblems(`forms${form.path}`, form, pageOf(form.path)),
      ).toEqual([]);
    },
  );

  it("every form page in fixtures/forms/ is in the catalog", () => {
    const pages = readdirSync(FORMS_DIR).filter((f) =>
      /^form-.*\.html$/.test(f),
    );
    expect(pages.map((p) => `/${p}`).sort()).toEqual(
      catalog.forms.map((f) => f.path).sort(),
    );
  });

  it("each page names its own form", () => {
    for (const form of catalog.forms) {
      expect(pageOf(form.path)).toContain(`data-form-id="${form.formId}"`);
    }
  });

  it("the stop pages and the index show no form fields (BR-FORM-8)", () => {
    for (const page of ["sign-in.html", "verify-human.html", "index.html"]) {
      expect(htmlFields(readText(`forms/${page}`))).toEqual([]);
    }
    expect(readText("forms/sign-in.html")).toContain(
      'data-stop-page="sign-in"',
    );
    expect(readText("forms/verify-human.html")).toContain(
      'data-stop-page="verify-human"',
    );
  });

  it("loads nothing from another host and runs no inline script (BR-FORM-12)", () => {
    for (const page of readdirSync(FORMS_DIR).filter((f) =>
      f.endsWith(".html"),
    )) {
      const html = readText(`forms/${page}`);
      expect(html).not.toMatch(/(src|href)="(https?:)?\/\//);
      expect(html).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/);
      expect(html).not.toMatch(/\sstyle="|\son[a-z]+="/);
    }
  });
});

describe("BR-CHK-4: controls and the variant", () => {
  it("every hard control appears on at least two forms (BR-FORM-2)", () => {
    const base = catalog.forms.filter((f) => f.variantOf === undefined);
    for (const control of HardControlSchema.options) {
      const forms = base.filter((f) =>
        f.pages.some((p) => p.fields.some((x) => x.control === control)),
      );
      expect(forms.length, control).toBeGreaterThanOrEqual(2);
    }
  });

  it("the variant's catalog entry equals form 3's apart from its name", () => {
    const form3 = catalog.forms.find((f) => f.formId === "form-3");
    const changed = catalog.forms.find((f) => f.formId === "form-3-changed");
    expect(changed?.variantOf).toBe("form-3");
    expect(changed?.pages).toEqual(form3?.pages);
    expect(changed?.employer).toBe(form3?.employer);
    expect(changed?.role).toBe(form3?.role);
  });

  it("the variant's page differs from form 3's only in the school combobox (BR-FORM-10)", () => {
    const form3 = pageOf("/form-3.html");
    const changed = pageOf("/form-3-changed.html");
    expect(changed).toContain('data-min-chars="3" data-select="enter"');
    const undo = changed
      .replace(/ aria-describedby="f-education-0-school-hint"/, "")
      .replace(/ data-min-chars="3" data-select="enter"/, "")
      .replace(
        /\n *<p class="hint" id="f-education-0-school-hint">[^<]*<\/p>/,
        "",
      )
      .replace('data-form-id="form-3-changed"', 'data-form-id="form-3"');
    expect(undo).toBe(form3);
  });
});
