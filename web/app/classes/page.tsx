import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { classes } from "@/db/schema";
import { ensureProfessor } from "@/lib/professor";
import { Brand } from "@/app/components/brand";
import { CreateClassForm } from "./create-class-form";
import { ClassesSignOut } from "./sign-out-button";

export default function ClassesPage() {
  return (
    <Suspense fallback={<p className="wrap app-pad muted">Loading classes…</p>}>
      <ClassesContent />
    </Suspense>
  );
}

async function ClassesContent() {
  const professor = await ensureProfessor();
  if (!professor) {
    redirect("/sign-in");
  }

  const rows = await getDb().query.classes.findMany({
    where: eq(classes.professorId, professor.id),
    orderBy: desc(classes.createdAt),
  });

  return (
    <div className="app-shell">
      <header className="top-nav is-solid">
        <Brand href="/classes" />
        <div className="nav-actions">
          <span className="muted">{professor.name}</span>
          <ClassesSignOut />
        </div>
      </header>

      <main className="wrap app-pad">
        <div className="page-head">
          <div>
            <h1>Classes</h1>
            <p>Paste any NetAcad launch URL. We store the course id, not the lesson view.</p>
          </div>
        </div>

        <CreateClassForm />

        {rows.length === 0 ? (
          <p className="muted empty-note">No classes yet. Create one above.</p>
        ) : (
          <div className="class-grid">
            {rows.map((row) => (
              <article className="class-card" key={row.id}>
                <header>
                  <h2 className="card-title">{row.name}</h2>
                </header>
                <div className="meta-row">
                  <span>
                    Join <span className="mono">{row.joinCode}</span>
                  </span>
                  <span>
                    Course id <span className="mono">{row.netacadCourseId}</span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
