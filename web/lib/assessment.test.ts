import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assessmentHeartbeatStatus,
  assessmentTitle,
  classifyAssessment,
  resolveLiveAssessmentKind,
  shouldDropStaleAssessment,
  shouldLogAssessmentLeave,
} from "./assessment";
import { evaluateHeartbeat } from "./heartbeat";

const COURSE_ID = "abb5810f-a745-4fbd-a1c1-414f3335cadd";
const QUIZ_VIEW = "6daa396d-2f25-5f4e-a809-8a6bc53f3c3b";
const QUIZ_URL = `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=${QUIZ_VIEW}`;
const NEXT_URL = `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=71ecf7cc-62d7-5425-9ee8-2b4b8e4a42ca`;

const focused = { tabVisible: true, windowFocused: true, idle: false };

describe("classifyAssessment", () => {
  it("detects a NetAcad module quiz heading", () => {
    assert.equal(
      classifyAssessment({
        title: "Cisco Networking Academy",
        headings: ["1.6.2 Module Quiz - Communications in a Connected World"],
      }),
      "quiz",
    );
    assert.equal(
      classifyAssessment({ headings: ["Module 1: Quiz"] }),
      "quiz",
    );
    assert.equal(classifyAssessment({ headings: ["Quiz"] }), "quiz");
  });

  it("detects final and checkpoint exams", () => {
    assert.equal(
      classifyAssessment({ headings: ["Final Exam - Introduction to Networks"] }),
      "exam",
    );
    assert.equal(classifyAssessment({ headings: ["Checkpoint Exam"] }), "exam");
    assert.equal(classifyAssessment({ headings: ["Course Final Exam"] }), "exam");
  });

  it("ignores Check Your Understanding, Packet Tracer, and labs", () => {
    assert.equal(
      classifyAssessment({
        headings: ["1.1.8 Check Your Understanding - Network Types"],
      }),
      null,
    );
    assert.equal(
      classifyAssessment({ headings: ["1.5.5 Packet Tracer - Network Representation"] }),
      null,
    );
    assert.equal(
      classifyAssessment({ headings: ["1.5.4 Lab - My Local Network"] }),
      null,
    );
  });

  it("does not treat a normal lesson as a quiz", () => {
    assert.equal(
      classifyAssessment({
        title: "Cisco Networking Academy",
        headings: ["1.1.1 Networking Today", "What did I learn in this module?"],
      }),
      null,
    );
  });

  it("prefers exam when both quiz and exam headings exist", () => {
    assert.equal(
      classifyAssessment({
        headings: ["Module Quiz", "Final Exam"],
      }),
      "exam",
    );
  });

  it("picks the matching heading as the short title", () => {
    assert.equal(
      assessmentTitle({
        title: "Cisco Networking Academy",
        headings: ["1.6.2 Module Quiz - Communications in a Connected World"],
      }),
      "1.6.2 Module Quiz - Communications in a Connected World",
    );
  });

  it("ignores a sidebar Module Quiz when the current lesson is something else", () => {
    assert.equal(
      classifyAssessment({
        title: "Cisco Networking Academy",
        current: ["1.2 Network Types"],
        headings: ["Module Quiz", "1.6.2 Module Quiz - Communications in a Connected World"],
      }),
      null,
    );
  });

  it("stops treating the page as a quiz after results or review copy", () => {
    assert.equal(
      classifyAssessment({
        current: [
          "1.6.2 Module Quiz - Communications in a Connected World",
          "Your score: 80%",
        ],
      }),
      null,
    );
    assert.equal(classifyAssessment({ headings: ["Quiz results"] }), null);
    assert.equal(classifyAssessment({ headings: ["Review answers"] }), null);
  });
});

describe("resolveLiveAssessmentKind", () => {
  it("lets an explicit null beat a learned quiz row", () => {
    assert.equal(
      resolveLiveAssessmentKind({ sent: null, learned: "quiz" }),
      null,
    );
  });

  it("uses the learned row only when the client omitted the field", () => {
    assert.equal(
      resolveLiveAssessmentKind({ sent: undefined, learned: "exam" }),
      "exam",
    );
    assert.equal(
      resolveLiveAssessmentKind({ sent: "quiz", learned: "exam" }),
      "quiz",
    );
  });
});

