// Change request 3 behaviors (frontend-components.md section 7; BR-FORM-15, BR-KEY-7): a list
// added at the end of the body, results after a delay, options worded differently from the
// résumé, and State after Country.
/// <reference lib="dom" />
import { readAnswerKey } from "../../demo/fixtures.js";
import { expect, test } from "./fixture.js";
import { fieldBox, formOf, SCHOOL } from "./fill.js";

test.describe("list at the end of the body (form 2)", () => {
  test("opens a list as the last child of body, under its button, and removes it on choice", async ({
    page,
  }) => {
    await page.goto("/form-2.html?applicant=a");
    const box = fieldBox(page, "contact.state");
    const button = box.locator(".dropdown-button");
    await expect(box.getByRole("option")).toHaveCount(0);
    await button.click();
    const list = page.locator("body > :last-child");
    await expect(list).toHaveAttribute("role", "listbox");
    await expect(button).toHaveAttribute(
      "aria-controls",
      (await list.getAttribute("id")) ?? "",
    );
    await expect(button).toHaveAttribute("aria-expanded", "true");
    const b = await button.boundingBox();
    const l = await list.boundingBox();
    expect(
      Math.abs((l?.y ?? 0) - ((b?.y ?? 0) + (b?.height ?? 0))),
    ).toBeLessThan(4);
    expect(Math.abs((l?.x ?? 0) - (b?.x ?? 0))).toBeLessThan(2);
    await list.getByRole("option", { name: "New York", exact: true }).click();
    await expect(box.locator(".dropdown-value")).toHaveText("New York");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).not.toHaveAttribute("aria-controls");
  });

  test("closes on Escape and on a click outside, and marks the chosen option when reopened", async ({
    page,
  }) => {
    await page.goto("/form-2.html?applicant=a");
    const button = fieldBox(page, "contact.state").locator(".dropdown-button");
    await button.click();
    await page.getByRole("option", { name: "California", exact: true }).click();
    await button.focus();
    await page.keyboard.press("ArrowDown");
    await expect(
      page.getByRole("option", { name: "California", exact: true }),
    ).toBeFocused();
    await expect(
      page.getByRole("option", { name: "California", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(button).toBeFocused();
    await button.click();
    await page.locator("h1").first().click();
    await expect(page.getByRole("listbox")).toHaveCount(0);
  });

  test("every Select One dropdown on form 2 uses it, including in added entries", async ({
    page,
  }) => {
    await page.goto("/form-2.html?applicant=a");
    const dropdowns = page.locator('[data-control="custom_dropdown"]');
    const count = await dropdowns.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++)
      await expect(dropdowns.nth(i)).toHaveAttribute(
        "data-behavior",
        /^list_at_body_end(_unlinked)?$/,
      );
    await page.evaluate(() => {
      document
        .querySelectorAll(".page")
        .forEach((step) => step.removeAttribute("hidden"));
    });
    await page.locator('.add-entry[data-repeat="education"]').click();
    await fieldBox(page, "education[1].degree")
      .locator(".dropdown-button")
      .click();
    await expect(page.locator("body > :last-child")).toHaveAttribute(
      "id",
      "f-education-1-degree-list",
    );
  });
});

test.describe("a list at the end of the body with no link (change request 8, U4 BR-RSH-6)", () => {
  test("form 2's degree is the only unlinked dropdown, in the catalog and on the page", () => {
    const unlinked = formOf("form-2").pages.flatMap((p) =>
      p.fields
        .filter((f) => f.behavior === "list_at_body_end_unlinked")
        .map((f) => f.fieldId),
    );
    expect(unlinked).toEqual(["education[0].degree"]);
  });

  test("opens a listbox as the last child of body that the button never names, in every entry", async ({
    page,
  }) => {
    await page.goto("/form-2.html?applicant=a");
    await page.evaluate(() => {
      document
        .querySelectorAll(".page")
        .forEach((step) => step.removeAttribute("hidden"));
    });
    await page.locator('.add-entry[data-repeat="education"]').click();
    for (const fieldId of ["education[0].degree", "education[1].degree"]) {
      const box = fieldBox(page, fieldId);
      const button = box.locator(".dropdown-button");
      await button.click();
      const list = page.locator("body > :last-child");
      await expect(list, fieldId).toHaveAttribute("role", "listbox");
      await expect(button, fieldId).toHaveAttribute("aria-expanded", "true");
      await expect(button, fieldId).not.toHaveAttribute("aria-controls");
      await expect(button, fieldId).not.toHaveAttribute("aria-owns");
      await expect(page.getByRole("listbox"), fieldId).toHaveCount(1);
      const option = list.getByRole("option").nth(2);
      const label = ((await option.textContent()) ?? "").trim();
      await option.click();
      await expect(box.locator(".dropdown-value"), fieldId).toHaveText(label);
      await expect(page.getByRole("listbox"), fieldId).toHaveCount(0);
    }
  });
});

test.describe("names on the lists at the end of the body (checkpoint 3 manual check)", () => {
  // Why the earlier tests missed the missing names: the accessibility test reads each field's
  // button before any choice and never opens a list, so the options, which exist only while a
  // list is open, were never checked; and Playwright computes names by the W3C rules, which take
  // an option's name from its text and the button's from aria-labelledby. Claude in Chrome's
  // element tree reads aria-label instead, so this test checks the aria-label itself as well.
  const fields = formOf("form-2").pages.flatMap((p) =>
    p.fields.filter(
      (f) =>
        f.behavior === "list_at_body_end" ||
        f.behavior === "list_at_body_end_unlinked",
    ),
  );

  test("every option is named by its text, and the button names the chosen value", async ({
    page,
  }) => {
    expect(fields.length).toBeGreaterThan(0);
    await page.goto("/form-2.html?applicant=a");
    await page.evaluate(() => {
      document
        .querySelectorAll(".page")
        .forEach((step) => step.removeAttribute("hidden"));
    });
    for (const field of fields) {
      const button = fieldBox(page, field.fieldId).locator(".dropdown-button");
      await expect(button, field.fieldId).toHaveAttribute(
        "aria-label",
        `${field.label} Select One`,
      );
      await button.click();
      const list = page.locator("body > :last-child");
      const options = list.getByRole("option");
      const count = await options.count();
      expect(count, field.fieldId).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const option = options.nth(i);
        const text = ((await option.textContent()) ?? "").trim();
        expect(text, `${field.fieldId} option ${i}`).not.toBe("");
        await expect(option, `${field.fieldId} ${text}`).toHaveAttribute(
          "aria-label",
          text,
        );
        await expect(option, `${field.fieldId} ${text}`).toHaveAccessibleName(
          text,
        );
      }
      const last = options.nth(count - 1);
      const chosen = ((await last.textContent()) ?? "").trim();
      await last.click();
      const name = `${field.label} ${chosen}`;
      await expect(button, field.fieldId).toHaveAttribute("aria-label", name);
      await expect(button, field.fieldId).toHaveAccessibleName(name);
    }
  });

  test("form 2's State lists the 50 states and DC written out, in a list that scrolls", async ({
    page,
  }) => {
    await page.goto("/form-2.html?applicant=a");
    await fieldBox(page, "contact.state").locator(".dropdown-button").click();
    const list = page.locator("body > :last-child");
    const names = (await list.getByRole("option").allTextContents()).map((t) =>
      t.trim(),
    );
    expect(names).toHaveLength(51);
    expect(names).toEqual(
      expect.arrayContaining(["New York", "District of Columbia", "Wyoming"]),
    );
    expect(names.every((n) => n.length > 2)).toBe(true);
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(
      true,
    );
  });
});

