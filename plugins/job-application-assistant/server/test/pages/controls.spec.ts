// The script-driven controls (U6-TEST-2; frontend-components.md section 2).
/// <reference lib="dom" />
import { expect, test } from "./fixture.js";
import { fieldBox, PDF, SCHOOL } from "./fill.js";

test.describe("dates", () => {
  test("the three-box date takes digits only, moves on when a box is full, and needs a real date", async ({
    page,
  }) => {
    await page.goto("/form-1.html?applicant=a");
    const box = fieldBox(page, "availability.start_date");
    await box.getByLabel("Month").pressSequentially("0a2");
    await expect(box.getByLabel("Month")).toHaveValue("02");
    await expect(box.getByLabel("Day")).toBeFocused();
    await page.keyboard.type("30");
    await expect(box.getByLabel("Year")).toBeFocused();
    await page.keyboard.type("2027");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(box.getByRole("alert")).toHaveText("This field is required.");
    await box.getByLabel("Day").fill("28");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(box.getByRole("alert")).toHaveCount(0);
  });

  test("the month-and-year date needs a month from 1 to 12", async ({
    page,
  }) => {
    await page.goto("/form-1.html?applicant=a");
    const box = fieldBox(page, "education[0].graduation_date");
    await box.getByLabel("Month").fill("13");
    await box.getByLabel("Year").fill("2026");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(box.getByRole("alert")).toHaveText("This field is required.");
    await box.getByLabel("Month").fill("12");
    await page.getByRole("button", { name: "Submit application" }).click();
    await expect(box.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("searchable school", () => {
  test("filters as you type, selects on click, and clears text that is not listed", async ({
    page,
  }) => {
    await page.goto("/form-2.html?applicant=a");
    await page.evaluate(() => {
      document
        .querySelectorAll(".page")
        .forEach((step) => step.removeAttribute("hidden"));
    });
    const input = fieldBox(page, "education[0].school").getByRole("combobox");
    await input.pressSequentially("Corn");
    await expect(input).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByRole("option", { name: "Cornell University" }),
    ).toBeVisible();
    await page.getByRole("option", { name: "Cornell University" }).click();
    await expect(input).toHaveValue("Cornell University");

    await input.fill("Nowhere State College");
    await input.blur();
    await expect(input).toHaveValue("");
  });

  test("on the changed form an option is chosen with Enter only", async ({
    page,
  }) => {
    await page.goto("/form-3-changed.html?applicant=a");
    const input = fieldBox(page, "education[0].school").getByRole("combobox");
    await input.pressSequentially("Calloway");
    const option = page.getByRole("option", { name: SCHOOL });
    await option.click();
    await expect(input).toHaveValue("Calloway");
    await input.press("Enter");
    await expect(input).toHaveValue(SCHOOL);
  });

  test("on the changed form a whole school name typed but not chosen with Enter is cleared (change request 9)", async ({
    page,
  }) => {
    await page.goto("/form-3-changed.html?applicant=a");
    const input = fieldBox(page, "education[0].school").getByRole("combobox");
    await input.pressSequentially(SCHOOL);
    await page.getByRole("option", { name: SCHOOL }).click();
    await expect(input).toHaveValue(SCHOOL);
    await input.blur();
    await expect(input).toHaveValue("");
  });
});

test("the custom dropdown opens its list in the field, works by keyboard and closes on Escape", async ({
  page,
}) => {
  await page.goto("/form-1.html?applicant=a");
  const box = fieldBox(page, "questions.heard_about");
  const button = box.locator(".dropdown-button");
  await expect(box.locator("select")).toHaveCount(0);
  await button.focus();
  await page.keyboard.press("ArrowDown");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(box.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  const second = box.getByRole("option").nth(1);
  await expect(second).toBeFocused();
  const chosen = (await second.textContent()) ?? "";
  await page.keyboard.press("Enter");
  await expect(box.locator(".dropdown-value")).toHaveText(chosen);
  await expect(box.getByRole("listbox")).toBeHidden();
  await button.click();
  await page.keyboard.press("Escape");
  await expect(box.getByRole("listbox")).toBeHidden();
  await expect(button).toBeFocused();
});

test("the word-limited question counts words and never cuts the text (BR-FORM-11)", async ({
  page,
}) => {
  await page.goto("/form-1.html?applicant=a");
  const box = fieldBox(page, "questions.why_us");
  await box.locator("textarea").fill("one two three");
  await expect(box.locator(".word-count")).toHaveText("3 / 100 words");
  const long = Array.from({ length: 101 }, (_, i) => `w${i}`).join(" ");
  await box.locator("textarea").fill(long);
  await expect(box.locator(".word-count")).toHaveText("101 / 100 words");
  await expect(box.locator(".word-count")).toHaveClass(/over/);
  await expect(box.locator("textarea")).toHaveValue(long);
});

test("the file upload shows the file name, and form 1 can paste text instead (BR-FORM-14)", async ({
  page,
}) => {
  await page.goto("/form-1.html?applicant=a");
  const box = fieldBox(page, "documents.resume");
  await box.locator('input[type="file"]').setInputFiles(PDF);
  await expect(box.locator(".file-name")).toHaveText(PDF.name);
  const toggle = box.locator("button.paste-toggle");
  await expect(toggle).toHaveText("Paste text instead");
  await toggle.click();
  await expect(box.getByLabel("Resume/CV text")).toBeVisible();
  await expect(box.getByLabel("Resume/CV text")).toBeFocused();
  await expect(box.locator(".upload")).toBeHidden();
  await expect(toggle).toHaveText("Upload a file instead");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(box.locator(".upload")).toBeVisible();
});

test("repeated education adds numbered entries and renumbers after a removal", async ({
  page,
}) => {
  await page.goto("/form-3.html?applicant=a");
  const add = page.getByRole("button", { name: "Add another school" });
  await add.click();
  await add.click();
  await expect(page.locator(".repeat .entry")).toHaveCount(3);
  await expect(fieldBox(page, "education[2].school")).toHaveCount(1);
  const third = fieldBox(page, "education[2].school").getByRole("combobox");
  await third.pressSequentially("Corn");
  await page.getByRole("option", { name: "Cornell University" }).click();
  await page
    .locator(".repeat .entry")
    .nth(1)
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(page.locator(".repeat .entry")).toHaveCount(2);
  await expect(fieldBox(page, "education[2].school")).toHaveCount(0);
  await expect(
    fieldBox(page, "education[1].school").getByRole("combobox"),
  ).toHaveValue("Cornell University");
  await expect(page.locator(".repeat .entry").nth(1).locator("h3")).toHaveText(
    / 2$/,
  );
});
