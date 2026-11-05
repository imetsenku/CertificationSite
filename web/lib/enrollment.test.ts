import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pickActiveEnrollment, publicEnrollment } from "./enrollment";

describe("pickActiveEnrollment", () => {
  const itn = { classId: "a", className: "ITN 101" };
  const cyber = { classId: "b", className: "Cyber Ops" };

  it("returns null when the student has not joined a class", () => {
    assert.equal(pickActiveEnrollment([], "a"), null);
  });

  it("keeps the class the student last used", () => {
    assert.equal(pickActiveEnrollment([itn, cyber], "b")?.classId, "b");
  });

  it("falls back to the first class after sign-in", () => {
    assert.equal(pickActiveEnrollment([itn, cyber], null)?.classId, "a");
  });
});

describe("publicEnrollment", () => {
  it("maps a class row to the shape the extension stores", () => {
    assert.deepEqual(
      publicEnrollment({
        id: "class-1",
        name: "ITN 101",
        joinCode: "A4T-294G",
        netacadCourseId: "abb5810f",
      }),
      {
        classId: "class-1",
        className: "ITN 101",
        joinCode: "A4T-294G",
        netacadCourseId: "abb5810f",
      },
    );
  });
});
