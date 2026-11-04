import { NextResponse } from "next/server";
import { ingestHeartbeat, type IngestBody } from "@/lib/ingest";
import { ensureStudent } from "@/lib/student";

export async function POST(request: Request) {
  const student = await ensureStudent();
  if (!student.ok) {
    return NextResponse.json({ error: student.error }, { status: student.status });
  }

  let body: IngestBody;
  try {
    body = (await request.json()) as IngestBody;
  } catch {
    return NextResponse.json({ error: "Send a JSON heartbeat." }, { status: 400 });
  }

  try {
    const result = await ingestHeartbeat(student.profile, body);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not ingest.";
    const status = message.includes("Join a class") ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
