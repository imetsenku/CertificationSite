/**
 * Zip extension/build as certisafe/… for Chrome Load unpacked.
 * Writes web/public/extension/certisafe.zip. Does not change the pinned unpacked ID.
 */
import { createWriteStream, readdirSync, readFileSync, statSync, mkdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { finished } from "node:stream/promises";

const extensionRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const buildDir = join(extensionRoot, "build");
const outDir = join(extensionRoot, "..", "web", "public", "extension");
const outFile = join(outDir, "certisafe.zip");
const FOLDER = "certisafe";

function crc32(buf) {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(date.getFullYear() - 1980, 0);
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = (year << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function* walk(dir, rel = "") {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const nextRel = rel ? posix.join(rel, name) : name;
    if (statSync(abs).isDirectory()) {
      yield* walk(abs, nextRel);
      continue;
    }
    if (name.endsWith(".map")) continue;
    yield { abs, rel: nextRel };
  }
}

function u16(n) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
}

function localHeader(name, { crc, compressed, uncompressed, time, day }) {
  const nameBuf = Buffer.from(name, "utf8");
  return Buffer.concat([
    u32(0x04034b50),
    u16(20),
    u16(0x0800),
    u16(8),
    u16(time),
    u16(day),
    u32(crc),
    u32(compressed),
    u32(uncompressed),
    u16(nameBuf.length),
    u16(0),
    nameBuf,
  ]);
}

function centralHeader(name, { crc, compressed, uncompressed, time, day, offset }) {
  const nameBuf = Buffer.from(name, "utf8");
  return Buffer.concat([
    u32(0x02014b50),
    u16(20),
    u16(20),
    u16(0x0800),
    u16(8),
    u16(time),
    u16(day),
    u32(crc),
    u32(compressed),
    u32(uncompressed),
    u16(nameBuf.length),
    u16(0),
    u16(0),
    u16(0),
    u16(0),
    u32(0),
    u32(offset),
    nameBuf,
  ]);
}

function endOfCentral(count, size, offset) {
  return Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(count),
    u16(count),
    u32(size),
    u32(offset),
    u16(0),
  ]);
}

const files = [...walk(buildDir)];
if (files.length === 0) {
  throw new Error("extension/build is empty. Run npm run build in extension/ first.");
}

mkdirSync(outDir, { recursive: true });
const stamp = dosDateTime(new Date());
const output = createWriteStream(outFile);
const centrals = [];
let offset = 0;
let count = 0;

for (const file of files) {
  const uncompressedBuf = readFileSync(file.abs);
  const compressedBuf = deflateRawSync(uncompressedBuf, { level: 9 });
  const name = `${FOLDER}/${file.rel.replaceAll("\\", "/")}`;
  const record = {
    crc: crc32(uncompressedBuf),
    compressed: compressedBuf.length,
    uncompressed: uncompressedBuf.length,
    time: stamp.time,
    day: stamp.day,
    offset,
  };
  const local = localHeader(name, record);
  output.write(local);
  output.write(compressedBuf);
  centrals.push(centralHeader(name, record));
  offset += local.length + compressedBuf.length;
  count += 1;
}

const centralStart = offset;
let centralSize = 0;
for (const block of centrals) {
  output.write(block);
  centralSize += block.length;
}
output.write(endOfCentral(count, centralSize, centralStart));
output.end();
await finished(output);
console.log(`Wrote ${outFile} (${count} files)`);
