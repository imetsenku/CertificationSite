import { createHash, generateKeyPairSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const extensionRoot = join(here, "..");
const publicKeyPath = join(extensionRoot, "crx-public-key.txt");
const idPath = join(extensionRoot, "crx-id.txt");
const keysDir = join(extensionRoot, ".keys");
const privateKeyPath = join(keysDir, "private.pem");

function idFromDer(der) {
  const hash = createHash("sha256").update(der).digest().subarray(0, 16);
  let id = "";
  for (const byte of hash) {
    id += String.fromCharCode(97 + (byte >> 4));
    id += String.fromCharCode(97 + (byte & 15));
  }
  return id;
}

export function loadOrCreateCrxKey() {
  if (existsSync(publicKeyPath) && existsSync(idPath)) {
    return {
      publicKey: readFileSync(publicKeyPath, "utf8").trim(),
      id: readFileSync(idPath, "utf8").trim(),
    };
  }

  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "der" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const publicB64 = Buffer.from(publicKey).toString("base64");
  const id = idFromDer(publicKey);

  mkdirSync(keysDir, { recursive: true });
  writeFileSync(privateKeyPath, privateKey);
  writeFileSync(publicKeyPath, `${publicB64}\n`);
  writeFileSync(idPath, `${id}\n`);

  return { publicKey: publicB64, id };
}
