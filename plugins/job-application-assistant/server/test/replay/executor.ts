// The rule executor of the replay (C17; U4 nfr-design-patterns.md 4.2, 5 and 6.2). It runs a
// resolved rule's steps on a Playwright page with wall-clock limits passed in as parameters, finds
// the list as BR-RSH-6 says, and reads the field back after leaving it. It never submits: no step
// target can be a submit control (BR-TCH-6). Results name places and reasons, never values.
/// <reference lib="dom" />
import type { ElementHandle, JSHandle, Locator, Page } from "@playwright/test";
import {
  FIELD_VALUE,
  LIST_SETTLE_MS,
  RULE_LIMIT_MS,
  STEP_LIMIT_MS,
} from "../../src/core/rules.js";
import { valuesMatch } from "../../src/core/ruleSafety.js";
import type { ResolvedStep } from "../../src/types.js";

export type Limits = { stepMs: number; ruleMs: number; settleMs: number };
export const DEFAULT_LIMITS: Limits = {
  stepMs: STEP_LIMIT_MS,
  ruleMs: RULE_LIMIT_MS,
  settleMs: LIST_SETTLE_MS,
};

export type StopReason =
  | "rule_limit"
  | "step_limit"
  | "no_target"
  | "no_list"
  | "many_lists"
  | "no_value";

export type Executed = {
  /** What the field shows after the rule, or null when the rule stopped or nothing is readable. */
  readBack: string | null;
  stoppedAt?: number;
  reason?: StopReason;
  durationMs: number;
};

class Stop extends Error {
  constructor(readonly reason: StopReason) {
    super(reason);
  }
}

const POLL_MS = 25;
const sleep = (ms: number) =>
  new Promise<void>((r) => setTimeout(r, Math.max(0, ms)));

/** The visible listboxes on the page now (visible as Playwright means it). */
function visibleListboxes(page: Page): Promise<JSHandle<Element[]>> {
  return page.evaluateHandle(() =>
    Array.from(document.querySelectorAll('[role="listbox"]')).filter((el) => {
      const style = getComputedStyle(el);
      return (
        el.getClientRects().length > 0 &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    }),
  );
}

type Clock = { stepEnd: number; ruleEnd: number };

function left(clock: Clock): number {
  return Math.min(clock.stepEnd, clock.ruleEnd) - Date.now();
}
function timedOut(clock: Clock): Stop {
  return new Stop(clock.ruleEnd <= clock.stepEnd ? "rule_limit" : "step_limit");
}

/** Runs a Playwright action with the step's remaining time; a timeout stops the rule. */
async function within<T>(
  clock: Clock,
  action: (timeout: number) => Promise<T>,
): Promise<T> {
  const timeout = left(clock);
  if (timeout <= 0) throw timedOut(clock);
  try {
    return await action(timeout);
  } catch (err) {
    if (err instanceof Stop) throw err;
    if (err instanceof Error && err.name === "TimeoutError")
      throw timedOut(clock);
    throw new Stop("no_target");
  }
}

/** BR-RSH-6 and nfr-design-patterns.md 5: the list a `list` or `option` step acts on. */
async function findList(
  page: Page,
  control: Locator,
  before: JSHandle<Element[]>,
  clock: Clock,
  settleMs: number,
): Promise<ElementHandle<Element>> {
  const id =
    (await within(clock, (t) =>
      control.getAttribute("aria-controls", { timeout: t }),
    )) ??
    (await within(clock, (t) =>
      control.getAttribute("aria-owns", { timeout: t }),
    ));
  if (id !== null && id.trim() !== "") {
    const linked = page.locator(`[id="${id.trim().replace(/"/g, '\\"')}"]`);
    try {
      await within(clock, (t) =>
        linked.waitFor({ state: "visible", timeout: t }),
      );
    } catch (err) {
      if (err instanceof Stop && err.reason === "no_target")
        throw new Stop("no_list");
      throw err;
    }
    return (await linked.elementHandle()) as ElementHandle<Element>;
  }
  const fresh = async (): Promise<JSHandle<Element[]>> => {
    const now = await visibleListboxes(page);
    return page.evaluateHandle(([n, b]) => n.filter((el) => !b.includes(el)), [
      now,
      before,
    ] as const);
  };
  // Wait for a first new list, then look again after the settle pause.
  for (;;) {
    const found = await fresh();
    if ((await found.evaluate((a) => a.length)) > 0) break;
    if (left(clock) <= 0) throw new Stop("no_list");
    await sleep(Math.min(POLL_MS, left(clock)));
  }
  await sleep(Math.min(settleMs, left(clock)));
  if (left(clock) <= 0) throw timedOut(clock);
  const found = await fresh();
  const n = await found.evaluate((a) => a.length);
  if (n === 0) throw new Stop("no_list");
  if (n > 1) throw new Stop("many_lists");
  return (await found.evaluateHandle((a) => a[0])) as ElementHandle<Element>;
}

/** Waits until the list shows a visible option whose text matches the value. */
async function findOption(
  list: ElementHandle<Element>,
  value: string,
  clock: Clock,
): Promise<ElementHandle<Element>> {
  for (;;) {
    for (const option of await list.$$('[role="option"]')) {
      const text = await option.evaluate((el) => (el as HTMLElement).innerText);
      if ((await option.isVisible()) && valuesMatch(value, text)) return option;
    }
    if (left(clock) <= 0) throw timedOut(clock);
    await sleep(Math.min(POLL_MS, left(clock)));
  }
}

/** nfr-design-patterns.md 6.2: leave the field, then read what the control shows. */
export async function readBack(
  page: Page,
  control: Locator,
): Promise<string | null> {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
  if ((await control.count()) === 0) return null;
  return control.evaluate((el) => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
      return el.value.trim();
    if (el instanceof HTMLSelectElement)
      return (el.selectedOptions[0]?.text ?? "").trim();
    return (el as HTMLElement).innerText.replace(/\s+/g, " ").trim();
  });
}

