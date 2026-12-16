// U4 tool handlers (C11 with C12): `propose_rule` and `list_rules`. The handler checks the field and
// the step shapes first, then reads, sanitizes, checks options, scans and replaces inside one
// withWrite, so the scan sees the profile as it is when the rule is stored and the later of two
// sessions' proposals wins (U4 nfr-design-patterns.md 2.2). Logs carry only counts (BR-RPV-1).
// Sources: U4 business-rules.md BR-RSH, BR-STV, BR-ELG, BR-SAN, BR-SCN, BR-LIFE; domain-entities.md 8.
import type { z } from "zod";
import type { Result, RuleView } from "../types.js";
import type { toolInputSchemas } from "../core/schema.js";
import { controlFingerprint } from "../core/fingerprint.js";
import { checkSteps } from "../core/rules.js";
import {
  AMBIGUOUS_VALUE_MESSAGE,
  PERSONAL_DATA_MESSAGE,
  checkEligible,
  checkOptionLabels,
  sanitize,
  scanPersonalData,
  scanTerms,
} from "../core/ruleSafety.js";
import { withRead, withWrite } from "../db.js";
import { log } from "../log.js";
import { listRules, replaceRule, scanSources } from "../store/rules.js";
import type { ToolContext } from "./registry.js";

type In<N extends keyof typeof toolInputSchemas> = z.output<
  (typeof toolInputSchemas)[N]
>;

export type Proposed = {
  ruleId: string;
  created: boolean;
  replaced: number;
  disabledRuleId?: string;
};

/** `propose_rule` (business-logic-model.md 3). */
export function proposeRule(
  input: In<"propose_rule">,
  ctx: ToolContext,
): Result<Proposed> {
  const eligible = checkEligible(input.field);
  if (!eligible.ok) return eligible;
  const shapes = checkSteps(input.steps);
  if (!shapes.ok) return shapes;
  const fingerprint = controlFingerprint(input.field);
  const result = withWrite(ctx.db, (): Result<Proposed> => {
    const sources = scanSources(ctx.db);
    const clean = sanitize(input.steps, sources.confirmed);
    if (!clean.ok)
      return {
        ok: false,
        code: "PERSONAL_DATA_FOUND",
        message: AMBIGUOUS_VALUE_MESSAGE(clean.position),
      };
    const options = checkOptionLabels(clean.steps, input.field.options);
    if (!options.ok) return options;
    const scan = scanPersonalData(
      clean.steps,
      input.field.label,
      scanTerms(sources.values, sources.answers),
    );
    if (!scan.ok)
      return {
        ok: false,
        code: "PERSONAL_DATA_FOUND",
        message: PERSONAL_DATA_MESSAGE(scan.places),
      };
    const r = replaceRule(
      ctx.db,
      fingerprint,
      input.field,
      clean.steps,
      ctx.now,
    );
    return { ok: true, data: { ...r, replaced: clean.replaced } };
  });
  if (result.ok)
    log("info", "rule_proposed", {
      tool: "propose_rule",
      counts: {
        steps: input.steps.length,
        replaced: result.data.replaced,
        created: result.data.created ? 1 : 0,
        disabled: result.data.disabledRuleId === undefined ? 0 : 1,
      },
    });
  return result;
}

/** `list_rules` (business-logic-model.md 4). */
export function listRulesTool(
  _input: In<"list_rules">,
  ctx: ToolContext,
): Result<{ rules: RuleView[] }> {
  const rules = withRead(ctx.db, () => listRules(ctx.db));
  log("info", "rules_listed", {
    tool: "list_rules",
    counts: { returned: rules.length },
  });
  return { ok: true, data: { rules } };
}
