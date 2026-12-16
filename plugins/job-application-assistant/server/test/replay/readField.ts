// The field reading rules (U4 nfr-design-patterns.md 6.1; Code Generation plan Question 1 A), in
// code. The teach-a-fix skill gives Claude the same rules in words, so Claude's reading and the
// replay's give the same control fingerprint. Change a rule here and in the skill together, and
// regenerate the fields in fixtures/rules.json.
/// <reference lib="dom" />
import type { Locator } from "@playwright/test";
import type { Field } from "../../src/types.js";

/**
 * Reads one field from its box (the element holding one question) as U1's `Field`. With
 * `entryHeading`, it also reads the fill skill's entry heading (U3 domain-entities.md 3): the last
 * heading inside the section, other than the section's own `h2`, that comes before the control.
 * Teach-a-fix does not read it, so the fields in fixtures/rules.json have none.
 */
export async function readField(
  box: Locator,
  ref = "replay",
  options: { entryHeading?: boolean } = {},
): Promise<Field> {
  const read = await box.evaluate(
    (el: Element, withHeading: boolean): Omit<Field, "ref"> => {
      const clean = (t: string | null | undefined): string =>
        (t ?? "").replace(/\s+/g, " ").trim();

      // The control: the list-opening element, else a group, else the input, select or textarea.
      const popup = el.querySelector('[aria-haspopup="listbox"]');
      const groupSelector = '[role="group"], [role="radiogroup"], fieldset';
      const group = el.matches(groupSelector)
        ? el
        : el.querySelector(groupSelector);
      const control: Element | null =
        popup ?? group ?? el.querySelector("input, select, textarea");
      if (control === null) throw new Error("no control in this field");
      const tag = control.tagName.toLowerCase();
      const isGroup = control === group;
      const inputs = isGroup
        ? Array.from(control.querySelectorAll("input"))
        : [];
      const radios = inputs.filter((i) => i.type === "radio");

      // The label: <label for>, else the first element aria-labelledby names; never aria-label.
      const doc = control.ownerDocument;
      let label = "";
      const id = control.getAttribute("id");
      const forLabel =
        id === null
          ? null
          : Array.from(doc.querySelectorAll("label")).find(
              (l) => l.htmlFor === id,
            );
      if (forLabel !== undefined && forLabel !== null)
        label = clean(forLabel.textContent);
      else {
        const first = (control.getAttribute("aria-labelledby") ?? "")
          .split(/\s+/)
          .filter(Boolean)[0];
        const named = first === undefined ? null : doc.getElementById(first);
        if (named !== null) label = clean(named.textContent);
        else if (tag === "fieldset")
          label = clean(control.querySelector("legend")?.textContent);
      }

      // The section: the h2 of the smallest enclosing part of the form that has one.
      let section: string | undefined;
      let entryHeading: string | undefined;
      for (let p = el.parentElement; p !== null; p = p.parentElement) {
        const h2 = Array.from(p.children).find((c) => c.tagName === "H2");
        if (h2 !== undefined) {
          section = clean(h2.textContent);
          const before = Array.from(
            p.querySelectorAll("h1, h2, h3, h4, h5, h6"),
          ).filter(
            (h) =>
              h !== h2 &&
              (h.compareDocumentPosition(control) &
                Node.DOCUMENT_POSITION_FOLLOWING) !==
                0,
          );
          const last = before[before.length - 1];
          if (last !== undefined) entryHeading = clean(last.textContent);
          break;
        }
      }

      // The type and the structure.
      const inputType =
        control instanceof HTMLInputElement ? control.type : undefined;
      const roleAttr = control.getAttribute("role");
      let type: Field["type"];
      if (tag === "select") type = "select";
      else if (
        roleAttr === "combobox" ||
        control.getAttribute("aria-haspopup") === "listbox"
      )
        type = "combobox";
      else if (isGroup) type = radios.length > 0 ? "radio" : "date";
      else if (inputType === "date") type = "date";
      else if (inputType === "radio") type = "radio";
      else if (inputType === "checkbox") type = "checkbox";
      else if (inputType === "file") type = "file";
      else if (tag === "textarea") type = "textarea";
      else type = "text";

      const usualRole = (): string => {
        if (tag === "select") return "combobox";
        if (tag === "textarea") return "textbox";
        if (tag === "fieldset") return "group";
        if (inputType === "checkbox" || inputType === "radio") return inputType;
        if (inputType === "file") return "button";
        return "textbox";
      };
      const structure: NonNullable<Field["structure"]> = {
        role: roleAttr ?? usualRole(),
        tag,
      };
      if (type === "date" && isGroup) structure.parts = inputs.length;
      const pattern = control.getAttribute("pattern");
      if (pattern !== null) structure.pattern = pattern;
      if (type === "select")
        structure.optionCount = control.querySelectorAll("option").length;
      if (type === "radio") structure.optionCount = radios.length;

      const field: Omit<Field, "ref"> = { label, type, structure };
      if (section !== undefined) field.section = section;
      if (withHeading && entryHeading !== undefined)
        field.entryHeading = entryHeading;
      if (control instanceof HTMLSelectElement)
        field.options = Array.from(control.options).map((o) => clean(o.text));
      return field;
    },
    options.entryHeading === true,
  );
  return { ref, ...read };
}

/** The control a field's rule acts on, by the same rule as `readField`. */
export async function controlOf(box: Locator): Promise<Locator> {
  const popup = box.locator('[aria-haspopup="listbox"]');
  if ((await popup.count()) > 0) return popup.first();
  const groupSelector = '[role="group"], [role="radiogroup"], fieldset';
  if (await box.evaluate((el, g) => el.matches(g), groupSelector)) return box;
  const group = box.locator(groupSelector);
  if ((await group.count()) > 0) return group.first();
  return box.locator("input, select, textarea").first();
}