/**
 * U4 nfr-design-patterns.md 4.2: runs the steps with each step limited to `stepMs` and the whole
 * rule to `ruleMs`. `{{field.value}}` becomes `fieldValue`. When a step stops, the rest are skipped
 * and the read-back is null (BR-RSH-5).
 */
export async function executeRule(
  page: Page,
  control: Locator,
  steps: readonly ResolvedStep[],
  fieldValue: string | undefined,
  limits: Limits = DEFAULT_LIMITS,
): Promise<Executed> {
  const started = Date.now();
  const ruleEnd = started + limits.ruleMs;
  let before = await visibleListboxes(page);
  let list: ElementHandle<Element> | null = null;
  for (const [i, step] of steps.entries()) {
    const clock: Clock = { stepEnd: Date.now() + limits.stepMs, ruleEnd };
    try {
      if (left(clock) <= 0) throw timedOut(clock);
      const value = step.value === FIELD_VALUE ? fieldValue : step.value;
      if (step.value !== undefined && value === undefined)
        throw new Stop("no_value");
      const v = value ?? "";
      const theList = async () =>
        (list ??= await findList(
          page,
          control,
          before,
          clock,
          limits.settleMs,
        ));
      if (step.target === "control" && step.type !== "read_back") {
        before = await visibleListboxes(page);
        list = null;
      }
      if (step.type === "type") {
        await within(clock, (t) => control.click({ timeout: t }));
        await within(clock, (t) => control.fill("", { timeout: t }));
        await within(clock, (t) =>
          control.pressSequentially(v, { timeout: t }),
        );
      } else if (step.type === "click" && step.target === "control") {
        await within(clock, (t) => control.click({ timeout: t }));
      } else if (step.type === "select_option" && step.target === "control") {
        const labels = await control.locator("option").allInnerTexts();
        const label = labels.find((l) => valuesMatch(v, l));
        if (label === undefined) throw new Stop("no_target");
        await within(clock, (t) =>
          control.selectOption({ label }, { timeout: t }),
        );
      } else if (step.type === "wait_for" && step.target === "list") {
        await theList();
      } else if (step.type === "wait_for" && step.target === "option") {
        await findOption(await theList(), v, clock);
      } else if (
        (step.type === "click" && step.target === "option") ||
        (step.type === "select_option" && step.target === "list")
      ) {
        const option = await findOption(await theList(), v, clock);
        await within(clock, (t) => option.click({ timeout: t }));
      } else if (step.type === "read_back") {
        return {
          readBack: await readBack(page, control),
          durationMs: Date.now() - started,
        };
      } else throw new Stop("no_target");
    } catch (err) {
      if (!(err instanceof Stop)) throw err;
      return {
        readBack: null,
        stoppedAt: i,
        reason: err.reason,
        durationMs: Date.now() - started,
      };
    }
  }
  return { readBack: null, durationMs: Date.now() - started };
}
