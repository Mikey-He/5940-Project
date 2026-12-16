// Read-back script (U3 nfr-design-patterns.md 4; U3-SEC-2, U3-SEC-3). One read-only expression with
// no input: it returns every visible form control of the page with its label, section, entry
// heading, type and current value, read by the teach-a-fix rules. SKILL.md carries an identical
// copy, which Claude runs unchanged; a test keeps the two identical and checks this file reads only.
(() => {
  const MAX = 5000;
  const clean = (t) =>
    String(t === null || t === undefined ? "" : t)
      .split(/\s+/)
      .filter((w) => w !== "")
      .join(" ");
  const GROUP = '[role="group"], [role="radiogroup"], fieldset';
  const SKIPPED = ["hidden", "password", "submit", "button", "reset", "image"];
  const shown = (el) => el.getClientRects().length > 0;
  const labelOf = (control) => {
    const id = control.getAttribute("id");
    if (id !== null) {
      const forLabel = Array.from(document.querySelectorAll("label")).find(
        (l) => l.htmlFor === id,
      );
      if (forLabel !== undefined) return clean(forLabel.textContent);
    }
    const first = (control.getAttribute("aria-labelledby") || "")
      .split(/\s+/)
      .filter((w) => w !== "")[0];
    const named = first === undefined ? null : document.getElementById(first);
    if (named !== null) return clean(named.textContent);
    if (control.tagName === "FIELDSET") {
      const legend = control.querySelector("legend");
      return clean(legend === null ? "" : legend.textContent);
    }
    return "";
  };
  const partOf = (control) => {
    let part = control.parentElement;
    while (part !== null) {
      const h2 = Array.from(part.children).find((c) => c.tagName === "H2");
      if (h2 !== undefined) return { part, h2 };
      part = part.parentElement;
    }
    return null;
  };
  const entryHeadingOf = (control, place) => {
    if (place === null) return undefined;
    const before = Array.from(
      place.part.querySelectorAll("h1, h2, h3, h4, h5, h6"),
    ).filter(
      (h) =>
        h !== place.h2 &&
        (h.compareDocumentPosition(control) &
          Node.DOCUMENT_POSITION_FOLLOWING) !==
          0,
    );
    const last = before[before.length - 1];
    return last === undefined ? undefined : clean(last.textContent);
  };
  const textOfChoice = (input) => {
    const wrapping = input.closest("label");
    if (wrapping !== null) return clean(wrapping.textContent);
    const id = input.getAttribute("id");
    const forLabel =
      id === null
        ? undefined
        : Array.from(document.querySelectorAll("label")).find(
            (l) => l.htmlFor === id,
          );
    return clean(forLabel === undefined ? input.value : forLabel.textContent);
  };
  const dateOf = (inputs) => {
    const kindOf = (input) => {
      const id = input.getAttribute("id");
      const forLabel =
        id === null
          ? undefined
          : Array.from(document.querySelectorAll("label")).find(
              (l) => l.htmlFor === id,
            );
      const words = [
        forLabel === undefined ? "" : forLabel.textContent,
        input.getAttribute("placeholder"),
        input.getAttribute("name"),
      ]
        .join(" ")
        .toLowerCase();
      if (words.includes("year") || words.includes("yyyy")) return "year";
      if (words.includes("month") || words.includes("mm")) return "month";
      if (words.includes("day") || words.includes("dd")) return "day";
      return "other";
    };
    const parts = inputs.map((i) => ({
      kind: kindOf(i),
      value: i.value.trim(),
    }));
    if (parts.every((p) => p.value === "")) return "";
    const find = (kind) => parts.find((p) => p.kind === kind);
    const year = find("year");
    const month = find("month");
    const day = find("day");
    const known =
      year !== undefined &&
      month !== undefined &&
      parts.every((p) => p.kind !== "other" && p.value !== "");
    if (!known) return parts.map((p) => p.value).join("/");
    const two = (v) => (v.length === 1 ? "0" + v : v);
    return (
      year.value +
      "-" +
      two(month.value) +
      (day === undefined ? "" : "-" + two(day.value))
    );
  };
  const typeOf = (control, isGroup, radios) => {
    const tag = control.tagName.toLowerCase();
    const inputType = control.tagName === "INPUT" ? control.type : undefined;
    if (tag === "select") return "select";
    if (
      control.getAttribute("role") === "combobox" ||
      control.getAttribute("aria-haspopup") === "listbox"
    )
      return "combobox";
    if (isGroup) return radios.length > 0 ? "radio" : "date";
    if (inputType === "date") return "date";
    if (inputType === "checkbox") return "checkbox";
    if (inputType === "file") return "file";
    if (tag === "textarea") return "textarea";
    return "text";
  };
  const valueOf = (control, type, inputs) => {
    if (type === "radio") {
      const checked = inputs.find((i) => i.type === "radio" && i.checked);
      return checked === undefined ? "" : textOfChoice(checked);
    }
    if (type === "date" && inputs.length > 0) {
      const boxes = inputs.filter((i) => i.type === "checkbox");
      if (boxes.length > 0)
        return boxes
          .filter((i) => i.checked)
          .map(textOfChoice)
          .join(", ");
      return dateOf(inputs);
    }
    if (control.tagName === "SELECT")
      return control.value === ""
        ? ""
        : clean(
            control.selectedOptions[0] === undefined
              ? ""
              : control.selectedOptions[0].text,
          );
    if (type === "file")
      return Array.from(control.files || [])
        .map((f) => f.name)
        .join(", ");
    if (type === "checkbox") return control.checked ? "Yes" : "No";
    if (control.tagName === "INPUT" || control.tagName === "TEXTAREA")
      return control.value;
    return clean(control.innerText);
  };

  const groups = Array.from(document.querySelectorAll(GROUP)).filter(
    (g) => g.querySelector("input") !== null && shown(g),
  );
  const popups = Array.from(
    document.querySelectorAll('[aria-haspopup="listbox"]'),
  ).filter((p) => p.tagName !== "INPUT" && shown(p));
  const inGroup = (el) => groups.some((g) => g !== el && g.contains(el));
  const plain = Array.from(
    document.querySelectorAll("input, select, textarea"),
  ).filter(
    (el) =>
      !SKIPPED.includes(el.type) &&
      !(el.type === "radio") &&
      !inGroup(el) &&
      !popups.some((p) => p.contains(el)) &&
      (el.type === "file" || shown(el)),
  );
  const controls = [
    ...groups.filter((g) => !inGroup(g)),
    ...popups.filter((p) => !inGroup(p)),
    ...plain,
  ].sort((a, b) =>
    a === b
      ? 0
      : (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
        ? -1
        : 1,
  );

  return controls.map((control) => {
    const isGroup = groups.includes(control);
    const inputs = isGroup ? Array.from(control.querySelectorAll("input")) : [];
    const radios = inputs.filter((i) => i.type === "radio");
    const type = typeOf(control, isGroup, radios);
    const place = partOf(control);
    const heading = entryHeadingOf(control, place);
    const raw = valueOf(control, type, inputs);
    const long = raw.length > MAX;
    return {
      label: labelOf(control),
      ...(place === null ? {} : { section: clean(place.h2.textContent) }),
      ...(heading === undefined ? {} : { entryHeading: heading }),
      type,
      value: long ? null : raw,
      ...(long ? { long: true } : {}),
    };
  });
})();
