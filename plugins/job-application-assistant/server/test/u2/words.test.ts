import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { countWords } from "../../src/core/words.js";
import { wordCount } from "../../demo/score/normalize.js";
import { check } from "../pbt.js";

describe("countWords (BR-ANS-8, functional design Q17 A)", () => {
  it("counts runs of non-space characters", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   \n\t ")).toBe(0);
    expect(countWords("one")).toBe(1);
    expect(countWords("  one\ttwo\nthree ")).toBe(3);
    expect(countWords("well-known, isn't it")).toBe(3);
    expect(countWords("a - b")).toBe(3);
    expect(countWords("line one\r\nline two")).toBe(4);
  });

  it("is the scorer's word count (SC5 measures what the plugin checks)", () => {
    expect(wordCount).toBe(countWords);
  });

  it("joining two texts with a space adds their counts", () => {
    check(
      fc.property(fc.string(), fc.string(), (a, b) => {
        expect(countWords(`${a} ${b}`)).toBe(countWords(a) + countWords(b));
      }),
    );
  });
});
