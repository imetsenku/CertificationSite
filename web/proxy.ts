import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { apiCorsHeaders, apiCorsOptions } from "@/lib/cors";

const isProtectedRoute = createRouteMatcher(["/classes(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (req.nextUrl.pathname.startsWith("/api/") && req.method === "OPTIONS") {
    return apiCorsOptions(req);
  }

  if (isProtectedRoute(req)) {
    await auth.protect();
  }

  if (req.nextUrl.pathname.startsWith("/api/")) {
    const response = NextResponse.next();
    for (const [key, value] of Object.entries(apiCorsHeaders(req))) {
      response.headers.set(key, value);
    }
    return response;
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
