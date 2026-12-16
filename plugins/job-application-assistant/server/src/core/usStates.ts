// The US state table (U3 domain-entities.md 5, BR-OPT-1; U2 CQ1, U6 BR-FORM-15): a two-letter
// code and its full name are the same value, so a profile "NY" matches the option "New York" and
// the other way round. 50 states and the District of Columbia. Pure data, no I/O (U3-COMP-2).
import { normalizeShown } from "./ruleSafety.js";

export const US_STATES: readonly (readonly [code: string, name: string])[] = [
  ["AL", "Alabama"],
  ["AK", "Alaska"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["DC", "District of Columbia"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["HI", "Hawaii"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"],
];

const CODE_BY_TEXT = new Map<string, string>();
for (const [code, name] of US_STATES) {
  CODE_BY_TEXT.set(code.toLowerCase(), code);
  CODE_BY_TEXT.set(normalizeShown(name), code);
}

/** The state's two-letter code when the text is a code or a full name (any case), else null. */
export function stateCode(text: string): string | null {
  return CODE_BY_TEXT.get(normalizeShown(text)) ?? null;
}

/** True when both texts name the same state, by code or by name. Symmetric. */
export function sameState(a: string, b: string): boolean {
  const x = stateCode(a);
  return x !== null && x === stateCode(b);
}
