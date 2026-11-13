import { Suspense } from "react";
import { Brand } from "@/app/components/brand";
import { SignUpWidget } from "./sign-up-widget";

export default function SignUpPage() {
  return (
    <div className="auth">
      <div className="auth-shell">
        <Brand />
        <h1>Create professor account</h1>
        <p className="lead">
          Website signup is for professors. Use your first and last name. Students download
          the Chrome extension from your class roster.
        </p>
        <Suspense fallback={<p className="muted">Loading sign up…</p>}>
          <SignUpWidget />
        </Suspense>
      </div>
    </div>
  );
}
