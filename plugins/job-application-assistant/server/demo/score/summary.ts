// Counts across runs (domain-entities.md section 9; business-logic-model.md section 4.10 item 13).
import type { CriterionResult, DemoReport } from "../schemas.js";

export type CriterionSummary = {
  id: CriterionResult["id"];
  completeRuns: number;
  passed: number;
  latestRun: number | null;
  latestStatus: CriterionResult["status"] | null;
};

/** A run is complete when no criterion of its report is `incomplete`. */
export function isComplete(report: Pick<DemoReport, "criteria">): boolean {
  return report.criteria.every((c) => c.status !== "incomplete");
}

/** Per criterion: complete runs, how many of them passed it, and the latest complete run's status. */
export function summarize(
  reports: readonly Pick<DemoReport, "run" | "criteria">[],
): CriterionSummary[] {
  const complete = reports.filter(isComplete).sort((a, b) => a.run - b.run);
  const latest = complete.at(-1);
  const ids = ["SC1", "SC2", "SC3", "SC4", "SC5", "SC6", "SC7"] as const;
  return ids.map((id) => ({
    id,
    completeRuns: complete.length,
    passed: complete.filter(
      (r) => r.criteria.find((c) => c.id === id)?.status === "pass",
    ).length,
    latestRun: latest?.run ?? null,
    latestStatus: latest?.criteria.find((c) => c.id === id)?.status ?? null,
  }));
}
