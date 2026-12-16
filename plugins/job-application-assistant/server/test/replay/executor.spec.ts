// The executor on test-only pages (Playwright's setContent, not fixture forms, so SC1 is
// unaffected): the list fallback cases of BR-RPL-7 (b), the linked lists, the time limits with
// short limits (U4-PERF-2, NFR Design Q4 A), and the default limits.
import { expect, test } from "@playwright/test";
import type { ResolvedStep } from "../../src/types.js";
import { DEFAULT_LIMITS, executeRule } from "./executor.js";

const READ: ResolvedStep = { type: "read_back", target: "control" };
const OPEN_AND_PICK: ResolvedStep[] = [
  { type: "click", target: "control" },
  { type: "wait_for", target: "list" },
  { type: "click", target: "option", value: "{{field.value}}" },
  READ,
];

/** A page with a button that runs `open` when clicked; options set the button's text. */
function dropdownPage(open: string, before = ""): string {
  return `<!DOCTYPE html><html><body>
${before}
<span id="lbl">Degree</span>
<div id="btn" role="button" tabindex="0" aria-haspopup="listbox" aria-labelledby="lbl">Select One</div>
<script>
  const btn = document.getElementById("btn");
  function addList(id, labels) {
    const list = document.createElement("div");
    list.id = id;
    list.setAttribute("role", "listbox");
    for (const label of labels) {
      const o = document.createElement("div");
      o.setAttribute("role", "option");
      o.textContent = label;
      o.addEventListener("click", () => { btn.textContent = label; list.remove(); });
      list.append(o);
    }
    document.body.append(list);
    return list;
  }
  btn.addEventListener("click", () => { ${open} });
</script></body></html>`;
}

test.describe("list fallback (BR-RSH-6, BR-RPL-7 b)", () => {
  test("a control whose opening adds no list stops at the list step and reads back null", async ({
    page,
  }) => {
    await page.setContent(dropdownPage("/* nothing opens */"));
    const out = await executeRule(
      page,
      page.locator("#btn"),
      OPEN_AND_PICK,
      "Bachelor's Degree",
      { ...DEFAULT_LIMITS, stepMs: 600 },
    );
    expect(out).toMatchObject({
      readBack: null,
      stoppedAt: 1,
      reason: "no_list",
    });
  });

  test("two new lists, the second 100 ms after the first, are caught by the second look", async ({
    page,
  }) => {
    await page.setContent(
      dropdownPage(
        `addList("one", ["Bachelor's Degree"]); setTimeout(() => addList("two", ["Bachelor's Degree"]), 100);`,
      ),
    );
    const out = await executeRule(
      page,
      page.locator("#btn"),
      OPEN_AND_PICK,
      "Bachelor's Degree",
    );
    expect(out).toMatchObject({
      readBack: null,
      stoppedAt: 1,
      reason: "many_lists",
    });
    await expect(page.locator("#btn")).toHaveText("Select One");
  });

  test("one new list beside a list that was already open is the one used", async ({
    page,
  }) => {
    await page.setContent(
      dropdownPage(
        `addList("new", ["Associate's Degree", "Bachelor's Degree"]);`,
        `<div role="listbox" id="old"><div role="option">Bachelor's Degree</div></div>`,
      ),
    );
    const out = await executeRule(
      page,
      page.locator("#btn"),
      OPEN_AND_PICK,
      "bachelor's  degree",
    );
    expect(out.reason).toBeUndefined();
    expect(out.readBack).toBe("Bachelor's Degree");
    await expect(page.locator("#old")).toBeVisible();
  });

  for (const attr of ["aria-controls", "aria-owns"])
    test(`a list named by ${attr} is used without the fallback`, async ({
      page,
    }) => {
      await page.setContent(
        dropdownPage(
          `addList("named", ["Master's Degree"]); addList("other", ["Master's Degree"]);`,
        ),
      );
      await page
        .locator("#btn")
        .evaluate((el, a) => el.setAttribute(a, "named"), attr);
      const out = await executeRule(
        page,
        page.locator("#btn"),
        OPEN_AND_PICK,
        "Master's Degree",
      );
      expect(out.readBack).toBe("Master's Degree");
    });
});

test.describe("time limits (BR-RSH-4, U4-PERF-2)", () => {
  test("the defaults are the shared constants", () => {
    expect(DEFAULT_LIMITS).toEqual({
      stepMs: 5000,
      ruleMs: 20000,
      settleMs: 250,
    });
  });

  test("a step that waits past its limit stops the rule (step_limit)", async ({
    page,
  }) => {
    await page.setContent(dropdownPage(`addList("l", ["Other"]);`));
    const started = Date.now();
    const out = await executeRule(
      page,
      page.locator("#btn"),
      [
        { type: "click", target: "control" },
        { type: "wait_for", target: "option", value: "Never Shown" },
        READ,
      ],
      undefined,
      { stepMs: 400, ruleMs: 20000, settleMs: 50 },
    );
    expect(out).toMatchObject({
      readBack: null,
      stoppedAt: 1,
      reason: "step_limit",
    });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  test("a rule that runs past its limit stops (rule_limit), however long each step may take", async ({
    page,
  }) => {
    await page.setContent(dropdownPage(`addList("l", ["Other"]);`));
    const out = await executeRule(
      page,
      page.locator("#btn"),
      [
        { type: "click", target: "control" },
        { type: "wait_for", target: "option", value: "Never Shown" },
        READ,
      ],
      undefined,
      { stepMs: 5000, ruleMs: 400, settleMs: 50 },
    );
    expect(out).toMatchObject({
      readBack: null,
      stoppedAt: 1,
      reason: "rule_limit",
    });
    expect(out.durationMs).toBeLessThan(2000);
  });

  test("a {{field.value}} step without a decided value stops (no_value)", async ({
    page,
  }) => {
    await page.setContent(dropdownPage(`addList("l", ["Other"]);`));
    const out = await executeRule(
      page,
      page.locator("#btn"),
      OPEN_AND_PICK,
      undefined,
    );
    expect(out).toMatchObject({
      readBack: null,
      stoppedAt: 2,
      reason: "no_value",
    });
  });
});

test("types, selects in a native select, and reads back after leaving the field", async ({
  page,
}) => {
  await page.setContent(`<!DOCTYPE html><html><body>
<label for="t">Name</label><input id="t">
<label for="s">Country</label><select id="s"><option value="">Select…</option><option>United States</option><option>Canada</option></select>
</body></html>`);
  const typed = await executeRule(
    page,
    page.locator("#t"),
    [{ type: "type", target: "control", value: "Hello there" }, READ],
    undefined,
  );
  expect(typed.readBack).toBe("Hello there");
  const chosen = await executeRule(
    page,
    page.locator("#s"),
    [{ type: "select_option", target: "control", value: "canada" }, READ],
    undefined,
  );
  expect(chosen.readBack).toBe("Canada");
  const missing = await executeRule(
    page,
    page.locator("#s"),
    [{ type: "select_option", target: "control", value: "Mexico" }, READ],
    undefined,
  );
  expect(missing).toMatchObject({ readBack: null, reason: "no_target" });
});
