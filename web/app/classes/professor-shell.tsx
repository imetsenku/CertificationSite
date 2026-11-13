import { Brand } from "@/app/components/brand";
import { PRODUCT_NAME } from "@/lib/brand";
import { ClassesSignOut } from "./sign-out-button";

export function ProfessorShell({
  name,
  wide = false,
  children,
}: {
  name: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell">
      <header className="top-nav is-solid">
        <Brand href="/classes" />
        <div className="nav-actions">
          <span className="muted">{name}</span>
          <ClassesSignOut />
        </div>
      </header>
      <main className={wide ? "wrap wrap-wide app-pad" : "wrap app-pad"}>{children}</main>
    </div>
  );
}

export function StudentSiteBlock() {
  return (
    <div className="app-shell">
      <header className="top-nav is-solid">
        <Brand href="/" />
      </header>
      <main className="wrap app-pad">
        <div className="page-head">
          <div>
            <h1>Professors use this site</h1>
            <p>
              Student accounts stay in the Chrome extension. Ask your professor for the{" "}
              {PRODUCT_NAME} zip and join code, or sign in here with a professor account.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
