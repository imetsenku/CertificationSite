"use client";

import { SignOutButton } from "@clerk/nextjs";

export function ClassesSignOut() {
  return (
    <SignOutButton redirectUrl="/">
      <button className="btn btn-secondary" type="button">
        Sign out
      </button>
    </SignOutButton>
  );
}
