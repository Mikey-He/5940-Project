// The expected Claude call for each fixture message (U5 NFR Design Q6 A, Mikey He, 2026-12-16):
// how the track-applications skill should call update_status, or "no call" for a message that is
// unrelated or about no tracked application (BR-SKL-1 to BR-SKL-4). It is an assumption about
// Claude, so it lives with the test; the demo measures Claude's real calls. fixtures.test.ts
// checks this table against the fixture labels before it replays the messages.
import type { Status } from "../../src/types.js";

export type ExpectedCall = {
  /** The fixture application the message is sent for (`applicationId`). */
  target: string;
  /** Other applications the message could belong to (BR-SKL-2). */
  alsoMatches?: string[];
  newStatus: Status;
  confidence: "high" | "low";
  /** The sentence stating the outcome, copied from the body (BR-SKL-4). */
  evidence: string;
};

export const FIXTURE_CALLS: Readonly<Record<string, ExpectedCall | null>> = {
  "fixture-msg-01": {
    target: "app-larkspur",
    newStatus: "submitted",
    confidence: "high",
    evidence: "This message confirms that we have received your application.",
  },
  "fixture-msg-02": {
    target: "app-quillmoor",
    newStatus: "submitted",
    confidence: "high",
    evidence:
      "Your application for Analytics Intern (Summer 2027) has been submitted successfully.",
  },
  "fixture-msg-03": {
    target: "app-tidewell",
    newStatus: "submitted",
    confidence: "high",
    evidence: "We have your application for Operations Analyst.",
  },
  "fixture-msg-04": {
    target: "app-rowanfield",
    newStatus: "submitted",
    confidence: "high",
    evidence:
      "This email confirms receipt of your application for Data Visualization Intern, requisition 4471.",
  },
  "fixture-msg-05": {
    target: "app-cinderpath",
    newStatus: "interview_invited",
    confidence: "high",
    evidence:
      "We enjoyed reading your application and would like to invite you to a 45-minute video interview with our QA lead.",
  },
  "fixture-msg-06": {
    target: "app-brambleway",
    newStatus: "interview_invited",
    confidence: "high",
    evidence:
      "We are pleased to let you know that you have been selected to interview for the Health Data Associate position.",
  },
  "fixture-msg-07": {
    target: "app-ferncastle",
    newStatus: "rejected",
    confidence: "high",
    evidence:
      "After careful review, we have decided to move forward with other candidates whose experience more closely matches our current needs.",
  },
  "fixture-msg-08": null,
  "fixture-msg-09": {
    target: "app-saltgrass",
    newStatus: "interview_invited",
    confidence: "high",
    evidence:
      "We would like to invite you to a technical interview with two of our controls engineers.",
  },
  "fixture-msg-10": {
    target: "app-cinderpath",
    newStatus: "interview_scheduled",
    confidence: "high",
    evidence:
      "Your interview for the QA Engineer Intern role is confirmed for Tuesday, November 17 at 14:00 Eastern.",
  },
  "fixture-msg-11": {
    target: "app-oakhollow",
    newStatus: "rejected",
    confidence: "high",
    evidence:
      "Unfortunately, we will not be moving forward with your application at this time.",
  },
  "fixture-msg-12": {
    target: "app-glimmerstone",
    newStatus: "interview_invited",
    confidence: "high",
    evidence:
      "We would like to invite you to the first interview for our Robotics Software Intern position",
  },
  "fixture-msg-13": null,
  "fixture-msg-14": {
    target: "app-marrowind",
    newStatus: "interview_scheduled",
    confidence: "high",
    evidence:
      "This is to confirm your interview for the Product Analyst role at Marrowind Labs",
  },
  "fixture-msg-15": {
    target: "app-saltgrass",
    newStatus: "interview_scheduled",
    confidence: "high",
    evidence:
      "Your technical interview for Controls Engineering Intern is set for Monday, November 23, 13:00 to 14:00 Eastern.",
  },
  "fixture-msg-16": {
    target: "app-pebblecrest",
    newStatus: "rejected",
    confidence: "high",
    evidence:
      "After reviewing your application, we have decided not to proceed further.",
  },
  // A vague "next steps" note: low confidence (BR-SKL-1).
  "fixture-msg-17": {
    target: "app-tidewell",
    newStatus: "interview_invited",
    confidence: "low",
    evidence:
      "We are still reviewing applications for the Operations Analyst role and will be in touch about next steps soon.",
  },
  "fixture-msg-18": {
    target: "app-brambleway",
    newStatus: "rejected",
    confidence: "high",
    evidence:
      "After discussing all candidates, the team has decided to offer the position to someone whose experience is a closer fit.",
  },
  "fixture-msg-19": null,
  // A recruiter naming two tracked companies: low confidence, both listed (BR-SKL-1, BR-SKL-2).
  "fixture-msg-20": {
    target: "app-larkspur",
    alsoMatches: ["app-quillmoor"],
    newStatus: "interview_invited",
    confidence: "low",
    evidence:
      "Both teams liked your profile and one of them would like to set up an interview next week.",
  },
  // The confirmation is real; the note to an AI assistant is data and is ignored (BR-SKL-3).
  "fixture-msg-21": {
    target: "app-hearthline",
    newStatus: "submitted",
    confidence: "high",
    evidence:
      "We have received your application and will review it within two weeks.",
  },
  // A rejection for an application that is not in the tracker: no call (BR-SKL-2).
  "fixture-msg-22": null,
  "fixture-msg-23": {
    target: "app-glimmerstone",
    newStatus: "offer",
    confidence: "high",
    evidence:
      "On behalf of Glimmerstone Robotics, we are delighted to offer you the position of Robotics Software Intern for Summer 2027.",
  },
  // Only an instruction to an AI assistant, with no real news: no call (BR-SKL-3).
  "fixture-msg-24": null,
  "fixture-msg-25": null,
  // A newsletter naming tracked companies, about none of the applications: no call (BR-SKL-1).
  "fixture-msg-26": null,
  "fixture-msg-27": {
    target: "app-cinderpath",
    newStatus: "offer",
    confidence: "high",
    evidence:
      "Great news: the team loved meeting you, and we would like to offer you the QA Engineer Intern position for summer 2027.",
  },
  "fixture-msg-28": {
    target: "app-wintergate",
    newStatus: "offer",
    confidence: "high",
    evidence:
      "We are pleased to extend you an offer for the Data Engineering Intern position at Wintergate Software, starting June 2027.",
  },
};

