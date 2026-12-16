// Pure checks behind the fixture checks BR-CHK-2, BR-CHK-5 and BR-CHK-6 (U6 Code Generation
// step 11). They return problems that name files, fields, records and rules, never a value
// (U6-SEC-5, NFR design patterns 4.5). The tests in test/fixtures/ run them on the committed
// fixtures; the scorer reuses `top3Problems` to decide whether a top-3 is agreed (BR-SC7-8).
import type {
  FixtureForm,
  Posting,
  QuestionnaireFixture,
  Top3Record,
} from "./schemas.js";

// ---------- BR-CHK-2: the fields a fixture page shows ----------

export type HtmlField = {
  fieldId: string;
  control: string;
  label: string;
  pageIndex: number;
  react: boolean;
  required: boolean;
  /** Change request 3: `data-behavior` and `data-depends-on` of the field element. */
  behavior?: string;
  dependsOn?: string;
};

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
};

export function unescapeHtml(s: string): string {
  return s.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (e) => ENTITIES[e] ?? e);
}

/**
 * The fields of a fixture page, read from its markup conventions (domain-entities.md section 2):
 * the element with `data-field-id` and `data-control`, the label element with the same
 * `data-label-for`, and the page section (`data-page-index`) it sits in.
 */
export function htmlFields(html: string): HtmlField[] {
  const labels = new Map<string, string>();
  for (const m of html.matchAll(/data-label-for="([^"]*)"[^>]*>([^<]*)</g)) {
    labels.set(unescapeHtml(m[1] ?? ""), unescapeHtml(m[2] ?? ""));
  }
  const marks = [
    ...html.matchAll(/data-page-index="(\d+)"/g),
    ...html.matchAll(/data-field-id="([^"]*)" data-control="([^"]*)"/g),
  ].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out: HtmlField[] = [];
  let page = 0;
  for (let i = 0; i < marks.length; i++) {
    const m = marks[i];
    if (m === undefined) continue;
    if (m[2] === undefined) {
      page = Number(m[1]);
      continue;
    }
    const start = m.index ?? 0;
    const end = marks[i + 1]?.index ?? html.length;
    const chunk = html.slice(start, end);
    const fieldId = unescapeHtml(m[1] ?? "");
    const opening = /^[^>]*/.exec(chunk)?.[0] ?? "";
    const behavior = /\sdata-behavior="([^"]*)"/.exec(opening)?.[1];
    const dependsOn = /\sdata-depends-on="([^"]*)"/.exec(opening)?.[1];
    out.push({
      fieldId,
      control: m[2],
      label: labels.get(fieldId) ?? "",
      pageIndex: page,
      react: /\sdata-react(?:="true")?[\s>]/.test(chunk),
      required: /data-required="true"/.test(opening),
      ...(behavior === undefined ? {} : { behavior }),
      ...(dependsOn === undefined
        ? {}
        : { dependsOn: unescapeHtml(dependsOn) }),
    });
  }
  return out;
}

/** BR-CHK-2: the page and the catalog list the same fields, labels, controls and pages. */
export function catalogProblems(
  file: string,
  form: FixtureForm,
  html: string,
): string[] {
  const problems: string[] = [];
  const page = new Map(htmlFields(html).map((f) => [f.fieldId, f]));
  const listed = new Set<string>();
  for (const p of form.pages) {
    for (const f of p.fields) {
      listed.add(f.fieldId);
      const h = page.get(f.fieldId);
      if (h === undefined) {
        problems.push(`${file}: ${f.fieldId}: not_on_page`);
        continue;
      }
      if (h.label !== f.label)
        problems.push(`${file}: ${f.fieldId}: label_differs`);
      if (h.control !== f.control)
        problems.push(`${file}: ${f.fieldId}: control_differs`);
      if (h.pageIndex !== p.pageIndex)
        problems.push(`${file}: ${f.fieldId}: page_differs`);
      if (h.react !== (f.react === true))
        problems.push(`${file}: ${f.fieldId}: react_differs`);
      if (h.required !== f.label.endsWith(" *"))
        problems.push(`${file}: ${f.fieldId}: required_mark_differs`);
      if (h.behavior !== f.behavior)
        problems.push(`${file}: ${f.fieldId}: behavior_differs`);
      if (h.dependsOn !== f.dependsOn)
        problems.push(`${file}: ${f.fieldId}: depends_on_differs`);
    }
  }
  for (const id of page.keys()) {
    if (!listed.has(id)) problems.push(`${file}: ${id}: not_in_catalog`);
  }
  return problems;
}

// ---------- BR-CHK-5 and BR-SC7-2: expected violations ----------

/**
 * The location, arrangement and pay constraints a posting breaks or cannot be checked against,
 * from its facts alone (BR-SC7-2). A remote posting is not checked for location. Must-haves are
 * read from the posting text by a person and are not derived here.
 */
