import { createRng, range, type Rng } from "./rng";

export interface Pt {
  x: number;
  y: number;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Edge of a piece: a chain of cubic Bézier segments, 3n + 1 points. */
export type Edge = Pt[];

export type EdgeKind = "flat" | "tab" | "blank";

export interface PieceShape {
  id: number;
  row: number;
  col: number;
  /** Correct top-left corner of the piece cell on the board, in board units. */
  x: number;
  y: number;
  /** Cell size in board units. */
  w: number;
  h: number;
  /** Outline as an SVG path `d` string in piece-local coordinates (cell top-left = 0,0). */
  path: string;
  /** Flattened outline, local coordinates, [x0, y0, x1, y1, ...] for hit testing. */
  poly: number[];
  /** Bounds of the outline in local coordinates (tabs reach outside the cell). */
  bbox: BBox;
  /** Edge kinds in order top, right, bottom, left. */
  edges: [EdgeKind, EdgeKind, EdgeKind, EdgeKind];
}

interface SeamParams {
  /** +1 bump goes along the seam normal, -1 against it. */
  sign: 1 | -1;
  /** Center of the bump along the edge, as a fraction of edge length. */
  center: number;
  /** Width factor of the bump. */
  k: number;
  /** Height factor of the bump. */
  hk: number;
}

/** Tab height relative to the short side of a cell. Used for padding. */
export const TAB_REACH = 0.3;

function seamParams(rng: Rng): SeamParams {
  return {
    sign: rng() < 0.5 ? 1 : -1,
    center: 0.5 + range(rng, -0.07, 0.07),
    k: range(rng, 0.88, 1.1),
    hk: range(rng, 0.9, 1.08),
  };
}

// Bump outline. "a" = absolute fraction of edge length, "r" = offset from bump
// center in units of the cell's short side. v = height along the normal in the same unit.
type ShapePoint = ["a" | "r", number, number];

function bumpPoints(k: number, hk: number): ShapePoint[] {
  return [
    ["a", 0, 0],
    ["a", 0.3, 0],
    ["r", -0.03, 0],
    ["r", -0.07 * k, 0.05 * hk],
    ["r", -0.15 * k, 0.13 * hk],
    ["r", -0.13 * k, 0.27 * hk],
    ["r", 0, 0.27 * hk],
    ["r", 0.13 * k, 0.27 * hk],
    ["r", 0.15 * k, 0.13 * hk],
    ["r", 0.07 * k, 0.05 * hk],
    ["r", 0.03, 0],
    ["a", 0.7, 0],
    ["a", 1, 0],
  ];
}

/** Seam from a to b. The normal is (dir.y, -dir.x): "up" for left-to-right, "right" for top-to-bottom. */
function seamEdge(a: Pt, b: Pt, base: number, p: SeamParams): Edge {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const nx = uy;
  const ny = -ux;
  return bumpPoints(p.k, p.hk).map(([mode, along, v]) => {
    const t = mode === "a" ? along * len : p.center * len + along * base;
    const n = v * base * p.sign;
    return { x: a.x + ux * t + nx * n, y: a.y + uy * t + ny * n };
  });
}

function flatEdge(a: Pt, b: Pt): Edge {
  return [
    a,
    { x: a.x + (b.x - a.x) / 3, y: a.y + (b.y - a.y) / 3 },
    { x: a.x + ((b.x - a.x) * 2) / 3, y: a.y + ((b.y - a.y) * 2) / 3 },
    b,
  ];
}

function reversed(edge: Edge): Edge {
  return [...edge].reverse();
}

function cubicAt(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Build every piece outline for a cols x rows grid over a width x height board.
 * Neighbors share the exact same seam points, so pieces fit with no gaps.
 */
export function buildShapes(cols: number, rows: number, width: number, height: number, seed: number): PieceShape[] {
  const rng = createRng(seed);
  const w = width / cols;
  const h = height / rows;
  const base = Math.min(w, h);
  const corner = (c: number, r: number): Pt => ({ x: c * w, y: r * h });

  // Horizontal seams: between row r and r+1, at column c (left to right). Normal points up.
  const hSeams: Edge[][] = [];
  for (let r = 0; r < rows - 1; r++) {
    hSeams.push([]);
    for (let c = 0; c < cols; c++) {
      hSeams[r].push(seamEdge(corner(c, r + 1), corner(c + 1, r + 1), base, seamParams(rng)));
    }
  }
  // Vertical seams: between column c and c+1, at row r (top to bottom). Normal points right.
  const vSeams: Edge[][] = [];
  for (let r = 0; r < rows; r++) {
    vSeams.push([]);
    for (let c = 0; c < cols - 1; c++) {
      vSeams[r].push(seamEdge(corner(c + 1, r), corner(c + 1, r + 1), base, seamParams(rng)));
    }
  }

  const sideKind = (edge: Edge, cellCenter: Pt, flat: boolean): EdgeKind => {
    if (flat) return "flat";
    // Middle point of the bump is the top of the tab or the bottom of the blank.
    const mid = edge[6];
    const start = edge[0];
    const end = edge[edge.length - 1];
    const lineMid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    const outward = { x: lineMid.x - cellCenter.x, y: lineMid.y - cellCenter.y };
    const bump = { x: mid.x - lineMid.x, y: mid.y - lineMid.y };
    return outward.x * bump.x + outward.y * bump.y > 0 ? "tab" : "blank";
  };

  const shapes: PieceShape[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tl = corner(c, r);
      const tr = corner(c + 1, r);
      const br = corner(c + 1, r + 1);
      const bl = corner(c, r + 1);
      const top = r === 0 ? flatEdge(tl, tr) : hSeams[r - 1][c];
      const right = c === cols - 1 ? flatEdge(tr, br) : vSeams[r][c];
      const bottom = r === rows - 1 ? flatEdge(br, bl) : reversed(hSeams[r][c]);
      const left = c === 0 ? flatEdge(bl, tl) : reversed(vSeams[r][c - 1]);
      const center = { x: tl.x + w / 2, y: tl.y + h / 2 };

      const sides = [top, right, bottom, left];
      const ox = tl.x;
      const oy = tl.y;
      const lx = (p: Pt) => r2(p.x - ox);
      const ly = (p: Pt) => r2(p.y - oy);

      let d = `M${lx(top[0])} ${ly(top[0])}`;
      const poly: number[] = [];
      for (const edge of sides) {
        for (let i = 1; i < edge.length; i += 3) {
          const p0 = edge[i - 1];
          const p1 = edge[i];
          const p2 = edge[i + 1];
          const p3 = edge[i + 2];
          d += `C${lx(p1)} ${ly(p1)} ${lx(p2)} ${ly(p2)} ${lx(p3)} ${ly(p3)}`;
          const steps = edge.length === 4 ? 1 : 6;
          for (let s = 1; s <= steps; s++) {
            const q = cubicAt(p0, p1, p2, p3, s / steps);
            poly.push(q.x - ox, q.y - oy);
          }
        }
      }
      d += "Z";

      const bbox: BBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (let i = 0; i < poly.length; i += 2) {
        bbox.minX = Math.min(bbox.minX, poly[i]);
        bbox.maxX = Math.max(bbox.maxX, poly[i]);
        bbox.minY = Math.min(bbox.minY, poly[i + 1]);
        bbox.maxY = Math.max(bbox.maxY, poly[i + 1]);
      }

      shapes.push({
        id: r * cols + c,
        row: r,
        col: c,
        x: tl.x,
        y: tl.y,
        w,
        h,
        path: d,
        poly,
        bbox,
        edges: [
          sideKind(top, center, r === 0),
          sideKind(right, center, c === cols - 1),
          sideKind(bottom, center, r === rows - 1),
          sideKind(left, center, c === 0),
        ],
      });
    }
  }
  return shapes;
}

/** Even-odd point-in-polygon test. Polygon is a flat [x, y, ...] list. */
export function pointInPoly(poly: number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i];
    const yi = poly[i + 1];
    const xj = poly[j];
    const yj = poly[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
