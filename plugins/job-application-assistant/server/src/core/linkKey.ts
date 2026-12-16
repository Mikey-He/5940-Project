// U5 keys (C22, C23): the link key, the shared text normalization, the identity key and the
// message ID. Pure functions (domain-entities.md 1, 2, 4; nfr-design-patterns.md 6).
import { createHash } from "node:crypto";

const TRACKING = new Set(["gclid", "fbclid", "ref", "source"]);

/** A parameter's name as compared with the tracking list: decoded when possible, lowercase. */
function decodedName(name: string): string {
  try {
    return decodeURIComponent(name.replace(/\+/g, " ")).toLowerCase();
  } catch {
    return name.toLowerCase();
  }
}

function isTracking(name: string): boolean {
  const n = decodedName(name);
  return n.startsWith("utm_") || TRACKING.has(n);
}

const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * DE 1: host without scheme, leading `www.` or default port, then the path without trailing `/`,
 * then the remaining query parameters sorted by name and value, without tracking parameters.
 * The link must be an absolute http or https URL (U1 WebLinkSchema).
 */
export function linkKey(link: string): string {
  const url = new URL(link);
  let host = url.hostname.toLowerCase();
  while (host.startsWith("www.") && host.length > 4) host = host.slice(4);
  const port = url.port === "" || url.port === "80" || url.port === "443";
  const path = url.pathname.replace(/\/+$/, "");
  const params = url.search
    .slice(1)
    .split("&")
    .filter((raw) => raw !== "")
    .map((raw) => {
      const eq = raw.indexOf("=");
      const cut = eq < 0 ? raw.length : eq;
      return { name: raw.slice(0, cut), value: raw.slice(cut), raw };
    })
    .filter((p) => !isTracking(p.name))
    .sort((a, b) => order(a.name, b.name) || order(a.value, b.value))
    .map((p) => p.raw);
  return `${host}${port ? "" : `:${url.port}`}${path}${params.length > 0 ? `?${params.join("&")}` : ""}`;
}

/** The normalization shared by the three keys (DE 2, NFR Design Q5 A): NFKC, then lowercase. */
export function normalizeText(text: string): string {
  return text.normalize("NFKC").toLowerCase();
}

/** DE 2: letters (with their marks) and digits only, single spaces, trimmed. */
export function identityKey(text: string): string {
  return normalizeText(text)
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

/** DE 4: the message text as hashed, with white space collapsed. */
export function messageKey(text: string): string {
  return normalizeText(text).replace(/\s+/gu, " ").trim();
}

/** DE 4: the header's Message-ID without one pair of surrounding `<` `>`. */
export function stripMessageId(messageId: string): string {
  return messageId.length > 2 &&
    messageId.startsWith("<") &&
    messageId.endsWith(">")
    ? messageId.slice(1, -1)
    : messageId;
}

/** DE 4: `txt-` and the SHA-256 of the message text after `messageKey`; the text is not kept. */
export function textMessageId(messageText: string): string {
  return `txt-${createHash("sha256").update(messageKey(messageText), "utf8").digest("hex")}`;
}

/** The message ID of a message source: the stripped header ID, or the hash of the text. */
export function messageIdOf(source: {
  messageId?: string;
  messageText?: string;
}): string {
  return source.messageId !== undefined
    ? stripMessageId(source.messageId)
    : textMessageId(String(source.messageText));
}
