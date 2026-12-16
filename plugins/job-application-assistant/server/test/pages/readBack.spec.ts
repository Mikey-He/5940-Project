// read-back.js on every fixture form (U3-TEST-4, U3-SEC-2, U3-COMP-1; nfr-design-patterns.md 4).
// Values are typed or chosen with Playwright, the script runs unchanged through page.evaluate, and
// every value it returns is compared with what was filled: custom dropdowns, the 500 ms school
// search, React-style inputs, dates and uploads. A text area over 5,000 characters comes back
// `long` with no value, and hidden and password inputs are never returned.
/// <reference lib="dom" />
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixture.js";
import { catalog, fieldBox, fillField, PDF } from "./fill.js";

const SCRIPT = readFileSync(
  fileURLToPath(
    new URL("../../../skills/fill-application/read-back.js", import.meta.url),
  ),
  "utf8",
);

type Read = {
  label: string;
  section?: string;
  entryHeading?: string;
  type: string;
  value: string | null;
  long?: true;
};
const readBack = (page: Page): Promise<Read[]> =>
  page.evaluate(SCRIPT) as Promise<Read[]>;

/** Form 2 shows one step at a time; every step is shown so the whole form is read at once. */
async function showAll(page: Page): Promise<void> {
  await page.evaluate(() => {
    document
      .querySelectorAll(".page")
      .forEach((step) => step.removeAttribute("hidden"));
  });
}

for (const form of catalog.forms) {
  test(`${form.formId}: read-back.js returns every value that was filled (U3-TEST-4)`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.goto(`${form.path}?applicant=a`);
    await showAll(page);
    const fields = form.pages.flatMap((p) => p.fields);

    // Before filling, every catalog field is read, blank.
    const empty = await readBack(page);
    for (const field of fields)
      expect(
        empty.some((r) => r.label === field.label),
        `${field.fieldId} is read`,
      ).toBe(true);

    const expected = new Map<string, string>();
    for (const field of fields) {
      const recorded = await fillField(page, field);
      expected.set(
        field.fieldId,
        recorded.file === undefined ? (recorded.value ?? "") : PDF.name,
      );
    }
    const read = await readBack(page);
    // Fields that share a label (a repeated entry, or "From *" in two sections) are matched in
    // page order, as Claude matches them by section and entry heading.
    const used = new Map<string, number>();
    for (const field of fields) {
      const n = used.get(field.label) ?? 0;
      used.set(field.label, n + 1);
      const match = read.filter((r) => r.label === field.label)[n];
      expect(match, `${field.fieldId} is read`).toBeDefined();
      expect(match?.value, field.fieldId).toBe(expected.get(field.fieldId));
      expect(match?.section, `${field.fieldId} has its section`).toMatch(/\S/);
    }
    // Entry headings come from the page: a repeated entry's fields carry "Education 1" and so on.
    if (fields.some((f) => f.repeat !== undefined))
      expect(read.some((r) => /\b1$/.test(r.entryHeading ?? ""))).toBe(true);
  });
}

test("a text area over 5,000 characters is returned long with no value; 5,000 is returned whole (Q4 A)", async ({
  page,
}) => {
  const form = catalog.forms.find((f) => f.formId === "form-1");
  const field = form?.pages[0]?.fields.find(
    (f) => f.control === "word_limited_question",
  );
  if (form === undefined || field === undefined)
    throw new Error("form-1 has no text area");
  await page.goto(`${form.path}?applicant=a`);
  const area = fieldBox(page, field.fieldId).locator("textarea");
  await area.fill("a".repeat(5_001));
  const long = (await readBack(page)).find((r) => r.label === field.label);
  expect(long).toEqual(
    expect.objectContaining({ type: "textarea", value: null, long: true }),
  );
  await area.fill("b".repeat(5_000));
  const whole = (await readBack(page)).find((r) => r.label === field.label);
  expect(whole?.value).toBe("b".repeat(5_000));
  expect(whole?.long).toBeUndefined();
});

test("hidden inputs, password fields and hidden steps are never returned (U3-SEC-2)", async ({
  page,
}) => {
  const form = catalog.forms.find((f) => f.formId === "form-2");
  if (form === undefined) throw new Error("no form-2");
  await page.goto(`${form.path}?applicant=a`);
  await page.evaluate(() => {
    const section = document.querySelector("section");
    if (section === null) throw new Error("no section");
    section.insertAdjacentHTML(
      "beforeend",
      `<label for="t-secret">Secret word</label><input id="t-secret" type="password" value="hunter2">
       <label for="t-token">Token</label><input id="t-token" type="hidden" value="abc">`,
    );
  });
  const read = await readBack(page);
  expect(read.map((r) => r.label)).not.toContain("Secret word");
  expect(read.map((r) => r.label)).not.toContain("Token");
  expect(JSON.stringify(read)).not.toContain("hunter2");
  // Only the shown step is read: form 2's later steps are hidden.
  const later = form.pages[1]?.fields[0];
  if (later === undefined) throw new Error("form-2 has one step");
  expect(read.map((r) => r.label)).not.toContain(later.label);
});

test("the script changes nothing on the page", async ({ page }) => {
  const form = catalog.forms.find((f) => f.formId === "form-1");
  if (form === undefined) throw new Error("no form-1");
  await page.goto(`${form.path}?applicant=a`);
  const html = () => page.evaluate(() => document.documentElement.outerHTML);
  const before = await html();
  await readBack(page);
  expect(await html()).toBe(before);
});
