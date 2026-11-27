// Generates the built-in illustrated preset puzzles as SVG files in public/presets.
// Original artwork made from code, so there are no license questions.
// Run: node scripts/gen-presets.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "presets");
mkdirSync(out, { recursive: true });

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => Math.round(n * 10) / 10;
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

function svg(w, h, defs, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>\n`;
}

/** Wavy ridge filled down to the bottom. */
function ridge(r, w, h, baseY, amp, color, freq = 1) {
  const p1 = r() * 6;
  const p2 = r() * 6;
  let d = `M0 ${h} L0 ${f(baseY)}`;
  for (let x = 0; x <= w; x += 20) {
    const y = baseY + Math.sin(x / (260 / freq) + p1) * amp + Math.sin(x / (110 / freq) + p2) * amp * 0.35;
    d += ` L${x} ${f(y)}`;
  }
  d += ` L${w} ${h} Z`;
  return `<path d="${d}" fill="${color}"/>`;
}


function cloud(x, y, s, color, opacity = 0.9) {
  return `<g fill="${color}" opacity="${opacity}"><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(70 * s)}" ry="${f(28 * s)}"/><ellipse cx="${f(x - 40 * s)}" cy="${f(y + 6 * s)}" rx="${f(42 * s)}" ry="${f(22 * s)}"/><ellipse cx="${f(x + 30 * s)}" cy="${f(y - 18 * s)}" rx="${f(44 * s)}" ry="${f(30 * s)}"/></g>`;
}

function tree(r, x, y, s, dark) {
  const trunk = `<rect x="${f(x - 5 * s)}" y="${f(y - 20 * s)}" width="${f(10 * s)}" height="${f(24 * s)}" fill="#5a3b2a"/>`;
  if (r() < 0.5) {
    return `${trunk}<path d="M${f(x)} ${f(y - 110 * s)} L${f(x + 36 * s)} ${f(y - 14 * s)} L${f(x - 36 * s)} ${f(y - 14 * s)} Z" fill="${dark}"/>`;
  }
  return `${trunk}<circle cx="${f(x)}" cy="${f(y - 52 * s)}" r="${f(38 * s)}" fill="${dark}"/><circle cx="${f(x - 14 * s)}" cy="${f(y - 62 * s)}" r="${f(14 * s)}" fill="#ffffff" opacity="0.12"/>`;
}

// ---------- 1. Sunset hills ----------
function sunsetHills() {
  const r = rng(11);
  const W = 1600;
  const H = 1200;
  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a8f"/><stop offset="0.45" stop-color="#c76b9a"/><stop offset="0.75" stop-color="#f6a06b"/><stop offset="1" stop-color="#ffd98a"/></linearGradient><radialGradient id="sun"><stop offset="0" stop-color="#fff6cf"/><stop offset="0.5" stop-color="#ffe08a"/><stop offset="1" stop-color="#ffb36b" stop-opacity="0"/></radialGradient>`;
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  b += `<circle cx="1120" cy="640" r="320" fill="url(#sun)"/><circle cx="1120" cy="640" r="130" fill="#fff3c4"/>`;
  for (let i = 0; i < 9; i++) b += cloud(r() * W, 120 + r() * 380, 0.7 + r() * 1.1, pick(r, ["#ffd6e0", "#ffe3c2", "#f7b8c8", "#e8a7d0"]), 0.75);
  for (let i = 0; i < 14; i++) {
    const x = 300 + r() * 900;
    const y = 200 + r() * 300;
    const s = 8 + r() * 10;
    b += `<path d="M${f(x - s)} ${f(y)} Q${f(x - s / 2)} ${f(y - s / 2)} ${f(x)} ${f(y)} Q${f(x + s / 2)} ${f(y - s / 2)} ${f(x + s)} ${f(y)}" stroke="#3a2a5a" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
  const layers = [
    [640, 60, "#9a6fb0"],
    [720, 55, "#7b6bb0"],
    [800, 50, "#5a7fa8"],
    [890, 45, "#3f8a7a"],
    [990, 40, "#2f7552"],
    [1090, 30, "#25593f"],
  ];
  layers.forEach(([y, a, c], i) => {
    b += ridge(r, W, H, y, a, c, 1 + i * 0.2);
    if (i >= 3) {
      const dark = ["#1f5a46", "#1b4a35", "#163d2c"][i - 3];
      for (let t = 0; t < 10 + i * 3; t++) b += tree(r, r() * W, (y + a) + 10 + r() * 40, 0.5 + i * 0.18 + r() * 0.3, dark);
    }
  });
  for (let i = 0; i < 260; i++) {
    const x = r() * W;
    const y = 1110 + r() * 90;
    b += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(4 + r() * 6)}" fill="${pick(r, ["#ffd1dc", "#fff2a8", "#ffffff", "#ffb07a", "#c9a7ff"])}"/>`;
  }
  return svg(W, H, defs, b);
}

