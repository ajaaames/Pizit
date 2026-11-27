// Renders the app icon (same design as public/favicon.svg) to PNG files for the PWA manifest.
// No dependencies: a tiny supersampled rasterizer plus a PNG encoder on node:zlib.
// Run: node scripts/gen-icons.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const pub = join(dirname(fileURLToPath(import.meta.url)), "..", "public");

const BLUE = [0x28, 0x48, 0xd8];
const CREAM = [0xff, 0xf8, 0xe7];
const MUSTARD = [0xf6, 0xc4, 0x45];

// Signed distance to the puzzle piece in its own 24-unit box (negative = inside).
const box = (x, y, x0, y0, x1, y1) => {
  const dx = Math.max(x0 - x, 0, x - x1);
  const dy = Math.max(y0 - y, 0, y - y1);
  const out = Math.hypot(dx, dy);
  if (out > 0) return out;
  return -Math.min(x - x0, x1 - x, y - y0, y1 - y);
};
const circle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
function pieceDist(x, y) {
  let d = box(x, y, 5, 5, 18, 19);
  d = Math.min(d, circle(x, y, 11.5, 5, 2.3), circle(x, y, 18, 11.5, 2.3)); // tabs
  d = Math.max(d, -circle(x, y, 11.5, 19, 2.3), -circle(x, y, 5, 11.5, 2.3)); // blanks
  return d;
}

/** Color of one sample point in a 64-unit icon. full = paint the background edge to edge (maskable). */
function sample(u, v, full) {
  // Background: rounded square r=14 (or full bleed).
  const inBg = full || box(u, v, 14, 14, 50, 50) <= 14;
  if (!inBg) return null;
  // Piece: translate(9.5 9.5) scale(1.875), rotated -6deg around (12, 12).
  let x = (u - 9.5) / 1.875;
  let y = (v - 9.5) / 1.875;
  const a = (6 * Math.PI) / 180;
  const dx = x - 12;
  const dy = y - 12;
  x = 12 + dx * Math.cos(a) - dy * Math.sin(a);
  y = 12 + dx * Math.sin(a) + dy * Math.cos(a);
  const d = pieceDist(x, y);
  if (d < -0.55) return CREAM;
  if (d < 0.55) return MUSTARD;
  return BLUE;
}

function render(size, { padFrac = 0, full = false } = {}) {
  const SS = 4;
  const px = Buffer.alloc(size * size * 4);
  const inner = size * (1 - 2 * padFrac);
  const off = size * padFrac;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sj = 0; sj < SS; sj++) {
        for (let si = 0; si < SS; si++) {
          const X = i + (si + 0.5) / SS;
          const Y = j + (sj + 0.5) / SS;
          const u = ((X - off) / inner) * 64;
          const v = ((Y - off) / inner) * 64;
          const inside = u >= 0 && u <= 64 && v >= 0 && v <= 64;
          const c = inside ? sample(u, v, full) : full ? BLUE : null;
          if (c) {
            r += c[0];
            g += c[1];
            b += c[2];
            a += 1;
          }
        }
      }
      const k = (j * size + i) * 4;
      if (a) {
        px[k] = Math.round(r / a);
        px[k + 1] = Math.round(g / a);
        px[k + 2] = Math.round(b / a);
      }
      px[k + 3] = Math.round((a / (SS * SS)) * 255);
    }
  }
  return encodePng(size, size, px);
}

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const icons = {
  "pwa-192.png": render(192),
  "pwa-512.png": render(512),
  "maskable-512.png": render(512, { padFrac: 0.1, full: true }),
  "apple-touch-icon.png": render(180, { full: true }),
};
for (const [name, buf] of Object.entries(icons)) {
  writeFileSync(join(pub, name), buf);
  console.log(`wrote ${name} (${Math.round(buf.length / 1024)} KB)`);
}
