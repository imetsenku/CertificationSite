import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { loadClassDashboard } from "@/lib/class-dashboard";
import { formatActive, formatLastSeen, formatRate } from "@/lib/presence";
import { requireProfessor } from "@/lib/professor";
import { LiveRefresh } from "../../../live-refresh";
import { ProfessorShell, StudentSiteBlock } from "../../../professor-shell";

export default function StudentPage({
  params,
}: {
  params: Promise<{ classId: string; studentId: string }>;
}) {
  return (
    <Suspense fallback={<p className="wrap app-pad muted">Loading student…</p>}>
      <StudentContent params={params} />
    </Suspense>
  );
}

async function StudentContent({
  params,
}: {
  params: Promise<{ classId: string; studentId: string }>;
}) {
  await connection();
  const professor = await requireProfessor();
  if (!professor) return <StudentSiteBlock />;

  const { classId, studentId } = await params;
  const now = new Date();
  const dashboard = await loadClassDashboard(professor.id, classId, now);
  const student = dashboard?.students[studentId];
  if (!dashboard || !student) notFound();

  const { row } = student;
  const score = row.integrity.score;
  const band = row.integrity.band;
  const statusClass =
    row.presence.kind === "offline" ? "status" : `status ${row.presence.kind}`;

  return (
    <ProfessorShell name={professor.name} wide>
      <LiveRefresh />
      <p className="crumb">
        <Link href="/classes">Classes</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/classes/${dashboard.classId}`}>{dashboard.name}</Link>
        <span aria-hidden="true">/</span>
        <strong>{row.name}</strong>
      </p>
      <div className="page-head">
        <div>
          <h1>{row.name}</h1>
          <p>
            <span className={statusClass}>{row.presence.label}</span>
            {" · "}
            {row.lesson ? (
              <span className="mono" title={row.lessonTitle ?? undefined}>
                {row.lesson}
              </span>
            ) : (
              "No lesson yet"
            )}
            {" · Extension last seen "}
            {formatLastSeen(row.presence.seenAt, now)}
          </p>
        </div>
        <Link className="btn btn-secondary" href={`/classes/${dashboard.classId}`}>
          Back to roster
        </Link>
      </div>

      <section className={band ? `integrity-hero ${band}` : "integrity-hero"}>
        <header>
          <div>
            <span className="eyebrow-inline">Integrity</span>
            <strong>
              {score == null ? "—" : `${score} · ${row.integrity.bandLabel}`}
            </strong>
          </div>
          <span className="muted note-inline">The NetAcad player still works.</span>
        </header>
        <div
          className="integrity-bar"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={score ?? 0}
          aria-label={
            score == null
              ? "Integrity not scored yet"
              : `Integrity ${score}, ${row.integrity.bandLabel}`
          }
        >
          <span style={{ width: `${score ?? 0}%` }} />
        </div>
        {score == null ? (
          <p className="integrity-note">The score appears after the student starts a video.</p>
        ) : (
          <>
            <div className="integrity-parts">
              <div className="integrity-part">
                <span>Watch completeness · 50%</span>
                <strong>{Math.round(row.integrity.watchAverage ?? 0)}</strong>
              </div>
              <div className="integrity-part">
                <span>Skip cleanliness · 30%</span>
                <strong>
                  {row.integrity.skipCleanliness} · {row.skipCount} skips
                </strong>
              </div>
              <div className="integrity-part">
                <span>Speed honesty · 20%</span>
                <strong>
                  {row.integrity.speedHonesty} · {formatRate(row.integrity.maxRate)}
                </strong>
              </div>
              <div className="integrity-part">
                <span>Time toward estimate</span>
                <strong>
                  {row.integrity.estimatedHours == null
                    ? "Set hours on the class"
                    : `+${row.integrity.timeBonus} · ${formatActive(row.integrity.activeSeconds)} / ${row.integrity.estimatedHours}h`}
                </strong>
              </div>
            </div>
            <p className="integrity-note">
              {row.integrity.wrongCoursePenalty > 0
                ? `Then −${row.integrity.wrongCoursePenalty} for wrong-course events in the last 14 days. `
                : ""}
              Credited time (focused, not idle, on the assigned course) adds +10 per 20% of the
              recommended hours.
            </p>
          </>
        )}
      </section>

      <div className="stats">
        <div className="stat">
          <span>Today</span>
          <strong>{formatActive(row.todaySeconds)}</strong>
        </div>
        <div className="stat">
          <span>Total active</span>
          <strong>{formatActive(row.totalSeconds)}</strong>
        </div>
        <div className="stat">
          <span>Skips / speed</span>
          <strong>
            {row.skipCount} · {formatRate(row.maxRate)}
          </strong>
        </div>
        <div className="stat">
          <span>Lowest watch</span>
          <strong>{row.lowestWatch == null ? "—" : `${Math.round(row.lowestWatch)}%`}</strong>
        </div>
        <div className="stat">
          <span>Quiz leaves</span>
          <strong className={row.assessmentLeaveCount > 0 ? "flag" : undefined}>
            {row.assessmentLeaveCount}
          </strong>
        </div>
      </div>

      <div className="split">
        <div className="panel">
          <h2>Session timeline</h2>
          <p className="panel-lead">
            Events from the extension. Minutes are credited only on the assigned course.
          </p>
          {student.timeline.length === 0 ? (
            <p className="muted empty-note">No events yet.</p>
          ) : (
            <div className="timeline">
              {student.timeline.map((entry) => (
                <article className="event" key={entry.id}>
                  <time className="mono" dateTime={new Date(entry.at).toISOString()}>
                    {entry.timeLabel}
                  </time>
                  <div>
                    <h3>{entry.title}</h3>
                    <p>{entry.detail}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
        <div className="panel">
          <h2>Videos</h2>
          <p className="panel-lead">Played ranges while visible, not idle, at about 1×.</p>
          {student.videos.length === 0 ? (
            <p className="muted empty-note">No video started yet.</p>
          ) : (
            student.videos.map((video) => (
              <div className="video-row" key={video.videoId}>
                <div>
                  <div title={video.videoId}>{video.label}</div>
                  <div className="tertiary">{video.meta}</div>
                </div>
                <div className="video-meter">
                  <div className={video.flagged ? "bar warn" : "bar"}>
                    <span style={{ width: `${video.watchPercent}%` }} />
                  </div>
                  <span className={video.flagged ? "mono flag" : "mono"}>{video.watchPercent}%</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </ProfessorShell>
  );
}
