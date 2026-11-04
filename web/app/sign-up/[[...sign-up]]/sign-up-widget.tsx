"use client";

import { SignUp } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerk-appearance";

export function SignUpWidget() {
  return (
    <SignUp
      appearance={clerkAppearance}
      fallbackRedirectUrl="/classes"
      signInUrl="/sign-in"
    />
  );
}
