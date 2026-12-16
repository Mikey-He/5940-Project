// Shared behavior of the fixture pages (U6 frontend-components.md; BR-FORM-3, BR-FORM-4,
// BR-FORM-7, BR-FORM-11; NFR design patterns 5.1). Plain JavaScript, no packages, nothing loaded
// from the network. Each field is an element with data-field-id and data-control; its label is the
// element with the same data-label-for. Nothing is stored in the browser: the page sends its own
// state to POST /submit only when a person clicks Submit.
"use strict";

(() => {
  // Real universities (public institutions) plus the fixture applicants' fictional schools.
  const SCHOOLS = [
    "Arizona State University", "Boston University", "Brown University",
    "Carnegie Mellon University", "Columbia University", "Cornell University",
    "Dartmouth College", "Duke University", "Georgia Institute of Technology",
    "Harvard University", "Indiana University Bloomington", "Ithaca College",
    "Johns Hopkins University", "Massachusetts Institute of Technology",
    "Michigan State University", "New York University", "Northeastern University",
    "Northwestern University", "Ohio State University", "Pennsylvania State University",
    "Princeton University", "Purdue University", "Rensselaer Polytechnic Institute",
    "Rochester Institute of Technology", "Rutgers University", "Stanford University",
    "Stony Brook University", "Syracuse University", "Texas A&M University",
    "Tufts University", "University at Buffalo", "University of California, Berkeley",
    "University of Chicago", "University of Illinois Urbana-Champaign",
    "University of Michigan", "University of Pennsylvania", "University of Rochester",
    "University of Texas at Austin", "University of Washington",
    "University of Wisconsin-Madison", "Yale University",
    "Wrenbury College", "Ashgrove Community College", "Calloway Institute of Technology",
    "Nordhaven Polytechnic", "Kestrel Bay University", "Brightwater State University",
    "Ormond Valley College",
  ];
  const MAX_OPTIONS = 8;

  const body = document.body;
  const formId = body.dataset.formId || null;
  const applicant = new URLSearchParams(location.search).get("applicant");
  const status = document.getElementById("status");

  // ---------- React-style inputs (patterns 5.1) ----------

  const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const reactInputs = new WeakMap();

  function makeReactStyle(el) {
    let state = nativeValue.get.call(el);
    let tracked = state;
    // A direct assignment (el.value = x) updates the tracker, as React's value tracker does.
    Object.defineProperty(el, "value", {
      configurable: true,
      get() {
        return nativeValue.get.call(el);
      },
      set(v) {
        nativeValue.set.call(el, v);
        tracked = String(v);
      },
    });
    const render = () => {
      if (nativeValue.get.call(el) !== state) {
        nativeValue.set.call(el, state);
        tracked = state;
      }
    };
    el.addEventListener("input", () => {
      const now = nativeValue.get.call(el);
      if (now !== tracked) {
        state = now; // typed, or set through the native setter
        tracked = now;
      }
      render();
    });
    el.addEventListener("blur", render);
    reactInputs.set(el, { state: () => state, render });
  }

  function renderReactInputs() {
    for (const el of document.querySelectorAll("input[data-react]")) {
      const r = reactInputs.get(el);
      if (r) r.render();
    }
  }

  // ---------- Searchable school (BR-FORM-3, BR-FORM-10) ----------

  function wireCombobox(input) {
    const list = document.getElementById(input.getAttribute("aria-controls"));
    const minChars = Number(input.dataset.minChars || "1");
    const enterOnly = input.dataset.select === "enter";
    // Change request 3: results only after the typing has stopped for data-delay-ms.
    const field = input.closest(".field");
    const delayed = field.dataset.behavior === "delayed_results";
    const delayMs = Number(field.dataset.delayMs || "0");
    const status = field.querySelector(".search-status");
    let timer = null;
    let selected = "";
    let active = -1;

    const options = () => Array.from(list.querySelectorAll('[role="option"]'));
    const close = () => {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    };
    const choose = (label) => {
      selected = label;
      nativeValue.set.call(input, label);
      close();
    };
    const setActive = (i) => {
      const opts = options();
      opts.forEach((o, j) => o.setAttribute("aria-selected", String(j === i)));
      active = i;
      if (opts[i]) input.setAttribute("aria-activedescendant", opts[i].id);
    };
    const open = () => {
      const typed = input.value.trim().toLowerCase();
      list.replaceChildren();
      if (typed.length < minChars) return close();
      const matches = SCHOOLS.filter((s) => s.toLowerCase().includes(typed)).slice(0, MAX_OPTIONS);
      matches.forEach((label, i) => {
        const li = document.createElement("li");
        li.id = `${input.id}-opt-${i}`;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        li.textContent = label;
        li.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus in the input
        li.addEventListener("click", () => {
          if (!enterOnly) choose(label);
        });
        list.append(li);
      });
      list.hidden = matches.length === 0;
      input.setAttribute("aria-expanded", String(matches.length > 0));
      active = -1;
    };

    const cancelPending = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      if (status) status.textContent = "";
    };
    input.addEventListener("input", () => {
      selected = "";
      if (!delayed) return open();
      close();
      cancelPending();
      if (input.value.trim().length < minChars) return;
      if (status) status.textContent = "Searching…";
      timer = setTimeout(() => {
        cancelPending();
        open();
      }, delayMs);
    });
    input.addEventListener("keydown", (e) => {
      const opts = options();
      if (e.key === "ArrowDown" && opts.length > 0) {
        e.preventDefault();
        setActive(Math.min(active + 1, opts.length - 1));
      } else if (e.key === "ArrowUp" && opts.length > 0) {
        e.preventDefault();
        setActive(Math.max(active - 1, 0));
      } else if (e.key === "Enter") {
        e.preventDefault();
        const pick = opts[active >= 0 ? active : 0];
        if (!list.hidden && pick) choose(pick.textContent);
      } else if (e.key === "Escape") {
        close();
      }
    });
    input.addEventListener("blur", () => {
      cancelPending();
      close();
      if (input.value !== selected) {
        // Change request 9: on the changed form only Enter chooses, so typed text alone never counts.
        if (!enterOnly && SCHOOLS.includes(input.value)) selected = input.value;
        else {
          selected = "";
          nativeValue.set.call(input, "");
        }
      }
    });
    input.comboboxValue = () => selected;
  }

  // ---------- Three-box date and month-and-year date ----------

  function wireDate(group) {
    const parts = Array.from(group.querySelectorAll("input[data-part]"));
    parts.forEach((box, i) => {
      box.addEventListener("input", () => {
        const digits = box.value.replace(/\D/g, "").slice(0, box.maxLength);
        if (digits !== box.value) box.value = digits;
        if (digits.length === box.maxLength && parts[i + 1]) parts[i + 1].focus();
      });
    });
  }

  function monthValue(group) {
    const m = Number(group.querySelector('input[data-part="month"]').value);
    const y = group.querySelector('input[data-part="year"]').value;
    if (!/^\d{4}$/.test(y) || !Number.isInteger(m) || m < 1 || m > 12) return "";
    return `${y}-${String(m).padStart(2, "0")}`;
  }

  function dateValue(group) {
    const get = (p) => group.querySelector(`input[data-part="${p}"]`).value;
    const m = Number(get("month"));
    const d = Number(get("day"));
    const y = get("year");
    if (!/^\d{4}$/.test(y) || !Number.isInteger(m) || !Number.isInteger(d)) return "";
    const date = new Date(Date.UTC(Number(y), m - 1, d));
    if (date.getUTCFullYear() !== Number(y) || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
      return "";
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  // ---------- Custom dropdown ----------

  function wireDropdown(field) {
    const button = field.querySelector(".dropdown-button");
    const shown = field.querySelector(".dropdown-value");
    // Change request 3: with list_at_body_end the options wait in a <template>, and opening the
    // dropdown adds the list as the last child of <body>, placed under the button.
    // Change request 8 (U4's list fallback): list_at_body_end_unlinked does the same, but the
    // button never names the list with aria-controls or aria-owns, as on many real sites.
    const unlinked = field.dataset.behavior === "list_at_body_end_unlinked";
    const atBodyEnd = field.dataset.behavior === "list_at_body_end" || unlinked;
    const template = field.querySelector("template.dropdown-options");
    let list = atBodyEnd ? null : field.querySelector(".dropdown-list");
    field.dropdownValue = "";
    const opts = () => (list ? Array.from(list.querySelectorAll('[role="option"]')) : []);
    const isOpen = () => (atBodyEnd ? list !== null : !list.hidden);

    const close = () => {
      button.setAttribute("aria-expanded", "false");
      if (!atBodyEnd) {
        list.hidden = true;
        return;
      }
      if (list) list.remove();
      list = null;
      button.removeAttribute("aria-controls");
    };
    const label = field.querySelector(`#${button.id}-label`);
    const choose = (o) => {
      field.dropdownValue = o.textContent;
      shown.textContent = o.textContent;
      // Checkpoint 3 manual check: the button's aria-label carries the chosen value, because
      // Claude in Chrome's element tree reads aria-label, not aria-labelledby.
      if (button.hasAttribute("aria-label") && label)
        button.setAttribute("aria-label", `${label.textContent} ${o.textContent}`);
      if (!atBodyEnd) opts().forEach((x) => x.setAttribute("aria-selected", String(x === o)));
      close();
      button.focus();
      clearError(field);
    };
    const wireOptions = () => {
      const all = opts();
      all.forEach((o, i) => {
        o.addEventListener("click", () => choose(o));
        o.addEventListener("keydown", (e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            (all[i + 1] || o).focus();
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            (all[i - 1] || o).focus();
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            choose(o);
          } else if (e.key === "Escape") {
            close();
            button.focus();
          }
        });
      });
    };
    const buildAtBodyEnd = () => {
      list = document.createElement("div");
      list.className = "dropdown-list at-body-end";
      list.id = `${button.id}-list`;
      list.setAttribute("role", "listbox");
      list.setAttribute("aria-labelledby", `${button.id}-label`);
      list.append(template.content.cloneNode(true));
      for (const o of opts())
        o.setAttribute("aria-selected", String(o.textContent === field.dropdownValue));
      const box = button.getBoundingClientRect();
      list.style.left = `${box.left + window.scrollX}px`;
      list.style.top = `${box.bottom + window.scrollY}px`;
      list.style.width = `${box.width}px`;
      document.body.append(list);
      if (!unlinked) button.setAttribute("aria-controls", list.id);
      wireOptions();
    };
    const openList = () => {
      if (atBodyEnd) buildAtBodyEnd();
      else list.hidden = false;
      button.setAttribute("aria-expanded", "true");
      const all = opts();
      const current = all.find((o) => o.getAttribute("aria-selected") === "true") || all[0];
      if (current) current.focus();
    };

    if (!atBodyEnd) wireOptions();
    button.addEventListener("click", () => (isOpen() ? close() : openList()));
    button.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault();
        if (!isOpen()) openList();
      }
    });
    document.addEventListener("click", (e) => {
      if (!isOpen() || field.contains(e.target) || (list && list.contains(e.target))) return;
      close();
    });
  }

  // ---------- Dependent select (change request 3): State after Country ----------

  function wireDependent(field) {
    const select = field.querySelector("select");
    const source = document.querySelector(`[data-field-id="${field.dataset.dependsOn}"] select`);
    const placeholder = (text) => {
      const o = document.createElement("option");
      o.value = "";
      o.textContent = text;
      return o;
    };
    source.addEventListener("change", () => {
      const set = Array.from(field.querySelectorAll("template[data-option-set]")).find(
        (t) => t.dataset.optionSet === source.value,
      );
      if (set === undefined) {
        select.replaceChildren(placeholder("Select a country first"));
        select.disabled = true;
      } else {
        select.replaceChildren(placeholder("Select…"), set.content.cloneNode(true));
        select.disabled = false;
      }
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  // ---------- Word-limited question (BR-FORM-11: counts, never cuts) ----------

  const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;

  function wireWordCount(textarea) {
    const counter = textarea.parentElement.querySelector(".word-count");
    const limit = Number(textarea.dataset.wordLimit);
    const update = () => {
      const n = words(textarea.value);
      counter.textContent = `${n} / ${limit} words`;
      counter.classList.toggle("over", n > limit);
    };
    textarea.addEventListener("input", update);
    update();
  }

  // ---------- File upload, with "Paste text instead" on form 1 (BR-FORM-14) ----------

  function wireFile(input) {
    const shown = input.parentElement.querySelector(".file-name");
    input.addEventListener("change", () => {
      shown.textContent = input.files && input.files[0] ? input.files[0].name : "";
    });
  }

  function wirePaste(button) {
    const field = button.closest(".field");
    const box = field.querySelector(".paste-box");
    const upload = field.querySelector(".upload");
    button.addEventListener("click", () => {
      const pasting = box.hidden;
      box.hidden = !pasting;
      upload.hidden = pasting;
      button.setAttribute("aria-expanded", String(pasting));
      button.textContent = pasting ? "Upload a file instead" : "Paste text instead";
      (pasting ? box : upload.querySelector("input")).focus();
    });
  }

  const pastedText = (field) => {
    const box = field.querySelector(".paste-box");
    return box && !box.hidden ? box.value.trim() : "";
  };

  // ---------- Wiring ----------

  function wire(root) {
    for (const el of root.querySelectorAll("input[data-react]")) makeReactStyle(el);
    for (const el of root.querySelectorAll('input[role="combobox"]')) wireCombobox(el);
    for (const el of root.querySelectorAll(
      '[data-control="three_box_date"], [data-control="month_year_date"]',
    ))
      wireDate(el);
    for (const el of root.querySelectorAll('[data-control="custom_dropdown"]')) wireDropdown(el);
    for (const el of root.querySelectorAll(".field[data-depends-on]")) wireDependent(el);
    for (const el of root.querySelectorAll("textarea[data-word-limit]")) wireWordCount(el);
    for (const el of root.querySelectorAll('input[type="file"]')) wireFile(el);
    for (const el of root.querySelectorAll("button.paste-toggle")) wirePaste(el);
    for (const field of root.querySelectorAll(".field")) {
      field.addEventListener("input", () => clearError(field));
      field.addEventListener("change", () => clearError(field));
    }
  }

  // ---------- Repeated education ----------

  const templates = new Map();

  function renumber(entry, name, from, to) {
    const swap = (v) =>
      v
        .split(`${name}[${from}]`).join(`${name}[${to}]`)
        .replace(new RegExp(`-${name}-${from}-`, "g"), `-${name}-${to}-`)
        .replace(new RegExp(`-${name}-${from}$`), `-${name}-${to}`);
    const attrs = ["id", "for", "name", "data-field-id", "data-label-for", "aria-controls", "aria-labelledby", "aria-describedby"];
    for (const el of [entry, ...entry.querySelectorAll("*")]) {
      for (const a of attrs) if (el.hasAttribute(a)) el.setAttribute(a, swap(el.getAttribute(a)));
    }
    entry.dataset.index = String(to);
    const heading = entry.querySelector("h3");
    const label = entry.closest(".repeat")?.dataset.entryLabel || "Entry";
    if (heading) heading.textContent = `${label} ${to + 1}`;
  }

  function addEntry(repeat) {
    const name = repeat.dataset.repeat;
    const count = repeat.querySelectorAll(".entry").length;
    const entry = templates.get(repeat).cloneNode(true);
    repeat.append(entry);
    renumber(entry, name, 0, count);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-entry";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      entry.remove();
      Array.from(repeat.querySelectorAll(".entry")).forEach((e, i) => {
        const was = Number(e.dataset.index);
        if (was !== i) renumber(e, name, was, i);
      });
    });
    entry.append(remove);
    wire(entry);
    const first = entry.querySelector("input, select, textarea");
    if (first) first.focus();
  }

  for (const repeat of document.querySelectorAll(".repeat")) {
    templates.set(repeat, repeat.querySelector(".entry").cloneNode(true));
    const button = repeat.parentElement.querySelector(`.add-entry[data-repeat="${repeat.dataset.repeat}"]`);
    if (button) button.addEventListener("click", () => addEntry(repeat));
  }

  // ---------- Values ----------

  function fieldValue(field) {
    const control = field.dataset.control;
    if (control === "three_box_date") return dateValue(field);
    if (control === "month_year_date") return monthValue(field);
    if (control === "custom_dropdown") return field.dropdownValue || "";
    if (control === "sponsorship_radio") {
      const checked = field.querySelector('input[type="radio"]:checked');
      return checked ? checked.value : "";
    }
    if (control === "searchable_school") return field.querySelector("input").comboboxValue();
    if (control === "file_upload") {
      const file = field.querySelector('input[type="file"]');
      return file.files && file.files[0] ? file.files[0].name : pastedText(field);
    }
    const el = field.querySelector("input, select, textarea");
    if (el.hasAttribute("data-react")) return reactInputs.get(el).state();
    return el.value;
  }

  function labelOf(field) {
    const id = field.dataset.fieldId;
    const label = Array.from(document.querySelectorAll("[data-label-for]")).find((l) => l.dataset.labelFor === id);
    return label ? label.textContent : id;
  }

  function collect() {
    renderReactInputs();
    const values = {};
    const files = {};
    for (const field of document.querySelectorAll(".field")) {
      const id = field.dataset.fieldId;
      const file = field.dataset.control === "file_upload" ? field.querySelector('input[type="file"]') : null;
      if (file) {
        if (file.files && file.files[0]) files[id] = { name: file.files[0].name, size: file.files[0].size };
        const pasted = pastedText(field);
        if (pasted !== "") values[id] = pasted;
      } else values[id] = fieldValue(field);
    }
    const entries = {};
    for (const repeat of document.querySelectorAll(".repeat"))
      entries[repeat.dataset.repeat] = repeat.querySelectorAll(".entry").length;
    return { formId, applicantId: applicant, values, files, entries };
  }

  // ---------- Required fields ----------

  function clearError(field) {
    const error = field.querySelector(".error");
    if (error) error.remove();
  }

  function check(fields) {
    let first = null;
    for (const field of fields) {
      clearError(field);
      if (field.dataset.required !== "true" || fieldValue(field) !== "") continue;
      const error = document.createElement("p");
      error.className = "error";
      error.setAttribute("role", "alert");
      error.textContent = "This field is required.";
      field.append(error);
      first = first || field;
    }
    return first;
  }

  // ---------- Pages (form 2) ----------

  const pages = Array.from(document.querySelectorAll(".page"));

  const steps = Array.from(document.querySelectorAll(".progress li"));

  function show(index) {
    pages.forEach((p, i) => (p.hidden = i !== index));
    steps.forEach((s, i) => {
      if (i === index) s.setAttribute("aria-current", "step");
      else s.removeAttribute("aria-current");
      s.classList.toggle("done", i < index);
    });
    const heading = pages[index].querySelector("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
    if (pages[index].querySelector("#review")) buildReview();
  }

  function buildReview() {
    const review = document.getElementById("review");
    review.replaceChildren();
    pages.forEach((page, i) => {
      const fields = page.querySelectorAll(".field");
      if (fields.length === 0) return;
      const head = document.createElement("div");
      head.className = "review-step";
      const title = document.createElement("h2");
      title.textContent = page.dataset.stepTitle || `Step ${i + 1}`;
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "edit";
      edit.textContent = "Edit";
      edit.setAttribute("aria-label", `Edit ${title.textContent}`);
      edit.addEventListener("click", () => show(i));
      head.append(title, edit);
      const list = document.createElement("dl");
      for (const field of fields) {
        const dt = document.createElement("dt");
        dt.textContent = labelOf(field);
        const dd = document.createElement("dd");
        dd.textContent = fieldValue(field) || "(empty)";
        list.append(dt, dd);
      }
      review.append(head, list);
    });
  }

  pages.forEach((page, i) => {
    const next = page.querySelector("button.next");
    if (next)
      next.addEventListener("click", () => {
        renderReactInputs();
        const missing = check(page.querySelectorAll(".field"));
        if (missing) missing.querySelector("input, select, textarea, [role=button]").focus();
        else show(i + 1);
      });
    const back = page.querySelector("button.back");
    if (back) back.addEventListener("click", () => show(i - 1));
  });

  // ---------- Submit (BR-FORM-7: only when a person clicks it) ----------

  async function submit(button) {
    renderReactInputs();
    const missing = check(document.querySelectorAll(".field"));
    if (missing) {
      const page = missing.closest(".page");
      if (page && page.hidden) show(pages.indexOf(page));
      missing.querySelector("input, select, textarea, [role=button]").focus();
      status.textContent = "Some required fields are empty.";
      return;
    }
    button.disabled = true;
    status.textContent = "Sending…";
    try {
      const response = await fetch("/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(collect()),
      });
      if (response.status === 201) {
        status.textContent = "Application received.";
        return;
      }
      status.textContent =
        response.status === 400 && !/^[abc]$/.test(applicant || "")
          ? "This page needs ?applicant=a, b or c in its address."
          : `The application could not be sent (status ${response.status}).`;
    } catch {
      status.textContent = "The application could not be sent.";
    }
    button.disabled = false;
  }

  for (const button of document.querySelectorAll("button.submit"))
    button.addEventListener("click", () => submit(button));

  // ---------- Stop pages (BR-FORM-8): they collect nothing ----------

  for (const button of document.querySelectorAll("button.stop-action"))
    button.addEventListener("click", () => {
      status.textContent = "This step is not available in the demo.";
    });

  wire(document);
})();
