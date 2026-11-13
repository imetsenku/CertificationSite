import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { loadClassDashboard } from "@/lib/class-dashboard";
import type { RosterRow } from "@/lib/dashboard";
import { formatActive, formatLastSeen, formatRate } from "@/lib/presence";
import { requireProfessor } from "@/lib/professor";
import { EstimatedHoursForm } from "../estimated-hours-form";
import { IntegrityMeter } from "../integrity-meter";
import { LiveRefresh } from "../live-refresh";
import { ProfessorShell, StudentSiteBlock } from "../professor-shell";
import { StudentInstall } from "../student-install";

export default function RosterPage({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  return (
    <Suspense fallback={<p className="wrap app-pad muted">Loading roster…</p>}>
      <RosterContent params={params} />
    </Suspense>
  );
}

async function RosterContent({ params }: { params: Promise<{ classId: string }> }) {
  await connection();
  const professor = await requireProfessor();
  if (!professor) return <StudentSiteBlock />;

  const { classId } = await params;
  const now = new Date();
  const dashboard = await loadClassDashboard(professor.id, classId, now);
  if (!dashboard) notFound();

  return (
    <ProfessorShell name={professor.name} wide>
      <LiveRefresh />
      <p className="crumb">
        <Link href="/classes">Classes</Link>
        <span aria-hidden="true">/</span>
        <strong>{dashboard.name}</strong>
      </p>
      <div className="page-head">
        <div>
          <h1>{dashboard.name}</h1>
          <p>
            Join code <span className="mono">{dashboard.joinCode}</span>
            {" · "}
            course <span className="mono">{dashboard.netacadCourseId}</span>
            {dashboard.estimatedHours != null ? (
              <>
                {" · "}
                {dashboard.estimatedHours}h recommended
              </>
            ) : null}
          </p>
        </div>
        <EstimatedHoursForm classId={dashboard.classId} hours={dashboard.estimatedHours} />
      </div>
      <StudentInstall joinCode={dashboard.joinCode} />
      <div className="stats">
        <div className="stat">
          <span>Live now</span>
          <strong>{dashboard.liveNow}</strong>
        </div>
        <div className="stat">
          <span>Class integrity</span>
          <strong>{dashboard.averageIntegrity ?? "—"}</strong>
        </div>
        <div className="stat">
          <span>At risk</span>
          <strong>{dashboard.atRisk}</strong>
        </div>
        <div className="stat">
          <span>Skip flags today</span>
          <strong>{dashboard.skipsToday}</strong>
        </div>
        <div className="stat">
          <span>Quiz leaves today</span>
          <strong>{dashboard.assessmentLeavesToday}</strong>
        </div>
      </div>
      <p className="integrity-note roster-note">
        Integrity scores how a student used videos, then adds credited time toward the
        recommended hours. Quiz leaves are tab or window switches during a detected quiz or
        exam. Neither locks the NetAcad player. This page refreshes about every 15 seconds.
      </p>
      {dashboard.rows.length === 0 ? (
        <p className="muted empty-note">No students have joined this class yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Integrity</th>
                <th>Status</th>
                <th>Lesson</th>
                <th>Today</th>
                <th>Total</th>
                <th>Skips</th>
                <th>Speed</th>
                <th>Watch</th>
                <th>Quiz leaves</th>
                <th>Last seen</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.rows.map((row) => (
                <RosterLine classId={dashboard.classId} key={row.studentId} now={now} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ProfessorShell>
  );
}

function RosterLine({
  classId,
  row,
  now,
}: {
  classId: string;
  row: RosterRow;
  now: Date;
}) {
  const speedFlag = row.speedUpCount > 0 || (row.maxRate ?? 1) > 1.05;
  const watchFlag = row.lowestWatch != null && row.lowestWatch < 50;
  const statusClass =
    row.presence.kind === "offline" ? "status" : `status ${row.presence.kind}`;

  return (
    <tr>
      <td>
        <Link className="student-link" href={`/classes/${classId}/students/${row.studentId}`}>
          <span className="avatar" aria-hidden="true">
            {row.initials}
          </span>
          {row.name}
        </Link>
      </td>
      <td>
        <IntegrityMeter result={row.integrity} />
      </td>
      <td>
        <span className={statusClass}>{row.presence.label}</span>
      </td>
      <td
        className={row.lesson && !row.lesson.includes(" ") ? "mono" : undefined}
        title={row.lessonTitle ?? undefined}
      >
        {row.lesson ?? "—"}
      </td>
      <td>{formatActive(row.todaySeconds)}</td>
      <td>{formatActive(row.totalSeconds)}</td>
      <td className={row.skipCount > 0 ? "flag" : undefined}>{row.skipCount}</td>
      <td className={speedFlag ? "flag" : undefined}>
        {row.maxRate == null ? "—" : `${row.speedUpCount} · ${formatRate(row.maxRate)}`}
      </td>
      <td className={watchFlag ? "flag" : undefined}>
        {row.lowestWatch == null ? "—" : `${Math.round(row.lowestWatch)}%`}
      </td>
      <td className={row.assessmentLeaveCount > 0 ? "flag" : undefined}>
        {row.assessmentLeaveCount}
      </td>
      <td>{formatLastSeen(row.presence.seenAt, now)}</td>
    </tr>
  );
}