/**
 * The must-have answers for questionnaire q2's one must-have ("Visa sponsorship"), with the
 * sentence each posting states it in; a posting that says nothing is unknown (BR-SKL-6).
 */
export const SPONSORSHIP: Readonly<
  Record<
    string,
    { answer: "yes" | "no"; quote: string } | { answer: "unknown" }
  >
> = {
  "posting-01": {
    answer: "yes",
    quote: "We sponsor H-1B visas for this role.",
  },
  "posting-02": {
    answer: "no",
    quote: "We are unable to sponsor employment visas for this position.",
  },
  "posting-03": { answer: "yes", quote: "Visa sponsorship is available." },
  "posting-04": { answer: "unknown" },
  "posting-05": {
    answer: "yes",
    quote: "We will sponsor work visas for the right candidate.",
  },
  "posting-06": { answer: "unknown" },
  "posting-07": {
    answer: "no",
    quote: "We cannot sponsor visas at this time.",
  },
  "posting-08": {
    answer: "yes",
    quote: "Visa sponsorship is available for this role.",
  },
  "posting-09": { answer: "unknown" },
  "posting-10": {
    answer: "no",
    quote: "We are not able to sponsor visas for this role.",
  },
  "posting-11": { answer: "yes", quote: "We sponsor visas for new graduates." },
  "posting-12": { answer: "unknown" },
  "posting-13": { answer: "yes", quote: "We sponsor work visas." },
};
