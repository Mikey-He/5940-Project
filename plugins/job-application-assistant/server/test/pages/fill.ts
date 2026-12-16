// Filling fixture fields the way a person does, for the page tests. Each fill returns what the
// page should record for the field (frontend-components.md section 2, "What the page records").
/// <reference lib="dom" />
import type { Locator, Page } from "@playwright/test";
import { readCatalog } from "../../demo/fixtures.js";
import type { FixtureField, FormCatalog } from "../../demo/schemas.js";
import { expect } from "./fixture.js";

export const catalog: FormCatalog = readCatalog();
export type CatalogForm = FormCatalog["forms"][number];

export const SCHOOL = "Calloway Institute of Technology";
export const PDF = {
  name: "resume.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n% synthetic test file\n"),
};

export function formOf(formId: string): CatalogForm {
  const form = catalog.forms.find((f) => f.formId === formId);
  if (form === undefined) throw new Error(`No form ${formId} in the catalog.`);
  return form;
}

export function fieldBox(page: Page, fieldId: string): Locator {
  return page.locator(`[data-field-id="${fieldId}"]`);
}

/** The labelled control of a field: the element whose accessible name is the field's label. */
export function namedControl(page: Page, field: FixtureField): Locator {
  const box = fieldBox(page, field.fieldId);
  switch (field.control) {
    case "three_box_date":
    case "month_year_date":
    case "sponsorship_radio":
      return box;
    case "custom_dropdown":
      return box.locator(".dropdown-button");
    default:
      return box.locator("input, select, textarea").first();
  }
}

export type Recorded = {
  value?: string;
  file?: { name: string; size: number };
};

/** Fills one field with a test value and returns what the page should record for it. */
export async function fillField(
  page: Page,
  field: FixtureField,
): Promise<Recorded> {
  const box = fieldBox(page, field.fieldId);
  switch (field.control) {
    case "three_box_date":
      await box.getByLabel("Month").fill("06");
      await box.getByLabel("Day").fill("15");
      await box.getByLabel("Year").fill("2027");
      return { value: "2027-06-15" };
    case "month_year_date":
      await box.getByLabel("Month").fill("05");
      await box.getByLabel("Year").fill("2026");
      return { value: "2026-05" };
    case "sponsorship_radio":
      await box.getByLabel("No").check();
      return { value: "No" };
    case "file_upload":
      await box.locator('input[type="file"]').setInputFiles(PDF);
      return { file: { name: PDF.name, size: PDF.buffer.length } };
    case "searchable_school": {
      const input = box.getByRole("combobox");
      await input.pressSequentially("Calloway");
      const option = page.getByRole("option", { name: SCHOOL });
      await expect(option).toBeVisible();
      if ((await input.getAttribute("data-select")) === "enter")
        await input.press("Enter");
      else await option.click();
      await expect(input).toHaveValue(SCHOOL);
      return { value: SCHOOL };
    }
    case "custom_dropdown": {
      await box.locator(".dropdown-button").click();
      const option = page.getByRole("listbox").getByRole("option").first();
      const label = (await option.textContent()) ?? "";
      await option.click();
      await expect(box.locator(".dropdown-value")).toHaveText(label);
      return { value: label };
    }
    case "plain_select": {
      const select = box.locator("select");
      await expect(select).toBeEnabled();
      const label = (await select.locator("option").nth(1).textContent()) ?? "";
      await select.selectOption({ label });
      return { value: label };
    }
    case "word_limited_question": {
      const text = "I enjoy turning messy data into clear answers.";
      await box.locator("textarea").fill(text);
      return { value: text };
    }
    default: {
      const text = `Test ${field.fieldId}`;
      await box.locator("input").fill(text);
      return { value: text };
    }
  }
}

export type Expected = {
  values: Record<string, string>;
  files: Record<string, { name: string; size: number }>;
};

/** Fills every catalog field of one page, in catalog order. */
export async function fillPage(
  page: Page,
  fields: readonly FixtureField[],
  into: Expected,
): Promise<void> {
  for (const field of fields) {
    const recorded = await fillField(page, field);
    if (recorded.value !== undefined)
      into.values[field.fieldId] = recorded.value;
    if (recorded.file !== undefined) into.files[field.fieldId] = recorded.file;
  }
}
