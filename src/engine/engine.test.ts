import { describe, expect, it } from "vitest";
import { buildShapes, pointInPoly } from "./geometry";
import { gridFor, MAX_PIECES } from "./grid";
import { Puzzle } from "./puzzle";
import { Camera } from "./camera";

function polyArea(poly: number[]): number {
  let a = 0;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    a += poly[j] * poly[i + 1] - poly[i] * poly[j + 1];
  }
  return Math.abs(a) / 2;
}

/** Drag a group by grabbing one of its pieces and dropping it at a translation. */
function dropAt(p: Puzzle, pieceId: number, tx: number, ty: number) {
  const g = p.groupOf(pieceId);
  p.beginDrag(pieceId, 0, 0);
  p.dragTo(tx - g.tx, ty - g.ty);
  return p.endDrag();
}

describe("geometry", () => {
  it("pieces tile the board exactly: total area equals board area", () => {
    for (const [cols, rows, w, h] of [
      [4, 4, 800, 800],
      [6, 4, 1200, 800],
      [3, 5, 600, 1000],
    ]) {
      const shapes = buildShapes(cols, rows, w, h, 42);
      const total = shapes.reduce((sum, s) => sum + polyArea(s.poly), 0);
      expect(total).toBeCloseTo(w * h, 0);
    }
  });

  it("neighbor edges are complementary and border edges are flat", () => {
    const cols = 5;
    const rows = 4;
    const shapes = buildShapes(cols, rows, 1000, 800, 7);
    const opposite = { tab: "blank", blank: "tab", flat: "flat" } as const;
    for (const s of shapes) {
      const [top, right, bottom, left] = s.edges;
      expect(top === "flat").toBe(s.row === 0);
      expect(bottom === "flat").toBe(s.row === rows - 1);
      expect(left === "flat").toBe(s.col === 0);
      expect(right === "flat").toBe(s.col === cols - 1);
      if (s.col < cols - 1) expect(shapes[s.id + 1].edges[3]).toBe(opposite[right]);
      if (s.row < rows - 1) expect(shapes[s.id + cols].edges[0]).toBe(opposite[bottom]);
    }
  });

  it("same seed gives same shapes", () => {
    expect(buildShapes(4, 4, 400, 400, 99).map((s) => s.path)).toEqual(
      buildShapes(4, 4, 400, 400, 99).map((s) => s.path),
    );
  });

  it("cell center is inside its piece", () => {
    for (const s of buildShapes(4, 3, 800, 600, 3)) {
      expect(pointInPoly(s.poly, s.w / 2, s.h / 2)).toBe(true);
    }
  });
});

describe("grid", () => {
  it("picks near-square pieces", () => {
    expect(gridFor(16, 1)).toEqual({ cols: 4, rows: 4 });
    expect(gridFor(144, 1)).toEqual({ cols: 12, rows: 12 });
    const wide = gridFor(64, 1.5);
    expect(wide.cols).toBeGreaterThan(wide.rows);
    const tall = gridFor(64, 0.66);
    expect(tall.rows).toBeGreaterThan(tall.cols);
  });

  it("never exceeds the piece limit", () => {
    const g = gridFor(10_000, 1.7);
    expect(g.cols * g.rows).toBeLessThanOrEqual(MAX_PIECES);
  });
});