export function factConstraints(
  q: QuestionnaireFixture["questionnaire"],
  facts: Posting["facts"],
): { violations: string[]; unknowns: string[] } {
  const violations: string[] = [];
  const unknowns: string[] = [];
  if (facts.arrangement === null) unknowns.push("arrangement");
  else if (!q.arrangements.includes(facts.arrangement))
    violations.push("arrangement");
  if (facts.arrangement !== "remote") {
    if (facts.location === null) unknowns.push("location");
    else if (!q.locations.includes(facts.location)) violations.push("location");
  }
  if (q.minPay !== null) {
    if (facts.payMax === null) unknowns.push("min_pay");
    else if (facts.payMax < q.minPay) violations.push("min_pay");
  }
  return { violations, unknowns };
}

// ---------- BR-CHK-5 and BR-SC7-5: the top-3 agreement record (patterns 4.4) ----------

const MIN_AGREEMENTS = 3;
const NOT_A_TEAMMATE = /claude/i;

/**
 * Problems with one top-3 record. A record may be empty only while `proposed` (the schema checks
 * that). A proposed record needs a teammate as proposer and existing postings; an `agreed` record
 * also needs at least three different names that agreed after the proposal and at or before the
 * status was set, and every objection resolved by then. An objection after that time needs
 * `reopened`. Timestamps are ISO 8601 UTC, so text order is time order.
 */
export function top3Problems(
  record: Top3Record,
  postingIds: ReadonlySet<string>,
): string[] {
  const at = `top3 ${record.questionnaireId}`;
  const problems: string[] = [];
  for (const id of record.postingIds) {
    if (!postingIds.has(id)) problems.push(`${at}: ${id}: unknown_posting`);
  }
  if (record.proposedBy !== null && NOT_A_TEAMMATE.test(record.proposedBy))
    problems.push(`${at}: proposedBy: proposed_by_a_teammate_only`);
  for (const a of record.agreedBy) {
    if (NOT_A_TEAMMATE.test(a.name))
      problems.push(`${at}: agreedBy: agreed_by_teammates_only`);
  }
  if (record.status !== "agreed") return problems;
  const proposedAt = record.proposedAt ?? "";
  const statusAt = record.statusAt ?? "";
  const names = new Set(
    record.agreedBy
      .filter((a) => a.at >= proposedAt && a.at <= statusAt)
      .map((a) => a.name.trim().toLowerCase()),
  );
  if (names.size < MIN_AGREEMENTS)
    problems.push(`${at}: agreedBy: three_teammates_before_agreed`);
  for (const o of record.objections) {
    if (o.at > statusAt)
      problems.push(`${at}: objections: reopened_after_objection`);
    else if (o.resolvedAt === null || o.resolvedAt > statusAt)
      problems.push(`${at}: objections: objection_resolved_before_agreed`);
  }
  return problems;
}

// ---------- BR-CHK-6: synthetic data ----------

const RESERVED_DOMAIN = /(^|\.)(example\.(com|org|net)|[a-z0-9-]+\.test)$/i;

/** BR-DATA-2 and BR-DATA-5: a reserved domain or a subdomain of one. */
export function isReservedDomain(host: string): boolean {
  return RESERVED_DOMAIN.test(host);
}

/** BR-DATA-2, 3 and 5 in one text: problems name the file and rule only. */
export function syntheticDataProblems(file: string, text: string): string[] {
  const problems: string[] = [];
  for (const m of text.matchAll(
    /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
  )) {
    if (!isReservedDomain(m[1] ?? ""))
      problems.push(`${file}: email_reserved_domain`);
  }
  for (const m of text.matchAll(/https?:\/\/([^/\s"'<>]+)/g)) {
    if (!isReservedDomain((m[1] ?? "").replace(/:\d+$/, "")))
      problems.push(`${file}: link_reserved_domain`);
  }
  for (const m of text.matchAll(/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b/g)) {
    const [, exchange, line] =
      /^\d{3}[-. ](\d{3})[-. ](\d{4})$/.exec(m[0]) ?? [];
    const n = Number(line);
    if (exchange !== "555" || n < 100 || n > 199)
      problems.push(`${file}: phone_reserved_range`);
  }
  return problems;
}

/**
 * The text a page shows outside the option lists of its choice controls (BR-DATA-7): markup,
 * `<option>` elements and `role="option"` items removed.
 */
export function pageText(html: string): string {
  return unescapeHtml(
    html
      .replace(/<option[^>]*>[^<]*<\/option>/g, " ")
      .replace(/<div role="option"[^>]*>[^<]*<\/div>/g, " ")
      .replace(/<[^>]+>/g, " "),
  );
}
