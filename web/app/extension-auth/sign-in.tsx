"use client";

import { SignIn } from "@clerk/nextjs";
import { clerkAppearance } from "@/lib/clerk-appearance";

const done = "/extension-auth/done";

export function ExtensionGoogleSignIn() {
  return (
    <SignIn
      appearance={clerkAppearance}
      path="/extension-auth"
      routing="path"
      forceRedirectUrl={done}
      fallbackRedirectUrl={done}
      signUpForceRedirectUrl={done}
      signUpFallbackRedirectUrl={done}
      signUpUrl="/extension-auth"
    />
  );
}
