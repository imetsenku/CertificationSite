import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadOrCreateCrxKey } from "./crx-key.mjs";

function parseEnv(text) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const cut = line.replace(/^export\s+/, "");
    const eq = cut.indexOf("=");
    if (eq === -1) continue;
    const key = cut.slice(0, eq);
    let val = cut.slice(eq + 1);
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const here = dirname(fileURLToPath(import.meta.url));
const env = parseEnv(
  readFileSync(join(here, "..", "..", "web", ".env.local"), "utf8"),
);
const secret = env.CLERK_SECRET_KEY;
if (!secret) throw new Error("CLERK_SECRET_KEY missing");

const crx = loadOrCreateCrxKey();
const origin = `chrome-extension://${crx.id}`;
const redirectUrl = `${origin}/popup.html`;

async function clerkFetch(path, init = {}) {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

const instance = await clerkFetch("/instance");
if (!instance.ok) {
  throw new Error(`Could not read Clerk instance (${instance.status})`);
}

const currentOrigins = Array.isArray(instance.data.allowed_origins)
  ? instance.data.allowed_origins
  : [];
const origins = [...new Set([...currentOrigins, origin])];

const patched = await clerkFetch("/instance", {
  method: "PATCH",
  body: JSON.stringify({ allowed_origins: origins }),
});
if (!patched.ok) {
  throw new Error(`Could not set allowed_origins (${patched.status})`);
}

const redirect = await clerkFetch("/redirect_urls", {
  method: "POST",
  body: JSON.stringify({ url: redirectUrl }),
});
if (!redirect.ok && redirect.status !== 422) {
  throw new Error(`Could not add redirect URL (${redirect.status})`);
}

const native = await clerkFetch("/instance", {
  method: "PATCH",
  body: JSON.stringify({ native_api_enabled: true }),
});

// Chrome extension popups cannot run Clerk Device Intelligence (it loads
// remote JS from cdn.protect.clerk.com, which MV3 pages cannot execute).
// If that protection stays on, every student sign-up shows actionBlocked.
const protect = await clerkFetch("/instance/protect", {
  method: "PATCH",
  body: JSON.stringify({ specter_enabled: false, rules_enabled: false }),
});

console.log(`Clerk origin registered: ${origin}`);
console.log(`redirect=${redirect.ok || redirect.status === 422 ? "ok" : redirect.status}`);
console.log(`native_api_patch=${native.ok ? "ok" : native.status}`);
console.log(`protect_patch=${protect.ok ? "ok" : protect.status}`);
console.log(`instance_keys=${Object.keys(instance.data).sort().join(",")}`);
