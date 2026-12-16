// Control and page fingerprints (U1; BR-FP-1 to BR-FP-9; business-logic-model.md 4.2, 4.3).
// Claude never supplies a fingerprint: the server computes both (BR-FP-7).
import { createHash } from "node:crypto";
import type { Field } from "../types.js";
import { labelKey } from "./labels.js";

/** Fingerprint format version (BR-FP-8). Change it whenever the inputs below change. */
export const FINGERPRINT_VERSION = 1;

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** JSON with object keys sorted and no spaces (BR-FP-1). */
export function canonicalJson(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k] ?? null)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function hash16(json: string): string {
  return createHash("sha256").update(json, "utf8").digest("hex").slice(0, 16);
}

/** BR-FP-1 to BR-FP-4: `cf_` + 16 hex characters. */
export function controlFingerprint(field: Field): string {
  const s = field.structure;
  const input: Json = {
    v: FINGERPRINT_VERSION,
    type: field.type,
    role: s?.role ?? null,
    tag: s?.tag ?? null,
    labelKey: labelKey(field),
    parts: s?.parts ?? null,
    pattern: s?.pattern ?? null,
    optionCount:
      field.type === "select" || field.type === "radio"
        ? (s?.optionCount ?? null)
        : null,
  };
  return `cf_${hash16(canonicalJson(input))}`;
}

/**
 * BR-FP-5, BR-FP-6, BR-FP-9: `pf_` + 16 hex characters from the lowercase host, the path without
 * a trailing slash, and the sorted control fingerprints. Query string and fragment are dropped.
 * Throws a TypeError for a URL that is not http or https; tool inputs are validated before this.
 */
export function pageFingerprint(
  pageUrl: string,
  fields: readonly Field[],
): string {
  const url = new URL(pageUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new TypeError("page URL must be http or https");
  }
  const input: Json = {
    v: FINGERPRINT_VERSION,
    host: url.host.toLowerCase(),
    path: url.pathname.replace(/\/$/, ""),
    controls: fields.map(controlFingerprint).sort(),
  };
  return `pf_${hash16(canonicalJson(input))}`;
}
