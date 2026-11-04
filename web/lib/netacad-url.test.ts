import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseNetacadCourseId } from "./netacad-url";

const COURSE_ID = "abb5810f-a745-4fbd-a1c1-414f3335cadd";
const VIEW_1_1 = "81e23b77-ff5a-574a-891e-56bcfdfc1498";
const VIEW_1_2 = "71ecf7cc-62d7-5425-9ee8-2b4b8e4a42ca";

describe("parseNetacadCourseId", () => {
  it("extracts id= from a valid launch URL and ignores view= / tab=", () => {
    const result = parseNetacadCourseId(
      `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=${VIEW_1_1}`,
    );

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.courseId, COURSE_ID);
      assert.equal(result.viewId, VIEW_1_1);
    }
  });

  it("keeps the same course id when the lesson view changes", () => {
    const first = parseNetacadCourseId(
      `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=${VIEW_1_1}`,
    );
    const second = parseNetacadCourseId(
      `https://www.netacad.com/launch?id=${COURSE_ID}&tab=curriculum&view=${VIEW_1_2}`,
    );

    assert.equal(first.ok && second.ok, true);
    if (first.ok && second.ok) {
      assert.equal(first.courseId, second.courseId);
      assert.notEqual(first.viewId, second.viewId);
    }
  });

  it("fails when id= is missing", () => {
    const result = parseNetacadCourseId(
      "https://www.netacad.com/launch?tab=curriculum",
    );
    assert.deepEqual(result, { ok: false, reason: "missing_id" });
  });

  it("fails on a wrong host even if id= is present", () => {
    const result = parseNetacadCourseId(
      `https://example.com/launch?id=${COURSE_ID}`,
    );
    assert.deepEqual(result, { ok: false, reason: "wrong_host" });
  });

  it("fails on an invalid URL string", () => {
    const result = parseNetacadCourseId("not a url");
    assert.deepEqual(result, { ok: false, reason: "invalid_url" });
  });
});
