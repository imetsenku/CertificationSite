import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clerkPersonName, displayName, hasPersonName } from "./clerk-name";

describe("clerkPersonName", () => {
  it("prefers fullName", () => {
    assert.equal(
      clerkPersonName({
        fullName: "Gerard Armani",
        firstName: "Gerard",
        lastName: "Armani",
        primaryEmailAddress: { emailAddress: "gerard@example.com" },
      }),
      "Gerard Armani",
    );
  });

  it("joins first and last when fullName is empty", () => {
    assert.equal(
      clerkPersonName({
        fullName: "  ",
        firstName: "Iron",
        lastName: "Fist",
      }),
      "Iron Fist",
    );
  });

  it("is null when Clerk only has an email", () => {
    assert.equal(
      clerkPersonName({
        primaryEmailAddress: { emailAddress: "ironfist1224@gmail.com" },
      }),
      null,
    );
    assert.equal(hasPersonName({ firstName: "", lastName: null }), false);
  });
});

describe("displayName", () => {
  it("falls back to email then the role label", () => {
    assert.equal(
      displayName({ primaryEmailAddress: { emailAddress: "a@b.com" } }, "Student"),
      "a@b.com",
    );
    assert.equal(displayName(null, "Student"), "Student");
  });
});
