import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/** One-time ticket so the extension popup can finish a Google sign-in. */
export async function POST() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Sign in on this page first." }, { status: 401 });
  }

  const client = await clerkClient();
  const created = await client.signInTokens.createSignInToken({
    userId,
    expiresInSeconds: 120,
  });

  return NextResponse.json({ ticket: created.token });
}