// ---------- 2. Night village ----------
function nightVillage() {
  const r = rng(22);
  const W = 1600;
  const H = 1200;
  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1236"/><stop offset="0.6" stop-color="#26357a"/><stop offset="1" stop-color="#5a4f9a"/></linearGradient><radialGradient id="moon"><stop offset="0.55" stop-color="#fff8dc"/><stop offset="1" stop-color="#fff8dc" stop-opacity="0"/></radialGradient>`;
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  for (let i = 0; i < 260; i++) b += `<circle cx="${f(r() * W)}" cy="${f(r() * 700)}" r="${f(0.8 + r() * 2.6)}" fill="${pick(r, ["#ffffff", "#fff3b0", "#cfe0ff"])}" opacity="${f(0.5 + r() * 0.5)}"/>`;
  b += `<circle cx="300" cy="230" r="190" fill="url(#moon)"/><circle cx="300" cy="230" r="95" fill="#fff6d6"/><circle cx="270" cy="210" r="16" fill="#efe2b8"/><circle cx="330" cy="260" r="11" fill="#efe2b8"/>`;
  b += ridge(r, W, H, 760, 50, "#2a2f6a", 0.8);
  b += ridge(r, W, H, 860, 40, "#232a5a", 1.1);
  const walls = ["#e8a87c", "#d9737a", "#8fb8de", "#f2d18b", "#b59fd8", "#9fd8b8", "#f6a9b8"];
  const roofs = ["#7a2f3b", "#3b3f8f", "#6b3b7a", "#2f5a4f", "#8a4a2a"];
  const rows = [
    [840, 0.7],
    [950, 0.9],
    [1080, 1.15],
  ];
  for (const [y, s] of rows) {
    let x = -40 + r() * 60;
    while (x < W) {
      const w = (120 + r() * 80) * s;
      const h = (110 + r() * 90) * s;
      const wall = pick(r, walls);
      const roof = pick(r, roofs);
      b += `<rect x="${f(x)}" y="${f(y - h)}" width="${f(w)}" height="${f(h + 200)}" fill="${wall}"/>`;
      b += `<path d="M${f(x - 12 * s)} ${f(y - h)} L${f(x + w / 2)} ${f(y - h - 70 * s)} L${f(x + w + 12 * s)} ${f(y - h)} Z" fill="${roof}"/>`;
      if (r() < 0.5) b += `<rect x="${f(x + w * 0.7)}" y="${f(y - h - 60 * s)}" width="${f(16 * s)}" height="${f(40 * s)}" fill="${roof}"/>`;
      const cols = Math.max(1, Math.floor(w / (46 * s)));
      for (let c = 0; c < cols; c++) {
        for (let k = 0; k < 2; k++) {
          const wx = x + 14 * s + c * ((w - 28 * s) / cols);
          const wy = y - h + 22 * s + k * 52 * s;
          const lit = r() < 0.7;
          b += `<rect x="${f(wx)}" y="${f(wy)}" width="${f(24 * s)}" height="${f(30 * s)}" rx="${f(4 * s)}" fill="${lit ? "#ffe27a" : "#3a3f6a"}" stroke="#2a2340" stroke-width="${f(3 * s)}"/>`;
        }
      }
      x += w + (10 + r() * 30) * s;
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = 60 + i * 135 + r() * 30;
    b += `<path d="M${f(x)} 1200 L${f(x)} 1120" stroke="#2a2340" stroke-width="6"/><circle cx="${f(x)}" cy="1112" r="14" fill="#ffd36b"/><circle cx="${f(x)}" cy="1112" r="34" fill="#ffd36b" opacity="0.25"/>`;
  }
  return svg(W, H, defs, b);
}

// ---------- 3. Patchwork quilt ----------
function patchwork() {
  const r = rng(33);
  const N = 6;
  const S = 1200 / N;
  const palette = ["#d2381e", "#f6c445", "#2848d8", "#9fd8b8", "#f6a9b8", "#a9b6ee", "#e8a87c", "#6b3b7a", "#2f7552", "#ffffff"];
  let defs = "";
  let b = `<rect width="1200" height="1200" fill="#fbf8f0"/>`;
  let id = 0;
  for (let gy = 0; gy < N; gy++) {
    for (let gx = 0; gx < N; gx++) {
      const x = gx * S;
      const y = gy * S;
      const bg = pick(r, palette);
      let fg = pick(r, palette);
      while (fg === bg) fg = pick(r, palette);
      const kind = Math.floor(r() * 6);
      const pid = `p${id++}`;
      let pat = "";
      const u = 20 + Math.floor(r() * 3) * 10;
      if (kind === 0) pat = `<rect width="${u}" height="${u}" fill="${bg}"/><rect width="${u / 2}" height="${u}" fill="${fg}"/>`;
      else if (kind === 1) pat = `<rect width="${u}" height="${u}" fill="${bg}"/><circle cx="${u / 2}" cy="${u / 2}" r="${u / 4}" fill="${fg}"/>`;
      else if (kind === 2) pat = `<rect width="${u}" height="${u}" fill="${bg}"/><rect width="${u / 2}" height="${u / 2}" fill="${fg}"/><rect x="${u / 2}" y="${u / 2}" width="${u / 2}" height="${u / 2}" fill="${fg}"/>`;
      else if (kind === 3) pat = `<rect width="${u}" height="${u}" fill="${bg}"/><path d="M0 ${u * 0.75} L${u / 2} ${u * 0.25} L${u} ${u * 0.75}" stroke="${fg}" stroke-width="${u / 6}" fill="none"/>`;
      else if (kind === 4) pat = `<rect width="${u}" height="${u}" fill="${bg}"/><path d="M${u / 2} ${u * 0.2} Q${u * 0.8} ${u / 2} ${u / 2} ${u * 0.8} Q${u * 0.2} ${u / 2} ${u / 2} ${u * 0.2}" fill="${fg}"/>`;
      else pat = `<rect width="${u}" height="${u}" fill="${bg}"/><path d="M0 0 L${u} ${u} M${u} 0 L0 ${u}" stroke="${fg}" stroke-width="${u / 8}"/>`;
      defs += `<pattern id="${pid}" width="${u}" height="${u}" patternUnits="userSpaceOnUse" patternTransform="rotate(${Math.floor(r() * 4) * 45})">${pat}</pattern>`;
      b += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="url(#${pid})"/>`;
      if (r() < 0.35) {
        const c = pick(r, palette);
        b += `<circle cx="${x + S / 2}" cy="${y + S / 2}" r="${S * 0.22}" fill="${c}" stroke="#2a2340" stroke-width="5"/>`;
      }
      b += `<rect x="${x + 6}" y="${y + 6}" width="${S - 12}" height="${S - 12}" fill="none" stroke="#2a2340" stroke-width="3" stroke-dasharray="12 8" opacity="0.55"/>`;
    }
  }
  return svg(1200, 1200, defs, b);
}

// ---------- 4. Balloon festival (portrait) ----------
function balloons() {
  const r = rng(44);
  const W = 1200;
  const H = 1600;
  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fc3f0"/><stop offset="0.7" stop-color="#cfe6f7"/><stop offset="1" stop-color="#ffe0c2"/></linearGradient>`;
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  for (let i = 0; i < 12; i++) b += cloud(r() * W, 100 + r() * 1000, 0.8 + r() * 1.4, "#ffffff", 0.85);
  const fields = ["#9fd8b8", "#f6c445", "#e8a87c", "#7fbf7a", "#c9a76b", "#b8d86b"];
  let y0 = 1300;
  for (let band = 0; band < 5; band++) {
    let x = 0;
    const h = 60 + band * 12;
    while (x < W) {
      const w = 120 + r() * 220;
      b += `<rect x="${f(x)}" y="${f(y0)}" width="${f(w + 2)}" height="${f(h + 2)}" fill="${pick(r, fields)}"/>`;
      for (let k = 0; k < 4; k++) b += `<path d="M${f(x)} ${f(y0 + (k + 1) * (h / 5))} L${f(x + w)} ${f(y0 + (k + 1) * (h / 5))}" stroke="#000" stroke-opacity="0.08" stroke-width="3"/>`;
      x += w;
    }
    y0 += h;
  }
  const colors = ["#d2381e", "#f6c445", "#2848d8", "#9fd8b8", "#f6a9b8", "#a9b6ee", "#6b3b7a", "#ff8a3d", "#ffffff"];
  const placed = [];
  for (let i = 0; i < 26 && placed.length < 13; i++) {
    const s = 0.5 + r() * 1.1;
    const x = 100 + r() * (W - 200);
    const y = 180 + r() * 1000;
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < (p.s + s) * 120)) continue;
    placed.push({ x, y, s });
  }
  placed.sort((a, b2) => a.s - b2.s);
  for (const { x, y, s } of placed) {
    const R = 110 * s;
    const c1 = pick(r, colors);
    let c2 = pick(r, colors);
    while (c2 === c1) c2 = pick(r, colors);
    const env = `M${f(x - R)} ${f(y)} A${f(R)} ${f(R)} 0 0 1 ${f(x + R)} ${f(y)} Q${f(x + R)} ${f(y + R * 0.9)} ${f(x + R * 0.25)} ${f(y + R * 1.35)} L${f(x - R * 0.25)} ${f(y + R * 1.35)} Q${f(x - R)} ${f(y + R * 0.9)} ${f(x - R)} ${f(y)} Z`;
    const clip = `c${Math.round(x)}_${Math.round(y)}`;
    b += `<clipPath id="${clip}"><path d="${env}"/></clipPath><path d="${env}" fill="${c1}"/>`;
    b += `<g clip-path="url(#${clip})">`;
    for (let k = -3; k <= 3; k += 2) b += `<ellipse cx="${f(x + k * R * 0.28)}" cy="${f(y + R * 0.3)}" rx="${f(R * 0.14)}" ry="${f(R * 1.4)}" fill="${c2}"/>`;
    b += `<rect x="${f(x - R)}" y="${f(y + R * 0.55)}" width="${f(R * 2)}" height="${f(R * 0.18)}" fill="#2a2340" opacity="0.25"/></g>`;
    b += `<path d="${env}" fill="none" stroke="#2a2340" stroke-width="${f(4 * s)}"/>`;
    b += `<path d="M${f(x - R * 0.22)} ${f(y + R * 1.35)} L${f(x - R * 0.16)} ${f(y + R * 1.7)} M${f(x + R * 0.22)} ${f(y + R * 1.35)} L${f(x + R * 0.16)} ${f(y + R * 1.7)}" stroke="#2a2340" stroke-width="${f(3 * s)}"/>`;
    b += `<rect x="${f(x - R * 0.2)}" y="${f(y + R * 1.68)}" width="${f(R * 0.4)}" height="${f(R * 0.3)}" rx="${f(4 * s)}" fill="#8a5a3a" stroke="#2a2340" stroke-width="${f(3 * s)}"/>`;
  }
  return svg(W, H, defs, b);
}

const files = {
  "sunset-hills.svg": sunsetHills(),
  "night-village.svg": nightVillage(),
  "patchwork.svg": patchwork(),
  "balloon-festival.svg": balloons(),
};
for (const [name, content] of Object.entries(files)) {
  writeFileSync(join(out, name), content);
  console.log(`wrote ${name} (${Math.round(content.length / 1024)} KB)`);
}
