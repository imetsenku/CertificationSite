import { Suspense } from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { classes } from "@/db/schema";
import { requireProfessor } from "@/lib/professor";
import { CreateClassForm } from "./create-class-form";
import { ProfessorShell, StudentSiteBlock } from "./professor-shell";

export default function ClassesPage() {
  return (
    <Suspense fallback={<p className="wrap app-pad muted">Loading classes…</p>}>
      <ClassesContent />
    </Suspense>
  );
}

async function ClassesContent() {
  const professor = await requireProfessor();
  if (!professor) return <StudentSiteBlock />;

  const rows = await getDb().query.classes.findMany({
    where: eq(classes.professorId, professor.id),
    orderBy: desc(classes.createdAt),
  });

  return (
    <ProfessorShell name={professor.name}>
      <div className="page-head">
        <div>
          <h1>Classes</h1>
          <p>Open a class for the roster, integrity bar, and timeline.</p>
        </div>
      </div>

      <CreateClassForm />

      {rows.length === 0 ? (
        <p className="muted empty-note">No classes yet. Create one above.</p>
      ) : (
        <div className="class-grid">
          {rows.map((row) => (
            <Link className="class-card" href={`/classes/${row.id}`} key={row.id}>
              <header>
                <h2 className="card-title">{row.name}</h2>
                <span className="linkish">Open roster</span>
              </header>
              <div className="meta-row">
                <span>
                  Join <span className="mono">{row.joinCode}</span>
                </span>
                <span>
                  Course id <span className="mono">{row.netacadCourseId}</span>
                </span>
                <span>
                  {row.estimatedHours != null
                    ? `${row.estimatedHours}h recommended`
                    : "Set recommended hours"}
                </span>
                <span>Student zip on the roster</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </ProfessorShell>
  );
}