test.describe("results after a delay (form 1 school)", () => {
  test("shows Searching… first and the results only after typing has stopped for 500 ms", async ({
    page,
  }) => {
    await page.goto("/form-1.html?applicant=a");
    const box = fieldBox(page, "education[0].school");
    const input = box.getByRole("combobox");
    await expect(box).toHaveAttribute("data-delay-ms", "500");
    await input.pressSequentially("Callo");
    const typedAt = Date.now();
    await expect(box.locator(".search-status")).toHaveText("Searching…");
    await expect(
      box.getByRole("listbox", { includeHidden: true }),
    ).toBeHidden();
    // Enter before the results does nothing.
    await input.press("Enter");
    await expect(input).toHaveValue("Callo");
    const option = page.getByRole("option", { name: SCHOOL });
    await expect(option).toBeVisible();
    expect(Date.now() - typedAt).toBeGreaterThanOrEqual(400);
    await expect(box.locator(".search-status")).toHaveText("");
    await option.click();
    await expect(input).toHaveValue(SCHOOL);
  });

  test("more typing restarts the wait", async ({ page }) => {
    await page.goto("/form-1.html?applicant=a");
    const input = fieldBox(page, "education[0].school").getByRole("combobox");
    await input.pressSequentially("Cal");
    await page.waitForTimeout(300);
    await input.pressSequentially("lo");
    await page.waitForTimeout(300);
    await expect(page.getByRole("option", { name: SCHOOL })).toHaveCount(0);
    await expect(page.getByRole("option", { name: SCHOOL })).toBeVisible();
  });
});

