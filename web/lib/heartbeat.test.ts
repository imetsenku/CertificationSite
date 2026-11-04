import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampHeartbeatSeconds, evaluateHeartbeat } from "./heartbeat";

const COURSE_ID = "abb5810f-a745-4fbd-a1c1-414f3335cadd";
const OTHER_COURSE = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const VIEW_ID = "81e23b77-ff5a-574a-891e-56bcfdfc1498";
const MATCHING_URL = `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=${VIEW_ID}`;

const focused = {
  tabVisible: true,
  windowFocused: true,
  idle: false,
};

describe("evaluateHeartbeat", () => {
  it("credits matching course id when focused, visible, and not idle", () => {
    const result = evaluateHeartbeat({ url: MATCHING_URL, ...focused }, COURSE_ID);
    assert.equal(result.credit, true);
    assert.equal(result.status, "tracking");
    assert.equal(result.pauseReason, null);
    assert.equal(result.courseId, COURSE_ID);
    assert.equal(result.viewId, VIEW_ID);
  });

  it("still credits when the lesson view= changes", () => {
    const url = `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=71ecf7cc-62d7-5425-9ee8-2b4b8e4a42ca`;
    const result = evaluateHeartbeat({ url, ...focused }, COURSE_ID);
    assert.equal(result.credit, true);
    assert.equal(result.courseId, COURSE_ID);
    assert.notEqual(result.viewId, VIEW_ID);
  });

  it("does not credit when the window is unfocused", () => {
    const result = evaluateHeartbeat(
      { url: MATCHING_URL, tabVisible: true, windowFocused: false, idle: false },
      COURSE_ID,
    );
    assert.equal(result.credit, false);
    assert.equal(result.pauseReason, "window_blur");
    assert.equal(result.status, "paused");
  });

  it("does not credit when the tab is hidden", () => {
    const result = evaluateHeartbeat(
      { url: MATCHING_URL, tabVisible: false, windowFocused: true, idle: false },
      COURSE_ID,
    );
    assert.equal(result.credit, false);
    assert.equal(result.pauseReason, "tab_hidden");
    assert.equal(result.status, "paused");
  });

  it("does not credit when idle", () => {
    const result = evaluateHeartbeat(
      { url: MATCHING_URL, tabVisible: true, windowFocused: true, idle: true },
      COURSE_ID,
    );
    assert.equal(result.credit, false);
    assert.equal(result.pauseReason, "idle");
    assert.equal(result.status, "idle");
  });

  it("logs wrong_course for a different NetAcad id=", () => {
    const url = `https://www.netacad.com/launch?id=${OTHER_COURSE}&tab=curriculum`;
    const result = evaluateHeartbeat({ url, ...focused }, COURSE_ID);
    assert.equal(result.credit, false);
    assert.equal(result.pauseReason, "wrong_course");
    assert.equal(result.status, "warning");
  });

  it("logs wrong_course on NetAcad with no id= (home/catalog)", () => {
    const result = evaluateHeartbeat(
      { url: "https://www.netacad.com/launch?tab=curriculum", ...focused },
      COURSE_ID,
    );
    assert.equal(result.credit, false);
    assert.equal(result.pauseReason, "wrong_course");
  });

  it("logs off_site when the host is not NetAcad", () => {
    const result = evaluateHeartbeat(
      { url: "https://example.com/", ...focused },
      COURSE_ID,
    );
    assert.equal(result.credit, false);
    assert.equal(result.pauseReason, "off_site");
    assert.equal(result.status, "warning");
  });
});

describe("clampHeartbeatSeconds", () => {
  it("defaults to 10 and caps at 15", () => {
    assert.equal(clampHeartbeatSeconds(undefined), 10);
    assert.equal(clampHeartbeatSeconds(10), 10);
    assert.equal(clampHeartbeatSeconds(60), 15);
    assert.equal(clampHeartbeatSeconds(0), 1);
  });
});
