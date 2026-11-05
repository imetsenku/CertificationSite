import { ingestHeartbeat, type IngestBody } from "@/lib/ingest";
import { apiCorsJson, apiCorsOptions } from "@/lib/cors";
import { ensureStudent } from "@/lib/student";

export function OPTIONS(request: Request) {
  return apiCorsOptions(request);
}

export async function POST(request: Request) {
  const student = await ensureStudent();
  if (!student.ok) {
    return apiCorsJson(request, { error: student.error }, { status: student.status });
  }

  let body: IngestBody;
  try {
    body = (await request.json()) as IngestBody;
  } catch {
    return apiCorsJson(request, { error: "Send a JSON heartbeat." }, { status: 400 });
  }

  try {
    const result = await ingestHeartbeat(student.profile, body);
    return apiCorsJson(request, result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not ingest.";
    const status = message.includes("Join a class") ? 409 : 400;
    return apiCorsJson(request, { error: message }, { status });
  }
}
