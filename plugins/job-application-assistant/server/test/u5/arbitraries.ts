// U5 generators (PBT-07, U5-TEST-2): links with the parts the link key drops, message texts with
// spacing, case and NFKC variants, and the building blocks of the tracker and fit tests.
import fc from "fast-check";
import { hostArb, pathArb } from "../arbitraries.js";

const paramName = fc
  .stringMatching(/^[a-z][a-z0-9_]{0,8}$/)
  .filter(
    (n) =>
      !n.startsWith("utm_") &&
      !["gclid", "fbclid", "ref", "source"].includes(n),
  );
const paramValue = fc.stringMatching(/^[A-Za-z0-9%_.-]{0,10}$/);

/** A link's parts that the key keeps: host, path and non-tracking parameters. */
export const linkPartsArb = fc.record({
  host: hostArb.filter((h) => !h.startsWith("www.")),
  path: pathArb,
  params: fc.array(fc.tuple(paramName, paramValue), { maxLength: 4 }),
  port: fc.constantFrom<string | null>(null, "8080", "3000"),
});
export type LinkParts =
  typeof linkPartsArb extends fc.Arbitrary<infer T> ? T : never;

export const trackingParamArb = fc
  .oneof(
    fc.stringMatching(/^[a-z]{1,8}$/).map((s) => `utm_${s}`),
    fc.constantFrom("gclid", "fbclid", "ref", "source", "UTM_Source", "Ref"),
  )
  .chain((name) => paramValue.map((v) => `${name}=${v}`));

/** The noise a link may carry that the key drops (DE 1). */
export const linkNoiseArb = fc.record({
  scheme: fc.constantFrom("http", "https"),
  www: fc.boolean(),
  upperHost: fc.boolean(),
  defaultPort: fc.constantFrom<string | null>(null, "80", "443"),
  trailingSlash: fc.boolean(),
  fragment: fc.option(fc.stringMatching(/^[A-Za-z0-9-]{0,10}$/), { nil: null }),
  tracking: fc.array(trackingParamArb, { maxLength: 3 }),
  shuffleSeed: fc.integer(),
});
export type LinkNoise =
  typeof linkNoiseArb extends fc.Arbitrary<infer T> ? T : never;

function shuffle<T>(items: T[], seed: number): T[] {
  const out = [...items];
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Builds a link from its kept parts and the noise. */
export function buildLink(p: LinkParts, n?: LinkNoise): string {
  const host = `${n?.www === true ? "www." : ""}${n?.upperHost === true ? p.host.toUpperCase() : p.host}`;
  const port = p.port ?? n?.defaultPort ?? null;
  const path =
    n?.trailingSlash === true && !p.path.endsWith("/") ? `${p.path}/` : p.path;
  const params = p.params.map(([k, v]) => `${k}=${v}`);
  const all =
    n === undefined
      ? params
      : shuffle([...params, ...n.tracking], n.shuffleSeed);
  const query = all.length > 0 ? `?${all.join("&")}` : "";
  const fragment = n?.fragment == null ? "" : `#${n.fragment}`;
  return `${n?.scheme ?? "https"}://${host}${port === null ? "" : `:${port}`}${path}${query}${fragment}`;
}

/** Text with letters, digits, punctuation, spaces and characters that NFKC changes. */
export const messyTextArb = fc
  .array(
    fc.oneof(
      { weight: 8, arbitrary: fc.stringMatching(/^[A-Za-z0-9]{1,8}$/) },
      {
        weight: 2,
        arbitrary: fc.constantFrom(",", ".", "-", "'", "!", "?", ":"),
      },
      {
        weight: 3,
        arbitrary: fc.constantFrom(" ", "  ", "\t", "\n", "\u00a0", "\u3000"),
      },
      {
        weight: 1,
        arbitrary: fc.constantFrom(
          "café",
          "cafe\u0301",
          "ﬁle",
          "Ｆｕｌｌ",
          "Ångström",
        ),
      },
    ),
    { minLength: 1, maxLength: 20 },
  )
  .map((parts) => parts.join(""));

/** A variant of the text that every key treats as the same: case, white space and NFKC forms. */
export const textVariantArb = (text: string) =>
  fc
    .record({
      upper: fc.boolean(),
      nbsp: fc.boolean(),
      decompose: fc.boolean(),
      pad: fc.boolean(),
    })
    .map(({ upper, nbsp, decompose, pad }) => {
      let t = upper ? text.toUpperCase() : text;
      if (nbsp) t = t.replace(/ /g, "\u00a0");
      if (decompose) t = t.normalize("NFD");
      if (pad) t = `  ${t.replace(/\s+/gu, (m) => `${m} `)}\n`;
      return t;
    });