describe("puzzle", () => {
  const make = () => new Puzzle({ cols: 3, rows: 3, width: 300, height: 300, seed: 1, scatterSeed: 2 });

  it("scatters every piece off the board, each in its own group", () => {
    const p = make();
    expect(p.groupCount).toBe(9);
    for (let i = 0; i < 9; i++) {
      const b = p.groupBounds(p.groupOf(i).id);
      const s = p.shapes[i];
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      const onBoard = cx > 0 && cx < 300 && cy > 0 && cy < 300;
      expect(onBoard).toBe(false);
      expect(s.id).toBe(i);
    }
  });

  it("connects neighbors when their relative position is right", () => {
    const p = make();
    const anchor = p.groupOf(0);
    const r = dropAt(p, 1, anchor.tx + 5, anchor.ty - 4);
    expect(r.connected).toBe(true);
    expect(p.groupOf(0)).toBe(p.groupOf(1));
    expect(p.groupCount).toBe(8);
    expect(r.moves[0].pieces).toEqual([1]);
  });

  it("does not connect when the offset is too large", () => {
    const p = make();
    const anchor = p.groupOf(0);
    const r = dropAt(p, 1, anchor.tx + 40, anchor.ty);
    expect(r.connected).toBe(false);
    expect(p.groupCount).toBe(9);
  });

  it("does not connect pieces that are not grid neighbors", () => {
    const p = make();
    const anchor = p.groupOf(0);
    const r = dropAt(p, 8, anchor.tx, anchor.ty);
    expect(r.connected).toBe(false);
  });

  it("does not connect by proximity alone (wrong side)", () => {
    const p = make();
    // Put piece 1 directly to the LEFT of piece 0: close, but not its correct spot.
    const a = p.groupOf(0);
    const r = dropAt(p, 1, a.tx - 200, a.ty);
    expect(r.connected).toBe(false);
  });

  it("dragging any piece of a group moves the whole group", () => {
    const p = make();
    const a = p.groupOf(0);
    dropAt(p, 1, a.tx, a.ty);
    const g = p.groupOf(1);
    const before = { tx: g.tx, ty: g.ty };
    p.beginDrag(0, 0, 0);
    p.dragTo(10, 15);
    p.endDrag();
    expect(p.groupOf(1).tx).toBeCloseTo(before.tx + 10);
    expect(p.groupOf(1).ty).toBeCloseTo(before.ty + 15);
  });

  it("locks a group onto the board near its correct spot", () => {
    const p = make();
    const r = dropAt(p, 4, 3, -3);
    expect(r.locked).toBe(true);
    expect(p.groupOf(4).tx).toBe(0);
    expect(p.beginDrag(4, 0, 0)).toBe(false);
    expect(p.pieceAt(150, 150)).toBe(null);
    expect(p.pieceAt(150, 150, true)).toBe(4);
  });

  it("detects completion only when every piece is joined", () => {
    const p = make();
    const t = { x: p.groupOf(0).tx, y: p.groupOf(0).ty };
    for (let i = 1; i < 8; i++) {
      const r = dropAt(p, i, t.x, t.y);
      expect(r.completed).toBe(false);
    }
    const last = dropAt(p, 8, t.x + 2, t.y + 2);
    expect(last.completed).toBe(true);
    expect(p.completed).toBe(true);
    expect(p.groupCount).toBe(1);
    expect(p.groupOf(0).tx).toBe(0);
  });

  it("restores from a snapshot", () => {
    const p = make();
    const a = p.groupOf(0);
    dropAt(p, 1, a.tx, a.ty);
    dropAt(p, 4, 0, 0);
    const snap = JSON.parse(JSON.stringify(p.snapshot()));
    const q = Puzzle.restore(snap);
    expect(q.snapshot()).toEqual(p.snapshot());
    expect(q.groupOf(0)).toEqual(q.groupOf(1));
    expect(q.groupOf(4).locked).toBe(true);
  });

  it("grows the table to a new screen shape without moving pieces", () => {
    const p = make();
    const before = p.snapshot();
    const t0 = { ...p.table };
    p.matchTableAspect(3);
    expect(p.table.w / p.table.h).toBeCloseTo(3);
    expect(p.table.w).toBeGreaterThanOrEqual(t0.w);
    expect(p.table.h).toBeGreaterThanOrEqual(t0.h);
    expect(p.snapshot().groups).toEqual(before.groups);
  });

  it("keeps dragged groups on the table", () => {
    const p = make();
    p.beginDrag(0, 0, 0);
    p.dragTo(1e6, 1e6);
    p.endDrag();
    const b = p.groupBounds(p.groupOf(0).id);
    expect(b.maxX).toBeLessThanOrEqual(p.table.x + p.table.w + p.base);
    expect(b.maxY).toBeLessThanOrEqual(p.table.y + p.table.h + p.base);
  });
});

