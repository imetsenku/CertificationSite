import { randomInt } from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomChunk(length: number) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[randomInt(ALPHABET.length)];
  }
  return out;
}

/** Short code students type into the extension, e.g. K7M-4QXP. */
export function generateJoinCode() {
  return `${randomChunk(3)}-${randomChunk(4)}`;
}
