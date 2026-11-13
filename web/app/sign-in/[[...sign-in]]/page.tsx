import { Suspense } from "react";
import { Brand } from "@/app/components/brand";
import { SignInWidget } from "./sign-in-widget";

export default function SignInPage() {
  return (
    <div className="auth">
      <div className="auth-shell">
        <Brand />
        <h1>Sign in</h1>
        <p className="lead">
          Professor accounts only. Students sign in from the Chrome extension.
        </p>
        <Suspense fallback={<p className="muted">Loading sign in…</p>}>
          <SignInWidget />
        </Suspense>
      </div>
    </div>
  );
}