describe("rotation", () => {
  const make = (step: 45 | 90 | 180) =>
    new Puzzle({ cols: 3, rows: 3, width: 300, height: 300, seed: 1, scatterSeed: 5, rotationStep: step });

  it("scatters every piece turned away from upright", () => {
    for (const step of [45, 90, 180] as const) {
      const p = make(step);
      for (let i = 0; i < p.pieceCount; i++) expect(p.groupOf(i).rot).not.toBe(0);
    }
    const easy = make(180);
    for (let i = 0; i < easy.pieceCount; i++) expect(easy.groupOf(i).rot).toBe(1);
  });

  it("a tap turns one step clockwise and keeps the piece in place", () => {
    const p = make(90);
    const g = p.groupOf(4);
    const rot0 = g.rot;
    const [cx, cy] = p.pieceCenter(4);
    const r = p.rotate(4);
    expect(r.rotated).toBe(true);
    expect(p.groupOf(4).rot).toBe((rot0 + 1) % 4);
    const [cx2, cy2] = p.pieceCenter(4);
    expect(cx2).toBeCloseTo(cx);
    expect(cy2).toBeCloseTo(cy);
    expect(r.moves[0].da).toBeCloseTo(-Math.PI / 2);
  });

  it("does not connect neighbors that face different ways", () => {
    const p = make(90);
    const a = p.groupOf(0);
    p.setPose(p.groupOf(1).id, a.tx, a.ty, a.rot + 1);
    const r = dropAt(p, 1, a.tx, a.ty);
    expect(r.connected).toBe(false);
  });

  it("connects neighbors once they face the same way", () => {
    const p = make(90);
    const a = p.groupOf(0);
    p.setPose(p.groupOf(1).id, a.tx + 4, a.ty - 3, a.rot);
    const r = dropAt(p, 1, a.tx + 4, a.ty - 3);
    expect(r.connected).toBe(true);
    expect(p.groupOf(0)).toBe(p.groupOf(1));
  });

  it("connects when a tap turns a piece into place", () => {
    const p = make(90);
    const a = p.groupOf(0);
    // Pose piece 1 one step short of matching piece 0, positioned so that turning
    // it around its own center lands it in the right spot.
    const s = p.shapes[1];
    const lcx = s.x + s.w / 2;
    const lcy = s.y + s.h / 2;
    const [wx, wy] = p.toWorld(a, lcx, lcy);
    const rot = (a.rot + 3) % 4;
    const ang = (rot * 90 * Math.PI) / 180;
    p.setPose(p.groupOf(1).id, wx - (Math.cos(ang) * lcx - Math.sin(ang) * lcy), wy - (Math.sin(ang) * lcx + Math.cos(ang) * lcy), rot);
    const r = p.rotate(1);
    expect(r.connected).toBe(true);
  });

  it("only locks onto the board when upright", () => {
    const p = make(90);
    const g = p.groupOf(4);
    p.setPose(g.id, 0, 0, 1);
    p.beginDrag(4, 0, 0);
    expect(p.endDrag().locked).toBe(false);
    p.setPose(p.groupOf(4).id, 2, 2, 0);
    p.beginDrag(4, 0, 0);
    expect(p.endDrag().locked).toBe(true);
  });

  it("hit-tests turned pieces", () => {
    const p = make(45);
    for (let i = 0; i < p.pieceCount; i++) {
      const [cx, cy] = p.pieceCenter(i);
      const hit = p.pieceAt(cx, cy);
      // Center of a piece hits that piece unless another piece covers it.
      if (hit !== i) expect(p.groupOf(hit!)).not.toBe(p.groupOf(i));
    }
    const [cx, cy] = p.pieceCenter(8);
    p.beginDrag(8, cx, cy);
    p.endDrag();
    expect(p.pieceAt(cx, cy)).toBe(8);
  });

  it("restores rotation from a snapshot", () => {
    const p = make(45);
    p.rotate(3);
    const q = Puzzle.restore(JSON.parse(JSON.stringify(p.snapshot())));
    expect(q.snapshot()).toEqual(p.snapshot());
    expect(q.rotationStep).toBe(45);
  });

  it("finishing straightens the whole picture", () => {
    const p = make(90);
    // A turned pose that keeps the whole 300x300 layout well inside the table.
    const r = 2;
    const tc = { x: p.table.x + p.table.w / 2, y: p.table.y + p.table.h / 2 };
    const t = { x: tc.x + 150, y: tc.y + 150, r }; // R(180deg) * (150,150) = (-150,-150)
    p.setPose(p.groupOf(0).id, t.x, t.y, t.r);
    let last = null;
    for (let i = 1; i < 9; i++) {
      p.setPose(p.groupOf(i).id, t.x, t.y, t.r);
      last = dropAt(p, i, t.x, t.y);
    }
    expect(last!.completed).toBe(true);
    expect(p.groupOf(0).rot).toBe(0);
    expect(p.groupOf(0).tx).toBe(0);
  });
});

describe("camera", () => {
  it("round-trips coordinates at any zoom", () => {
    const c = new Camera();
    c.fit({ x: -100, y: -50, w: 1000, h: 600 }, 400, 800);
    c.zoomAt(123, 456, 2.5);
    const [bx, by] = c.toBoard(200, 300);
    const [sx, sy] = c.toScreen(bx, by);
    expect(sx).toBeCloseTo(200);
    expect(sy).toBeCloseTo(300);
  });

  it("keeps the zoom anchor fixed", () => {
    const c = new Camera();
    c.fit({ x: 0, y: 0, w: 1000, h: 1000 }, 500, 500);
    const before = c.toBoard(100, 100);
    c.zoomAt(100, 100, 1.7);
    const after = c.toBoard(100, 100);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
  });
});
