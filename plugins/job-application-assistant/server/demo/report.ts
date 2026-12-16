// The demo report and the summary across runs (domain-entities.md section 9; BR-RPT-1 to BR-RPT-3).
// Every text here is built from criterion results, which name applicants, forms, field IDs,
// message IDs, posting IDs, files and tables only, never a value (nfr-design-patterns.md 4.5).
import type { CriterionResult, DemoReport } from "./schemas.js";
import type { CriterionSummary } from "./score/summary.js";

export const CRITERION_NAMES: Readonly<Record<CriterionResult["id"], string>> =
  {
    SC1: "Filling",
    SC2: "Learning",
    SC3: "Privacy",
    SC4: "Changed control",
    SC5: "Drafts",
    SC6: "Tracking",
    SC7: "Ranking",
  };

/** The overall line shown in the demo. */
export function summaryLine(criteria: readonly CriterionResult[]): string {
  const count = (s: CriterionResult["status"]) =>
    criteria.filter((c) => c.status === s).length;
  const ids = (s: CriterionResult["status"]) =>
    criteria
      .filter((c) => c.status === s)
      .map((c) => c.id)
      .join(", ");
  const parts = [`${count("pass")} of ${criteria.length} criteria met`];
  for (const s of ["fail", "manual", "incomplete"] as const)
    if (count(s) > 0) parts.push(`${s}: ${ids(s)}`);
  const safety =
    criteria.find((c) => c.id === "SC1")?.numbers["safetyOpen"] ?? 0;
  if (safety > 0)
    parts.push(`${safety} safety check${safety === 1 ? "" : "s"} open`);
  return `${parts.join("; ")}.`;
}

/**
 * Characters that can start formatting inside a line are escaped, so an item reads as plain text.
 * Items never start a line, so `#`, `+` and parentheses (outside a link) need no escape.
 */
export function mdText(text: string): string {
  return text.replace(/[\\`*_{}[\]!|<>]/g, (c) => `\\${c}`);
}

export function reportMarkdown(report: DemoReport): string {
  const lines = [
    `# Demo report, run ${String(report.run).padStart(3, "0")}`,
    "",
    `Generated ${report.generatedAt}.`,
    "",
    `**${mdText(report.summary)}**`,
    "",
    "| Criterion | Status |",
    "| --- | --- |",
    ...report.criteria.map(
      (c) => `| ${c.id} ${CRITERION_NAMES[c.id]} | ${c.status} |`,
    ),
    "",
    "## Inputs",
    "",
    `- Submissions: ${report.inputs.submissions.length === 0 ? "none" : report.inputs.submissions.map(mdText).join(", ")}`,
    `- Database copies: ${report.inputs.databases.length === 0 ? "none" : report.inputs.databases.map(mdText).join(", ")}`,
  ];
  for (const c of report.criteria) {
    lines.push("", `## ${c.id} ${CRITERION_NAMES[c.id]}: ${c.status}`, "");
    const numbers = Object.entries(c.numbers);
    if (numbers.length > 0)
      lines.push(numbers.map(([k, v]) => `${k} ${v}`).join(", "), "");
    for (const item of c.items) lines.push(`- ${mdText(item)}`);
    if (c.checklist.length > 0) {
      lines.push("", "Checklist:", "");
      for (const i of c.checklist)
        lines.push(
          `- [${i.checked ? "x" : " "}] ${mdText(i.id)}: ${mdText(i.text)}`,
        );
    }
  }
  return `${lines.join("\n")}\n`;
}

/** C18 `writeReport`: the Markdown and JSON forms of one report. */
export function writeReport(report: DemoReport): {
  markdown: string;
  json: string;
} {
  return {
    markdown: reportMarkdown(report),
    json: `${JSON.stringify(report, null, 2)}\n`,
  };
}

export type Summary = {
  generatedAt: string;
  runs: number[];
  incomplete: { run: number; missing: string[] }[];
  criteria: CriterionSummary[];
};

export function summaryMarkdown(summary: Summary): string {
  const lines = [
    "# Demo summary across runs",
    "",
    `Generated ${summary.generatedAt}. Runs scored: ${summary.runs.length === 0 ? "none" : summary.runs.join(", ")}.`,
    "",
    "| Criterion | Met in complete runs | Latest complete run |",
    "| --- | --- | --- |",
    ...summary.criteria.map(
      (c) =>
        `| ${c.id} ${CRITERION_NAMES[c.id]} | ${c.passed} of ${c.completeRuns} | ${c.latestRun === null ? "none" : `run ${c.latestRun}: ${c.latestStatus ?? ""}`} |`,
    ),
  ];
  if (summary.incomplete.length > 0) {
    lines.push("", "## Incomplete runs (not counted)", "");
    for (const r of summary.incomplete)
      lines.push(
        `- run ${r.run}: ${r.missing.length === 0 ? "inputs missing" : r.missing.map(mdText).join("; ")}`,
      );
  }
  return `${lines.join("\n")}\n`;
}
