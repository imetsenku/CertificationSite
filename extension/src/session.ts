const MONITOR_BEARER_KEY = "monitorBearer";

const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
const clerkFrontendHost = process.env.CLERK_FRONTEND_HOST;

export const CLERK_JWT_STORAGE_KEY = `${clerkFrontendHost}|__clerk_client_jwt|v2`;

export async function rememberBearer(token?: string | null) {
  if (!token) return;
  await chrome.storage.local.set({ [MONITOR_BEARER_KEY]: token });
}

export async function readBearer() {
  const stored = await chrome.storage.local.get(MONITOR_BEARER_KEY);
  return typeof stored[MONITOR_BEARER_KEY] === "string"
    ? stored[MONITOR_BEARER_KEY]
    : null;
}

export async function clearBearer() {
  await chrome.storage.local.remove(MONITOR_BEARER_KEY);
}

export async function persistClerkClientJwt(value?: string | null) {
  if (!value) return;
  const jwt = value.startsWith("Bearer ") ? value.slice(7) : value;
  if (!jwt) return;
  await chrome.storage.local.set({ [CLERK_JWT_STORAGE_KEY]: jwt });
}

/** Copy FAPI cookies if Chrome can see them (may be empty in the popup). */
export async function persistClerkCookies() {
  if (!clerkFrontendHost) return;
  const url = `https://${clerkFrontendHost}/`;
  try {
    for (const name of ["__clerk_db_jwt", "__client"]) {
      const cookie = await chrome.cookies.get({ url, name });
      if (cookie?.value) {
        await persistClerkClientJwt(cookie.value);
        return;
      }
    }
  } catch {
    // Host permission or cookie access can fail; the stored session token is enough.
  }
}

/**
 * Popup Clerk is a normal ClerkJS instance (needed for SignIn/SignUp UI) and
 * does not write the chrome.storage JWT the background client reads. Capture
 * FAPI headers so the service worker can restore the session after the popup
 * closes.
 */
export function captureClerkClientJwtFromFetch() {
  if ((globalThis as { __monitorClerkFetchPatched?: boolean }).__monitorClerkFetchPatched) {
    return;
  }
  (globalThis as { __monitorClerkFetchPatched?: boolean }).__monitorClerkFetchPatched = true;
  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const response = await originalFetch(input, init);
    const header =
      response.headers.get("Clerk-Db-Jwt") ?? response.headers.get("Authorization");
    if (header) void persistClerkClientJwt(header);
    return response;
  };
}

export function clerkPublishableKey() {
  return publishableKey;
}
