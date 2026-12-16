// Word count shared by the plugin (C8: check_answer, find_answers, save_answer) and the U6 demo
// scorer (SC5), so the two can never disagree (U2 functional design Q17 A, BR-ANS-8).

/** A word is a run of characters that are not white space. */
export function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}
