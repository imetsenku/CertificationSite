"use client";

import { SignIn } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerk-appearance";

export function SignInWidget() {
  return (
    <SignIn
      appearance={clerkAppearance}
      fallbackRedirectUrl="/classes"
      signUpUrl="/sign-up"
    />
  );
}