test.describe("options worded differently, and State after Country (form 1)", () => {
  test("State is disabled until a Country is chosen, and a new Country clears it", async ({
    page,
  }) => {
    await page.goto("/form-1.html?applicant=a");
    const country = fieldBox(page, "contact.country").locator("select");
    const state = fieldBox(page, "contact.state").locator("select");
    await expect(fieldBox(page, "contact.state")).toHaveAttribute(
      "data-depends-on",
      "contact.country",
    );
    await expect(state).toBeDisabled();
    await expect(state.locator("option")).toHaveText([
      "Select a country first",
    ]);
    await country.selectOption("United States");
    await expect(state).toBeEnabled();
    await state.selectOption("New York");
    await country.selectOption("Canada");
    await expect(state).toHaveValue("");
    await expect(state.locator("option").nth(1)).toHaveText("Alberta");
    await country.selectOption("");
    await expect(state).toBeDisabled();
  });

  test("the answer key's expected option is in the page's list for every applicant (BR-KEY-7)", async ({
    page,
  }) => {
    await page.goto("/form-1.html?applicant=a");
    const country = fieldBox(page, "contact.country").locator("select");
    await country.selectOption("United States");
    const fields = new Set(
      formOf("form-1").pages.flatMap((p) =>
        p.fields
          .filter((f) => f.control === "plain_select")
          .map((f) => f.fieldId),
      ),
    );
    const decisions = readAnswerKey().decisions.filter(
      (d) =>
        d.formId === "form-1" &&
        fields.has(d.fieldId) &&
        d.kind === "value" &&
        typeof d.expected === "string",
    );
    expect(decisions.map((d) => d.fieldId)).toEqual(
      expect.arrayContaining([
        "contact.country",
        "contact.state",
        "education[0].degree",
      ]),
    );
    for (const d of decisions) {
      const options = await fieldBox(page, d.fieldId)
        .locator("option")
        .allTextContents();
      expect(options, `${d.applicantId} ${d.fieldId}`).toContain(d.expected);
    }
    const degrees = await fieldBox(page, "education[0].degree")
      .locator("option")
      .allTextContents();
    expect(degrees).toEqual(expect.arrayContaining(["BA", "MS", "MPS"]));
    expect(degrees.some((o) => o.startsWith("Bachelor of"))).toBe(false);
    const states = await fieldBox(page, "contact.state")
      .locator("option")
      .allTextContents();
    expect(states).toContain("New York");
    expect(states).not.toContain("NY");
  });
});