describe("shouldDropStaleAssessment", () => {
  it("drops leftover quiz state on view= change and on page load", () => {
    assert.equal(
      shouldDropStaleAssessment({
        previousViewId: QUIZ_VIEW,
        nextViewId: "71ecf7cc-62d7-5425-9ee8-2b4b8e4a42ca",
        pageLoad: false,
      }),
      true,
    );
    assert.equal(
      shouldDropStaleAssessment({
        previousViewId: QUIZ_VIEW,
        nextViewId: QUIZ_VIEW,
        pageLoad: true,
      }),
      true,
    );
    assert.equal(
      shouldDropStaleAssessment({
        previousViewId: QUIZ_VIEW,
        nextViewId: QUIZ_VIEW,
        pageLoad: false,
      }),
      false,
    );
  });
});

describe("assessment leave overlay", () => {
  it("credits time and shows on_quiz while focused on a quiz", () => {
    const decision = evaluateHeartbeat({ url: QUIZ_URL, ...focused }, COURSE_ID);
    assert.equal(decision.credit, true);
    assert.equal(
      assessmentHeartbeatStatus(decision, { kind: "quiz", popupOpen: false }),
      "on_quiz",
    );
    assert.equal(
      shouldLogAssessmentLeave(decision, { kind: "quiz", popupOpen: false }),
      false,
    );
  });

  it("logs a leave when the quiz tab is hidden", () => {
    const decision = evaluateHeartbeat(
      { url: QUIZ_URL, tabVisible: false, windowFocused: true, idle: false },
      COURSE_ID,
    );
    assert.equal(decision.pauseReason, "tab_hidden");
    assert.equal(
      shouldLogAssessmentLeave(decision, { kind: "quiz", popupOpen: false }),
      true,
    );
    assert.equal(
      assessmentHeartbeatStatus(decision, { kind: "quiz", popupOpen: false }),
      "left_quiz",
    );
  });

  it("does not treat idle thinking time as a leave", () => {
    const decision = evaluateHeartbeat(
      { url: QUIZ_URL, tabVisible: true, windowFocused: true, idle: true },
      COURSE_ID,
    );
    assert.equal(decision.pauseReason, "idle");
    assert.equal(
      shouldLogAssessmentLeave(decision, { kind: "quiz", popupOpen: false }),
      false,
    );
    assert.equal(
      assessmentHeartbeatStatus(decision, { kind: "quiz", popupOpen: false }),
      "idle",
    );
  });

  it("does not treat the Monitor popup as a leave", () => {
    const decision = evaluateHeartbeat(
      { url: QUIZ_URL, tabVisible: true, windowFocused: false, idle: false },
      COURSE_ID,
    );
    assert.equal(decision.pauseReason, "window_blur");
    assert.equal(
      shouldLogAssessmentLeave(decision, { kind: "quiz", popupOpen: true }),
      false,
    );
    assert.equal(
      assessmentHeartbeatStatus(decision, { kind: "quiz", popupOpen: true }),
      "on_quiz",
    );
  });

  it("does not treat a focused walk to the next module as a leave", () => {
    const decision = evaluateHeartbeat({ url: NEXT_URL, ...focused }, COURSE_ID);
    assert.equal(decision.credit, true);
    assert.equal(
      shouldLogAssessmentLeave(decision, { kind: null, popupOpen: false }),
      false,
    );
    assert.equal(
      assessmentHeartbeatStatus(decision, { kind: null, popupOpen: false }),
      "tracking",
    );
  });

  it("logs a leave when they leave NetAcad during an exam", () => {
    const decision = evaluateHeartbeat(
      { url: "https://example.com/", ...focused },
      COURSE_ID,
    );
    assert.equal(decision.pauseReason, "off_site");
    assert.equal(
      shouldLogAssessmentLeave(decision, { kind: "exam", popupOpen: false }),
      true,
    );
    assert.equal(
      assessmentHeartbeatStatus(decision, { kind: "exam", popupOpen: false }),
      "left_exam",
    );
  });
});
