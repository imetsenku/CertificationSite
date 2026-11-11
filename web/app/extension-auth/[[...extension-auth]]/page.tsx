import { Suspense } from "react";
import { Brand } from "@/app/components/brand";
import { PRODUCT_NAME } from "@/lib/brand";
import { ExtensionGoogleSignIn } from "../sign-in";

export default function ExtensionAuthPage() {
  return (
    <div className="auth">
      <div className="auth-shell">
        <Brand />
        <h1>Sign in with Google</h1>
        <p className="lead">
          This page is only for the {PRODUCT_NAME} extension. It does not open the
          professor dashboard.
        </p>
        <Suspense fallback={<p className="muted">Loading sign in…</p>}>
          <ExtensionGoogleSignIn />
        </Suspense>
      </div>
    </div>
  );
}
