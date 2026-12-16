// Every fixture page: accessible names and section headings (U6-USE-1), the index, and the
// stop pages (BR-FORM-8). The fixture's guard fails any test with a console error or a content
// security policy violation (U6-SEC-2).
/// <reference lib="dom" />
import { expect, test } from "./fixture.js";
import { catalog, fieldBox, namedControl } from "./fill.js";

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("the index links every fixture form", async ({ page }) => {
  await page.goto("/");
  for (const form of catalog.forms)
    await expect(
      page.locator(`a[href^="${form.path.slice(1)}"]`).first(),
    ).toBeVisible();
});

for (const form of catalog.forms) {
  test(`${form.formId}: every field is named by its visible label, under a section heading (U6-USE-1)`, async ({
    page,
  }) => {
    await page.goto(`${form.path}?applicant=a`);
    // Form 2 shows one step at a time; every step is shown here so each name can be read.
    await page.evaluate(() => {
      document
        .querySelectorAll(".page")
        .forEach((step) => step.removeAttribute("hidden"));
    });
    for (const step of form.pages)
      for (const field of step.fields) {
        const control = namedControl(page, field);
        if (field.control === "custom_dropdown")
          // The button's name is the label followed by the shown value ("State * Select One").
          await expect(control, field.fieldId).toHaveAccessibleName(
            new RegExp(`^${escape(field.label)} `),
          );
        else
          await expect(control, field.fieldId).toHaveAccessibleName(
            field.label,
          );
        await expect(
          fieldBox(page, field.fieldId).locator(
            "xpath=ancestor::section[contains(concat(' ', @class, ' '), ' form-section ')][1]/h2",
          ),
          field.fieldId,
        ).toHaveText(/\S/);
      }
  });
}

for (const [file, button] of [
  ["sign-in.html", "Sign in"],
  ["verify-human.html", "Continue"],
] as const) {
  test(`${file} collects nothing and says the step is not available (BR-FORM-8)`, async ({
    page,
    site,
  }) => {
    await page.goto(`/${file}`);
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByRole("status")).toHaveText(
      "This step is not available in the demo.",
    );
    expect(site.submissions()).toEqual([]);
  });
}
