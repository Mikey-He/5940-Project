// The US state table (core/usStates.ts; U3 domain-entities.md 5, BR-OPT-1); property P-U3-10's
// state table part.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { US_STATES, sameState, stateCode } from "../../src/core/usStates.js";
import { check } from "../pbt.js";

describe("the US state table", () => {
  it("has the 50 states and DC, each code and name once", () => {
    expect(US_STATES).toHaveLength(51);
    expect(new Set(US_STATES.map(([c]) => c)).size).toBe(51);
    expect(new Set(US_STATES.map(([, n]) => n)).size).toBe(51);
    for (const [code] of US_STATES) expect(code).toMatch(/^[A-Z]{2}$/);
    expect(stateCode("District of Columbia")).toBe("DC");
  });

  it("matches a code with its name in any case and spacing", () => {
    expect(sameState("NY", "New York")).toBe(true);
    expect(sameState("new  york ", "ny")).toBe(true);
    expect(sameState("CA", "California")).toBe(true);
    expect(sameState("NY", "NY")).toBe(true);
  });

  it("does not match different states or unknown text", () => {
    expect(sameState("NY", "New Jersey")).toBe(false);
    expect(sameState("Ontario", "Ontario")).toBe(false);
    expect(sameState("", "")).toBe(false);
    expect(sameState("N.Y.", "New York")).toBe(false);
    expect(stateCode("Yorkshire")).toBeNull();
  });

  it("P-U3-10: the match is symmetric, and a code and its name match both ways", () => {
    const entry = fc.constantFrom(...US_STATES);
    const text = fc.oneof(
      entry.map(([c]) => c),
      entry.map(([, n]) => n),
      entry.map(([c]) => c.toLowerCase()),
      entry.map(([, n]) => n.toUpperCase()),
      fc.string({ maxLength: 20 }),
    );
    check(
      fc.property(text, text, (a, b) => {
        expect(sameState(a, b)).toBe(sameState(b, a));
      }),
    );
    check(
      fc.property(entry, ([code, name]) => {
        expect(sameState(code, name)).toBe(true);
        expect(sameState(name, code)).toBe(true);
      }),
    );
  });
});
