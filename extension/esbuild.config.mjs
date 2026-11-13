import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import { loadOrCreateCrxKey } from "./scripts/crx-key.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const watch = process.argv.includes("--watch");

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

function clerkFrontendHost(publishableKey) {
  const encoded = publishableKey.replace(/^pk_(?:test|live)_/, "");
  const decoded = Buffer.from(encoded, "base64").toString("utf8");
  const host = decoded.split("$")[0]?.trim();
  if (!host) {
    throw new Error("Could not read Clerk frontend API host from publishable key.");
  }
  return host.startsWith("http") ? new URL(host).host : host;
}

function loadPublishableKey() {
  /** @type {Record<string, string>} */
  let fromFile = {};
  try {
    fromFile = parseEnv(readFileSync(join(root, "..", "web", ".env.local"), "utf8"));
  } catch {
    // Vercel injects env; local builds still read web/.env.local
  }
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || fromFile.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!key) {
    throw new Error("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY missing (web/.env.local or env)");
  }
  return key;
}

function productionWebUrl() {
  const fromFile = readFileSync(join(root, "..", "web", "lib", "extension-install.ts"), "utf8").match(
    /PRODUCTION_WEB_URL = "([^"]+)"/,
  );
  return fromFile?.[1] ?? "https://certification-site-self.vercel.app";
}

function resolveApiBaseUrl() {
  if (process.env.API_BASE_URL) return process.env.API_BASE_URL.replace(/\/$/, "");
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) return `https://${prod.replace(/^https?:\/\//, "")}`;
  return productionWebUrl();
}

function websitePermissionPatterns(apiBaseUrl) {
  const patterns = new Set(["http://localhost:3000/*", "http://127.0.0.1:3000/*"]);
  try {
    patterns.add(`${new URL(apiBaseUrl).origin}/*`);
  } catch {
    // ignore invalid
  }
  try {
    patterns.add(`${new URL(productionWebUrl()).origin}/*`);
  } catch {
    // ignore invalid
  }
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) patterns.add(`https://${prod.replace(/^https?:\/\//, "")}/*`);
  return [...patterns];
}

const publishableKey = loadPublishableKey();
const apiBaseUrl = resolveApiBaseUrl();
const websitePatterns = websitePermissionPatterns(apiBaseUrl);
const clerkHost = clerkFrontendHost(publishableKey);
const crx = loadOrCreateCrxKey();
const productNameMatch = readFileSync(join(root, "..", "web", "lib", "brand.ts"), "utf8").match(
  /PRODUCT_NAME = "([^"]+)"/,
);
if (!productNameMatch) {
  throw new Error("PRODUCT_NAME missing from web/lib/brand.ts");
}
const productName = productNameMatch[1];

const define = {
  "process.env.CLERK_PUBLISHABLE_KEY": JSON.stringify(publishableKey),
  "process.env.CLERK_FRONTEND_HOST": JSON.stringify(clerkHost),
  "process.env.API_BASE_URL": JSON.stringify(apiBaseUrl),
};

/** @type {import('esbuild').BuildOptions[]} */
const builds = [
  {
    entryPoints: [join(root, "src/popup.ts")],
    outfile: join(root, "build/popup.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    sourcemap: true,
    define,
  },
  {
    entryPoints: [join(root, "src/background.ts")],
    outfile: join(root, "build/background.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    sourcemap: true,
    define,
  },
  {
    entryPoints: [join(root, "src/content.ts")],
    outfile: join(root, "build/content.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    sourcemap: true,
    define,
  },
  {
    entryPoints: [join(root, "src/player-main.ts")],
    outfile: join(root, "build/player-main.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: "es2022",
    sourcemap: true,
  },
];

function writeStatic() {
  mkdirSync(join(root, "build"), { recursive: true });
  cpSync(join(root, "popup.html"), join(root, "build/popup.html"));
  cpSync(join(root, "popup.css"), join(root, "build/popup.css"));
  mkdirSync(join(root, "build", "icons"), { recursive: true });
  for (const size of [16, 48, 128]) {
    cpSync(join(root, "icons", `icon${size}.png`), join(root, "build", "icons", `icon${size}.png`));
  }

  const iconPaths = {
    16: "icons/icon16.png",
    48: "icons/icon48.png",
    128: "icons/icon128.png",
  };

  const manifest = {
    manifest_version: 3,
    name: productName,
    description: "Tracks how you use Cisco NetAcad for your class. Time is credited only on the assigned course.",
    version: "0.7.21",
    key: crx.publicKey,
    icons: iconPaths,
    permissions: ["storage", "idle", "alarms", "cookies", "windows"],
    host_permissions: [
      "https://www.netacad.com/*",
      "https://players.brightcove.net/*",
      "https://*.brightcove.com/*",
      "https://*.brightcove.net/*",
      ...websitePatterns,
      `https://${clerkHost}/*`,
      `https://${clerkHost}/`,
      "https://*.clerk.accounts.dev/*",
      "https://*.clerk.accounts.dev/",
    ],
    action: {
      default_title: productName,
      default_popup: "popup.html",
      default_icon: iconPaths,
    },
    externally_connectable: {
      matches: websitePatterns,
    },
    background: {
      service_worker: "background.js",
      type: "module",
    },
    content_scripts: [
      {
        matches: [
          "https://www.netacad.com/*",
          "https://players.brightcove.net/*",
          "https://*.brightcove.com/*",
          "https://*.brightcove.net/*",
        ],
        js: ["content.js"],
        all_frames: true,
        run_at: "document_idle",
      },
      {
        matches: [
          "https://www.netacad.com/*",
          "https://players.brightcove.net/*",
          "https://*.brightcove.com/*",
          "https://*.brightcove.net/*",
        ],
        js: ["player-main.js"],
        all_frames: true,
        world: "MAIN",
        run_at: "document_start",
      },
    ],
  };

  writeFileSync(join(root, "build/manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(
    join(root, "..", "web", "lib", "extension-origin.ts"),
    `/** Stable unpacked Chrome ID from extension/crx-id.txt. */\nexport const EXTENSION_ORIGIN = ${JSON.stringify(`chrome-extension://${crx.id}`)};\n`,
  );
}

writeStatic();

if (watch) {
  const contexts = await Promise.all(builds.map((options) => esbuild.context(options)));
  await Promise.all(contexts.map((ctx) => ctx.watch()));
  console.log("Watching extension (load unpacked from extension/build)");
} else {
  await Promise.all(builds.map((options) => esbuild.build(options)));
  console.log("Built extension/build");
  await import("./scripts/pack.mjs");
}
