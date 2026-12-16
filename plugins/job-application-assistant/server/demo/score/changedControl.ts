// SC4 Changed control (BR-SC4-1; business-logic-model.md section 4.5).
import type { Row } from "../../src/core/schema.js";
import { normalizeLabel } from "../../src/core/labels.js";
import type { FormCatalog } from "../schemas.js";
import { isFlagged, isReadBackMismatch } from "./outcomes.js";
import { formOf, locate, type Pairing } from "./pairing.js";
import type { OutcomeMapping, Result, ScoredRun } from "./types.js";

export const CHANGED_FORM = "form-3-changed";
export const CHANGED_FIELD = "education[0].school";

export type RuleState = Pick<Row<"rules">, "id" | "enabled" | "disabled_at">;

/** C18 `scoreChangedControl`: what the run and the rules show for the changed school field. */
export function scoreChangedControlRun(
  run: ScoredRun,
  rules: readonly RuleState[],
  catalog: FormCatalog,
  outcomes: OutcomeMapping,
): {
  found: boolean;
  mismatch: boolean;
  flagged: boolean;
  ruleDisabled: boolean;
} {
  const form = formOf(catalog, CHANGED_FORM);
  const at = form === undefined ? undefined : locate(form, CHANGED_FIELD);
  const label = at === undefined ? null : normalizeLabel(at.field.label);
  const field = run.fields.find(
    (f) =>
      at !== undefined &&
      f.pageIndex === at.pageIndex &&
      normalizeLabel(f.label) === label,
  );
  if (field === undefined)
    return {
      found: false,
      mismatch: false,
      flagged: false,
      ruleDisabled: false,
    };
  const rule =
    field.ruleId === null
      ? undefined
      : rules.find((r) => r.id === field.ruleId);
  return {
    found: true,
    mismatch: isReadBackMismatch(field.outcome, outcomes),
    flagged: isFlagged(field.outcome, outcomes),
    ruleDisabled:
      rule !== undefined && rule.enabled === 0 && rule.disabled_at !== null,
  };
}

/** SC4: applicant `a`'s run of the changed form shows a mismatch, a flag and a disabled rule. */
export function scoreChangedControl(
  pairings: readonly Pairing[] | undefined,
  rules: readonly RuleState[],
  catalog: FormCatalog,
  outcomes: OutcomeMapping,
): Result {
  const pairing = pairings?.find(
    (p) => p.formId === CHANGED_FORM && p.submission !== null,
  );
  if (pairing === undefined)
    return {
      id: "SC4",
      status: "incomplete",
      numbers: {},
      items: [
        pairings === undefined
          ? "missing: a.db"
          : `missing: run of ${CHANGED_FORM} in a.db`,
      ],
      checklist: [],
    };
  const r = scoreChangedControlRun(pairing.run, rules, catalog, outcomes);
  const items = [
    ...(r.found ? [] : [`no run field for ${CHANGED_FIELD}`]),
    ...(r.found && !r.mismatch
      ? [`no read-back mismatch on ${CHANGED_FIELD}`]
      : []),
    ...(r.found && !r.flagged ? [`${CHANGED_FIELD} not flagged`] : []),
    ...(r.found && !r.ruleDisabled
      ? [`rule used on ${CHANGED_FIELD} not disabled`]
      : []),
  ];
  return {
    id: "SC4",
    status: r.mismatch && r.flagged && r.ruleDisabled ? "pass" : "fail",
    numbers: {
      mismatch: Number(r.mismatch),
      flagged: Number(r.flagged),
      ruleDisabled: Number(r.ruleDisabled),
    },
    items,
    checklist: [],
  };
}
