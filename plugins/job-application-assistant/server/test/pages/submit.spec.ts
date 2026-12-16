// Submit records what the page holds (U6-TEST-2, BR-SUB, BR-FORM-7), and form 2's step flow.
/// <reference lib="dom" />
import { expect, test } from "./fixture.js";
import { fieldBox, fillPage, formOf, type Expected } from "./fill.js";

const fresh = (): Expected => ({ values: {}, files: {} });

for (const formId of ["form-1", "form-3", "form-3-changed"]) {
  test(`${formId}: Submit records every field as the page holds it`, async ({
    page,
    site,
  }) => {
    const form = formOf(formId);
    await page.goto(`${form.path}?applicant=b`);
    const expected = fresh();
    for (const step of form.pages) await fillPage(page, step.fields, expected);
    await page.locator("button.submit").click();
    await expect(page.getByRole("status")).toHaveText("Application received.");
    const [saved, ...more] = site.submissions();
    expect(more).toEqual([]);
    expect(saved).toMatchObject({ formId, applicantId: "b", run: 1 });
    expect(saved?.values).toEqual(expected.values);
    expect(saved?.files).toEqual(expected.files);
    for (const n of Object.values(saved?.entries ?? {})) expect(n).toBe(1);
  });
}

test("form-1: an empty required field stops Submit, shows an alert and takes focus", async ({
  page,
  site,
}) => {
  await page.goto("/form-1.html?applicant=a");
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Some required fields are empty.",
  );
  await expect(
    fieldBox(page, "contact.full_name").getByRole("alert"),
  ).toHaveText("This field is required.");
  await expect(
    fieldBox(page, "contact.full_name").locator("input"),
  ).toBeFocused();
  expect(site.submissions()).toEqual([]);
});

test("form-1: without ?applicant= the page explains the address and nothing is written (BR-SUB-5)", async ({
  page,
  site,
  guard,
}) => {
  guard.allow(/status of 400/);
  const form = formOf("form-1");
  await page.goto(form.path);
  for (const step of form.pages) await fillPage(page, step.fields, fresh());
  await page.locator("button.submit").click();
  await expect(page.getByRole("status")).toHaveText(
    "This page needs ?applicant=a, b or c in its address.",
  );
  expect(site.submissions()).toEqual([]);
});

test("form-2: steps, Back, Review with Edit, and Submit with the React-style state", async ({
  page,
  site,
}) => {
  const form = formOf("form-2");
  await page.goto(`${form.path}?applicant=c`);
  const steps = page.locator(".page");
  const progress = page.locator(".progress li");
  const next = (i: number) =>
    steps.nth(i).getByRole("button", { name: "Save and Continue" });

  // Required fields stop Save and Continue.
  await next(0).click();
  await expect(steps.nth(0)).toBeVisible();
  await expect(steps.nth(1)).toBeHidden();
  await expect(steps.nth(0).getByRole("alert").first()).toHaveText(
    "This field is required.",
  );

  const expected = fresh();
  const [first, ...rest] = form.pages.filter((p) => p.fields.length > 0);
  if (first === undefined) throw new Error("form-2 has no fields");
  await fillPage(page, first.fields, expected);
  // A script assignment to a React-style input is not what the page holds.
  await page
    .locator("#f-contact-first_name")
    .evaluate((el: HTMLInputElement) => {
      el.value = "Set by script";
    });
  await next(0).click();
  await expect(steps.nth(1)).toBeVisible();
  await expect(progress.nth(1)).toHaveAttribute("aria-current", "step");
  await expect(progress.nth(0)).toHaveClass(/done/);

  await steps.nth(1).getByRole("button", { name: "Back" }).click();
  await expect(page.locator("#f-contact-first_name")).toHaveValue(
    expected.values["contact.first_name"] ?? "",
  );
  await next(0).click();

  for (const step of rest) {
    await fillPage(page, step.fields, expected);
    await next(step.pageIndex).click();
  }
  const review = page.locator("#review");
  await expect(review).toBeVisible();
  await expect(review).toContainText(
    expected.values["contact.first_name"] ?? "",
  );
  await review.getByRole("button", { name: "Edit My Information" }).click();
  await expect(steps.nth(0)).toBeVisible();
  for (let i = 0; i < rest.length + 1; i++) await next(i).click();

  await page.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Application received.");
  const [saved] = site.submissions();
  expect(saved).toMatchObject({ formId: "form-2", applicantId: "c" });
  expect(saved?.values).toEqual(expected.values);
  expect(saved?.files).toEqual(expected.files);
  expect(saved?.entries).toEqual({ education: 1, experience: 1 });
});
