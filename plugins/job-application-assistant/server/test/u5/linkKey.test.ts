// U5 keys (step 5): linkKey (DE 1, P-U5-1, P-U5-2), identityKey (DE 2), the shared normalization
// (NFR Design Q5 A) and the message ID (DE 4, P-U5-5).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MessageIdSchema } from "../../src/core/schema.js";
import {
  identityKey,
  linkKey,
  messageIdOf,
  messageKey,
  normalizeText,
  stripMessageId,
  textMessageId,
} from "../../src/core/linkKey.js";
import { check } from "../pbt.js";
import {
  buildLink,
  linkNoiseArb,
  linkPartsArb,
  messyTextArb,
  textVariantArb,
} from "./arbitraries.js";

describe("linkKey (DE 1)", () => {
  it.each([
    [
      "https://www.Careers.example.com/larkspur/101/?utm_source=mail#apply",
      "careers.example.com/larkspur/101",
    ],
    [
      "http://boards.example.com/acme/jobs?gh_jid=123&ref=li",
      "boards.example.com/acme/jobs?gh_jid=123",
    ],
    [
      "https://boards.example.com/acme/jobs?gh_jid=124",
      "boards.example.com/acme/jobs?gh_jid=124",
    ],
  ])("the examples of DE 1: %s", (link, key) => {
    expect(linkKey(link)).toBe(key);
  });

  it("drops default ports for either scheme and keeps other ports", () => {
    expect(linkKey("http://a.example.com:443/x")).toBe("a.example.com/x");
    expect(linkKey("https://a.example.com:80/x")).toBe("a.example.com/x");
    expect(linkKey("https://a.example.com:8443/x")).toBe(
      "a.example.com:8443/x",
    );
  });

  it("sorts the kept parameters by name, then value, keeping their case and encoding", () => {
    expect(linkKey("https://a.com/j?b=2&A=1&b=1&x=%2F&UTM_x=9&Source=s")).toBe(
      "a.com/j?A=1&b=1&b=2&x=%2F",
    );
  });

  it("keeps the path's case, drops every trailing slash and every leading www.", () => {
    expect(linkKey("https://www.www.a.com/Jobs/A//")).toBe("a.com/Jobs/A");
    expect(linkKey("https://a.com/")).toBe("a.com");
    expect(linkKey("https://www./")).toBe("www.");
  });

  it("handles parameters without a value, encoded names and broken escapes", () => {
    expect(linkKey("https://a.com/j?flag&b=1")).toBe("a.com/j?b=1&flag");
    expect(linkKey("https://a.com/j?utm%5Fsource=x&r%65f=y&k=1")).toBe(
      "a.com/j?k=1",
    );
    expect(linkKey("https://a.com/j?%E0%A4%A=1&utm_x=2")).toBe(
      "a.com/j?%E0%A4%A=1",
    );
    expect(linkKey("https://a.com/j?b=2&b=10&a")).toBe("a.com/j?a&b=10&b=2");
  });

  it("leaves out a user name and password", () => {
    expect(linkKey("https://me:secret@a.com/x")).toBe("a.com/x");
  });

  it("P-U5-1: the noise a link carries never changes its key", () => {
    check(
      fc.property(linkPartsArb, linkNoiseArb, (parts, noise) => {
        expect(linkKey(buildLink(parts, noise))).toBe(
          linkKey(buildLink(parts)),
        );
      }),
    );
  });

  it("P-U5-1: different paths or kept parameters give different keys", () => {
    check(
      fc.property(linkPartsArb, linkPartsArb, (a, b) => {
        const same =
          a.host === b.host &&
          a.port === b.port &&
          a.path.replace(/\/+$/, "") === b.path.replace(/\/+$/, "") &&
          JSON.stringify([...a.params].sort()) ===
            JSON.stringify([...b.params].sort());
        expect(linkKey(buildLink(a)) === linkKey(buildLink(b))).toBe(same);
      }),
    );
  });

  it("P-U5-2: the key of a key is the same key", () => {
    check(
      fc.property(linkPartsArb, linkNoiseArb, (parts, noise) => {
        const key = linkKey(buildLink(parts, noise));
        expect(linkKey(`https://${key}`)).toBe(key);
      }),
    );
  });
});

describe("identityKey and the shared normalization (DE 2, NFR Design Q5 A)", () => {
  it("ignores case, spacing and punctuation", () => {
    expect(identityKey("Globex, Inc.")).toBe(identityKey("globex inc"));
    expect(identityKey("  Data  Analyst ")).toBe("data analyst");
    expect(identityKey("New York, NY")).not.toBe(identityKey("NYC"));
  });

  it("treats NFKC-equivalent text as the same and keeps letters with marks whole", () => {
    expect(identityKey("Café\u00a0Ｌａｂｓ")).toBe(
      identityKey("cafe\u0301 labs"),
    );
    expect(identityKey("हिन्दी डेटा")).toBe("हिन्दी डेटा");
    expect(normalizeText("ﬁle")).toBe("file");
  });

  it("is idempotent and has no case, punctuation or double spaces", () => {
    check(
      fc.property(messyTextArb, (t) => {
        const k = identityKey(t);
        expect(identityKey(k)).toBe(k);
        expect(k).toBe(k.trim());
        expect(k).not.toMatch(/ {2}/);
      }),
    );
  });

  it("gives every variant of a text the same identity", () => {
    check(
      fc.property(
        messyTextArb.chain((t) => fc.tuple(fc.constant(t), textVariantArb(t))),
        ([t, v]) => {
          expect(identityKey(v)).toBe(identityKey(t));
        },
      ),
    );
  });
});

describe("message IDs (DE 4)", () => {
  it("removes one pair of angle brackets from a header ID", () => {
    expect(stripMessageId("<abc@mail.example>")).toBe("abc@mail.example");
    expect(stripMessageId("<<a>>")).toBe("<a>");
    expect(stripMessageId("abc")).toBe("abc");
    expect(stripMessageId("<>")).toBe("<>");
    expect(messageIdOf({ messageId: "<x@y>" })).toBe("x@y");
  });

  it("hashes pasted text to a txt- ID of 68 characters within U1's bound", () => {
    const id = messageIdOf({ messageText: "Hello" });
    expect(id).toMatch(/^txt-[0-9a-f]{64}$/);
    expect(MessageIdSchema.safeParse(id).success).toBe(true);
    expect(textMessageId("Hello")).toBe(id);
    expect(messageKey("  Hello \n  World ")).toBe("hello world");
  });

  it("P-U5-5: case, white space and NFKC forms give the same ID; other text another", () => {
    check(
      fc.property(
        messyTextArb.chain((t) => fc.tuple(fc.constant(t), textVariantArb(t))),
        ([t, v]) => {
          expect(textMessageId(v)).toBe(textMessageId(t));
          expect(MessageIdSchema.safeParse(textMessageId(t)).success).toBe(
            true,
          );
        },
      ),
    );
    check(
      fc.property(messyTextArb, messyTextArb, (a, b) => {
        fc.pre(messageKey(a) !== messageKey(b));
        expect(textMessageId(a)).not.toBe(textMessageId(b));
      }),
    );
  });
});
