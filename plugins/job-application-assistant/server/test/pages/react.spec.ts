// React-style inputs (BR-FORM-4; nfr-design-patterns.md section 5.1; U6-TEST-2): typing is kept,
// a value set through el.value is put back on the next render (with or without an input event),
// and the browser's native setter followed by an input event is kept.
/// <reference lib="dom" />
import { expect, test } from "./fixture.js";

test.beforeEach(async ({ page }) => {
  await page.goto("/form-2.html?applicant=a");
});

const FIELD = "#f-contact-first_name";
const OTHER = "#f-contact-email";

test("a typed value is kept", async ({ page }) => {
  await page.locator(FIELD).pressSequentially("Typed");
  await page.locator(OTHER).focus();
  await expect(page.locator(FIELD)).toHaveValue("Typed");
});

test("a value set through el.value without an event is put back on the next render", async ({
  page,
}) => {
  await page.locator(FIELD).fill("Typed");
  await page.locator(FIELD).evaluate((el: HTMLInputElement) => {
    el.value = "Set by script";
  });
  await expect(page.locator(FIELD)).toHaveValue("Set by script");
  await page.locator(OTHER).focus();
  await expect(page.locator(FIELD)).toHaveValue("Typed");
});

test("a value set through el.value with an input event is put back as well", async ({
  page,
}) => {
  await page.locator(FIELD).fill("Typed");
  await page.locator(FIELD).evaluate((el: HTMLInputElement) => {
    el.value = "Set by script";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator(OTHER).focus();
  await expect(page.locator(FIELD)).toHaveValue("Typed");
});

test("the native setter followed by an input event is kept", async ({
  page,
}) => {
  await page.locator(FIELD).fill("Typed");
  await page.locator(FIELD).evaluate((el: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    setter?.call(el, "Native");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator(OTHER).focus();
  await expect(page.locator(FIELD)).toHaveValue("Native");
});
