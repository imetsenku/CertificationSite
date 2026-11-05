import { NextResponse } from "next/server";
import { EXTENSION_ORIGIN } from "./extension-origin";

export function apiCorsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  const allow =
    origin &&
    (origin === EXTENSION_ORIGIN || origin.startsWith("chrome-extension://"))
      ? origin
      : EXTENSION_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Clerk-Db-Jwt",
    "Access-Control-Expose-Headers": "Clerk-Db-Jwt",
    "Access-Control-Allow-Private-Network": "true",
    Vary: "Origin",
  };
}

export function withApiCors(request: Request, response: NextResponse) {
  for (const [key, value] of Object.entries(apiCorsHeaders(request))) {
    response.headers.set(key, value);
  }
  return response;
}

export function apiCorsJson(request: Request, data: unknown, init?: ResponseInit) {
  return withApiCors(request, NextResponse.json(data, init));
}

export function apiCorsOptions(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: apiCorsHeaders(request),
  });
}
