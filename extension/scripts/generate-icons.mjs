/**
 * Rasterize the website brand mark (white chevron on #5e6ad2 rounded square)
 * into Chrome toolbar PNGs. No extra packages — Node zlib only.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "icons");
const PRIMARY = [0x5e, 0x6a, 0xd2];
const SIZES = [16, 48, 128];

const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 22 22" fill="none">
  <rect width="22" height="22" rx="6" fill="#5e6ad2"/>
  <path d="M7 14.5L11 7.5L15 14.5" stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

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

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, rgba) {
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    rgba.copy(row, 1, y * size * 4, (y + 1) * size * 4);
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function roundedRectSdf(px, py, size, radius) {
  const half = size / 2;
  const dx = Math.abs(px - half) - (half - radius);
  const dy = Math.abs(py - half) - (half - radius);
  const ax = Math.max(dx, 0);
  const ay = Math.max(dy, 0);
  return Math.min(Math.max(dx, dy), 0) + Math.hypot(ax, ay) - radius;
}

function render(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = (6 / 22) * size;
  const pad = (5 / 22) * size;
  const scale = (size - 2 * pad) / 12;
  const map = (n) => pad + n * scale;
  const p1 = { x: map(2), y: map(9.5) };
  const p2 = { x: map(6), y: map(2.5) };
  const p3 = { x: map(10), y: map(9.5) };
  const stroke = 1.6 * scale * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const box = roundedRectSdf(px, py, size, radius);
      const aa = Math.max(0, Math.min(1, 0.5 - box));
      if (aa <= 0) continue;
      const d = Math.min(
        distToSegment(px, py, p1.x, p1.y, p2.x, p2.y),
        distToSegment(px, py, p2.x, p2.y, p3.x, p3.y),
      );
      const strokeCover = Math.max(0, Math.min(1, stroke + 0.5 - d));
      const i = (y * size + x) * 4;
      const r = PRIMARY[0] * (1 - strokeCover) + 255 * strokeCover;
      const g = PRIMARY[1] * (1 - strokeCover) + 255 * strokeCover;
      const b = PRIMARY[2] * (1 - strokeCover) + 255 * strokeCover;
      rgba[i] = Math.round(r);
      rgba[i + 1] = Math.round(g);
      rgba[i + 2] = Math.round(b);
      rgba[i + 3] = Math.round(255 * aa);
    }
  }
  return rgba;
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "mark.svg"), MARK_SVG);
for (const size of SIZES) {
  writeFileSync(join(outDir, `icon${size}.png`), encodePng(size, render(size)));
}
console.log("Wrote extension/icons mark.svg and icon16/48/128.png");
