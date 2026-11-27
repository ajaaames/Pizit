import { buildShapes, pointInPoly, TAB_REACH, type BBox, type PieceShape } from "./geometry";
import { createRng, randomSeed, shuffle, type Rng } from "./rng";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A set of connected pieces. All pieces in a group share one rigid transform:
 * piece world point = R(rot * step) * (point in board layout) + (tx, ty).
 * A group with rot 0 and translation (0, 0) sits exactly where it belongs on the board.
 */
export interface Group {
  id: number;
  tx: number;
  ty: number;
  /** Rotation in steps of the puzzle's rotation step (clockwise). */
  rot: number;
  pieces: number[];
  /** Placed on the board at its correct spot. Locked groups do not move. */
  locked: boolean;
}

/** Degrees one tap turns a piece. 0 = no rotation in this puzzle. */
export type RotationStep = 0 | 45 | 90 | 180;

export interface PuzzleConfig {
  cols: number;
  rows: number;
  /** Board size in board units (pixels of the working image). */
  width: number;
  height: number;
  /** Shape seed. Same seed + grid + size = same piece outlines. */
  seed: number;
  /** Degrees per rotation step. Every scattered piece starts turned away from upright. */
  rotationStep?: RotationStep;
  /** Preferred width / height of the table that holds the scattered pieces. */
  tableAspect?: number;
  /** Seed for scattering. Random when left out. */
  scatterSeed?: number;
}

export interface PuzzleSnapshot {
  version: 1;
  cols: number;
  rows: number;
  width: number;
  height: number;
  seed: number;
  rotationStep?: RotationStep;
  table: Rect;
  groups: Group[];
  /** Group ids from bottom to top. */
  z: number[];
  completed: boolean;
}

/**
 * Pieces whose pose changed in one step, for animation. Under the new pose a pivot
 * sits at (px1, py1); under the old pose it sat at (px0, py0), and the old angle
 * was `da` radians more than the new one.
 */
export interface SnapMove {
  pieces: number[];
  px0: number;
  py0: number;
  px1: number;
  py1: number;
  da: number;
}

export interface DropResult {
  /** Joined at least one other group. */
  connected: boolean;
  /** Ended up placed on the board. */
  locked: boolean;
  /** This action finished the puzzle. */
  completed: boolean;
  /** The group was turned. */
  rotated: boolean;
  moves: SnapMove[];
}

interface DragState {
  groupId: number;
  startX: number;
  startY: number;
  startTx: number;
  startTy: number;
}

type Listener = () => void;

const DEG = Math.PI / 180;

export class Puzzle {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly rotationStep: RotationStep;
  readonly shapes: PieceShape[];
  /** Short side of a cell. */
  readonly base: number;
  /** Max distance between correct and actual relative position that still snaps. */
  snapDistance: number;

  table: Rect = { x: 0, y: 0, w: 0, h: 0 };
  completed = false;

  private groups = new Map<number, Group>();
  private pieceGroup: number[];
  private z: number[] = [];
  /** Group bounds in board-layout (unrotated) coordinates. */
  private groupBoxes = new Map<number, BBox>();
  private drag: DragState | null = null;
  private listeners = new Set<Listener>();
  private nextGroupId = 0;

  constructor(cfg: PuzzleConfig, scatter = true) {
    this.cols = cfg.cols;
    this.rows = cfg.rows;
    this.width = cfg.width;
    this.height = cfg.height;
    this.seed = cfg.seed;
    this.rotationStep = cfg.rotationStep ?? 0;
    this.shapes = buildShapes(cfg.cols, cfg.rows, cfg.width, cfg.height, cfg.seed);
    this.base = Math.min(cfg.width / cfg.cols, cfg.height / cfg.rows);
    this.snapDistance = this.base * 0.22;
    this.pieceGroup = new Array(this.shapes.length).fill(-1);
    if (scatter) this.scatter(createRng(cfg.scatterSeed ?? randomSeed()), cfg.tableAspect ?? 1.5);
  }

  static restore(s: PuzzleSnapshot): Puzzle {
    const p = new Puzzle(
      { cols: s.cols, rows: s.rows, width: s.width, height: s.height, seed: s.seed, rotationStep: s.rotationStep ?? 0 },
      false,
    );
    p.table = { ...s.table };
    p.completed = s.completed;
    for (const g of s.groups) {
      const group: Group = { id: g.id, tx: g.tx, ty: g.ty, rot: p.normRot(g.rot ?? 0), pieces: [...g.pieces], locked: g.locked };
      p.groups.set(group.id, group);
      for (const pid of group.pieces) p.pieceGroup[pid] = group.id;
      p.nextGroupId = Math.max(p.nextGroupId, group.id + 1);
      p.computeBox(group);
    }
    p.z = s.z.filter((id) => p.groups.has(id));
    if (p.pieceGroup.some((g) => g < 0)) throw new Error("Saved puzzle is missing pieces");
    return p;
  }

  snapshot(): PuzzleSnapshot {
    return {
      version: 1,
      cols: this.cols,
      rows: this.rows,
      width: this.width,
      height: this.height,
      seed: this.seed,
      rotationStep: this.rotationStep,
      table: { ...this.table },
      groups: [...this.groups.values()].map((g) => ({ ...g, pieces: [...g.pieces] })),
      z: [...this.z],
      completed: this.completed,
    };
  }

  // ---------- queries ----------

  get pieceCount(): number {
    return this.shapes.length;
  }

  get groupCount(): number {
    return this.groups.size;
  }

  /** Number of distinct orientations. 1 when rotation is off. */
  get orientations(): number {
    return this.rotationStep ? 360 / this.rotationStep : 1;
  }

  /** Pieces that are placed on the board. */
  get lockedCount(): number {
    let n = 0;
    for (const g of this.groups.values()) if (g.locked) n += g.pieces.length;
    return n;
  }

  /** Pieces that touch at least one other piece (in a group of 2+). */
  get connectedCount(): number {
    let n = 0;
    for (const g of this.groups.values()) if (g.pieces.length > 1) n += g.pieces.length;
    return n;
  }

  group(id: number): Group | undefined {
    return this.groups.get(id);
  }

  groupOf(pieceId: number): Group {
    return this.groups.get(this.pieceGroup[pieceId])!;
  }

  /** Angle of a group in radians (clockwise on screen, since y points down). */
  angleOf(g: Group): number {
    return g.rot * this.rotationStep * DEG;
  }

  /** World position of a board-layout point under a group's transform. */
  toWorld(g: Group, x: number, y: number): [number, number] {
    const a = this.angleOf(g);
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [c * x - s * y + g.tx, s * x + c * y + g.ty];
  }

  /** Board-layout position of a world point under a group's transform. */
  toLocal(g: Group, x: number, y: number): [number, number] {
    const a = this.angleOf(g);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const dx = x - g.tx;
    const dy = y - g.ty;
    return [c * dx + s * dy, -s * dx + c * dy];
  }

  /** World center of a piece. */
  pieceCenter(pid: number): [number, number] {
    const s = this.shapes[pid];
    return this.toWorld(this.groupOf(pid), s.x + s.w / 2, s.y + s.h / 2);
  }

  /** Groups in draw order: locked groups first, then loose groups bottom to top. */
  drawOrder(): Group[] {
    const locked: Group[] = [];
    const loose: Group[] = [];
    for (const id of this.z) {
      const g = this.groups.get(id)!;
      (g.locked ? locked : loose).push(g);
    }
    return locked.concat(loose);
  }

  get draggingGroupId(): number | null {
    return this.drag?.groupId ?? null;
  }

  /** Topmost loose piece under a world point, or null. */
  pieceAt(x: number, y: number, includeLocked = false): number | null {
    const order = this.drawOrder();
    for (let i = order.length - 1; i >= 0; i--) {
      const g = order[i];
      if (g.locked && !includeLocked) continue;
      const box = this.groupBounds(g.id);
      if (x < box.minX || x > box.maxX || y < box.minY || y > box.maxY) continue;
      const [lx0, ly0] = this.toLocal(g, x, y);
      for (const pid of g.pieces) {
        const s = this.shapes[pid];
        const lx = lx0 - s.x;
        const ly = ly0 - s.y;
        if (lx < s.bbox.minX || lx > s.bbox.maxX || ly < s.bbox.minY || ly > s.bbox.maxY) continue;
        if (pointInPoly(s.poly, lx, ly)) return pid;
      }
    }
    return null;
  }

  /** World-space axis-aligned bounds of a group (rotation included). */
  groupBounds(id: number): BBox {
    const g = this.groups.get(id)!;
    return this.boundsAt(g, g.tx, g.ty, g.rot);
  }

  private boundsAt(g: Group, tx: number, ty: number, rot: number): BBox {
    const b = this.groupBoxes.get(g.id)!;
    const a = rot * this.rotationStep * DEG;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const out: BBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const [x, y] of [
      [b.minX, b.minY],
      [b.maxX, b.minY],
      [b.maxX, b.maxY],
      [b.minX, b.maxY],
    ]) {
      const wx = c * x - s * y + tx;
      const wy = s * x + c * y + ty;
      out.minX = Math.min(out.minX, wx);
      out.maxX = Math.max(out.maxX, wx);
      out.minY = Math.min(out.minY, wy);
      out.maxY = Math.max(out.maxY, wy);
    }
    return out;
  }

  // ---------- events ----------

  onChange(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn();
  }

  // ---------- setup ----------

  /** Place every piece in its own group, turned and spread over the table around the board. */
  scatter(rng: Rng, tableAspect = 1.5) {
    this.groups.clear();
    this.groupBoxes.clear();
    this.z = [];
    this.completed = false;
    this.nextGroupId = 0;

    const W = this.width;
    const H = this.height;
    const n = this.shapes.length;
    const cw = this.width / this.cols;
    const ch = this.height / this.rows;
    const pad = TAB_REACH * this.base;
    // Turned pieces need a square cell: the long side of the piece in any direction.
    const turned = this.rotationStep !== 0 && this.rotationStep !== 180;
    const span = turned ? Math.max(cw, ch) : 0;
    const cellW = (turned ? span : cw) + pad * 1.4;
    const cellH = (turned ? span : ch) + pad * 1.4;
    const area = W * H + n * cellW * cellH * 1.2;
    const aspect = Math.max(0.4, Math.min(3, tableAspect));

    let Th = Math.sqrt(area / aspect);
    let Tw = Th * aspect;
    const minW = W + 2 * cellW + pad;
    const minH = H + 2 * cellH + pad;
    if (Tw < minW) {
      Tw = minW;
      Th = Math.max(minH, area / Tw);
    }
    if (Th < minH) {
      Th = minH;
      Tw = Math.max(minW, area / Th);
    }
    // Match the screen shape: extra room on the short side costs no zoom.
    if (Tw / Th < aspect) Tw = Th * aspect;
    else Th = Tw / aspect;

    let cells: { x: number; y: number }[] = [];
    for (let attempt = 0; attempt < 30; attempt++) {
      cells = [];
      const tx0 = -(Tw - W) / 2;
      const ty0 = -(Th - H) / 2;
      const nx = Math.floor(Tw / cellW);
      const ny = Math.floor(Th / cellH);
      const ox = tx0 + (Tw - nx * cellW) / 2;
      const oy = ty0 + (Th - ny * cellH) / 2;
      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const x = ox + ix * cellW;
          const y = oy + iy * cellH;
          const overlapsBoard = x + cellW > -pad && x < W + pad && y + cellH > -pad && y < H + pad;
          if (!overlapsBoard) cells.push({ x: x + cellW / 2, y: y + cellH / 2 });
        }
      }
      if (cells.length >= n) break;
      Tw *= 1.08;
      Th *= 1.08;
    }
    this.table = { x: -(Tw - W) / 2, y: -(Th - H) / 2, w: Tw, h: Th };

    shuffle(rng, cells);
    const order = shuffle(rng, this.shapes.map((s) => s.id));
    const turns = this.orientations;
    for (let i = 0; i < n; i++) {
      const s = this.shapes[order[i]];
      const cell = cells[i % cells.length];
      const jx = (rng() - 0.5) * pad * 0.8;
      const jy = (rng() - 0.5) * pad * 0.8;
      // Never upright: pick one of the turned orientations.
      const rot = turns > 1 ? 1 + Math.floor(rng() * (turns - 1)) : 0;
      const group: Group = { id: this.nextGroupId++, tx: 0, ty: 0, rot, pieces: [s.id], locked: false };
      // Put the piece center on the cell center.
      const a = rot * this.rotationStep * DEG;
      const lcx = s.x + s.w / 2;
      const lcy = s.y + s.h / 2;
      group.tx = cell.x + jx - (Math.cos(a) * lcx - Math.sin(a) * lcy);
      group.ty = cell.y + jy - (Math.sin(a) * lcx + Math.cos(a) * lcy);
      this.groups.set(group.id, group);
      this.pieceGroup[s.id] = group.id;
      this.z.push(group.id);
      this.computeBox(group);
    }
    this.emit();
  }

  /** Grow the table (never shrink) so its shape matches a new screen. Pieces stay where they are. */
  matchTableAspect(aspect: number) {
    const a = Math.max(0.4, Math.min(3, aspect));
    const t = this.table;
    if (t.w / t.h < a) {
      const w = t.h * a;
      this.table = { ...t, x: t.x - (w - t.w) / 2, w };
    } else {
      const h = t.w / a;
      this.table = { ...t, y: t.y - (h - t.h) / 2, h };
    }
    this.emit();
  }

  /** Mainly for tests and tools: set a group's exact pose. */
  setPose(groupId: number, tx: number, ty: number, rot?: number) {
    const g = this.groups.get(groupId)!;
    g.tx = tx;
    g.ty = ty;
    if (rot !== undefined) g.rot = this.normRot(rot);
    this.emit();
  }

  // ---------- rotating ----------

  /**
   * Turn the group holding this piece one step clockwise around its own center,
   * then connect it if the new pose matches a neighbor. Locked groups do not turn.
   */
  rotate(pieceId: number): DropResult {
    const none: DropResult = { connected: false, locked: false, completed: false, rotated: false, moves: [] };
    const g = this.groupOf(pieceId);
    if (!g || g.locked || this.completed || this.orientations < 2 || this.drag) return none;

    const before = this.poseMap(g);
    const [lcx, lcy] = this.cellCenter(g);
    const [px, py] = this.toWorld(g, lcx, lcy);
    g.rot = this.normRot(g.rot + 1);
    const a = this.angleOf(g);
    let tx = px - (Math.cos(a) * lcx - Math.sin(a) * lcy);
    let ty = py - (Math.sin(a) * lcx + Math.cos(a) * lcy);
    [tx, ty] = this.clamp(g, tx, ty);
    g.tx = tx;
    g.ty = ty;
    this.bringToTop(g.id);

    const result = this.settle(g, before);
    result.rotated = true;
    this.emit();
    return result;
  }

  // ---------- dragging ----------

  /** Start dragging the group that holds this piece. Returns false for locked pieces. */
  beginDrag(pieceId: number, x: number, y: number): boolean {
    const g = this.groupOf(pieceId);
    if (!g || g.locked || this.completed) return false;
    this.drag = { groupId: g.id, startX: x, startY: y, startTx: g.tx, startTy: g.ty };
    this.bringToTop(g.id);
    this.emit();
    return true;
  }

  dragTo(x: number, y: number) {
    if (!this.drag) return;
    const g = this.groups.get(this.drag.groupId)!;
    const [tx, ty] = this.clamp(g, this.drag.startTx + x - this.drag.startX, this.drag.startTy + y - this.drag.startY);
    g.tx = tx;
    g.ty = ty;
    this.emit();
  }

  /** Drop the dragged group, then connect it to matching neighbors and the board. */
  endDrag(): DropResult {
    if (!this.drag) return { connected: false, locked: false, completed: false, rotated: false, moves: [] };
    const g = this.groups.get(this.drag.groupId)!;
    this.drag = null;
    // The drag itself is not animated, so the "before" pose is where it was dropped.
    const result = this.settle(g, this.poseMap(g));
    this.emit();
    return result;
  }

  cancelDrag() {
    if (!this.drag) return;
    const g = this.groups.get(this.drag.groupId)!;
    g.tx = this.drag.startTx;
    g.ty = this.drag.startTy;
    this.drag = null;
    this.emit();
  }

  // ---------- internals ----------

  /** Center of the group's cells in board layout (tabs ignored), used as the turning point. */
  private cellCenter(g: Group): [number, number] {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pid of g.pieces) {
      const s = this.shapes[pid];
      minX = Math.min(minX, s.x);
      minY = Math.min(minY, s.y);
      maxX = Math.max(maxX, s.x + s.w);
      maxY = Math.max(maxY, s.y + s.h);
    }
    return [(minX + maxX) / 2, (minY + maxY) / 2];
  }

  private normRot(r: number): number {
    const n = this.orientations;
    return ((Math.round(r) % n) + n) % n;
  }

  private poseMap(g: Group): Map<number, [number, number, number]> {
    const m = new Map<number, [number, number, number]>();
    for (const pid of g.pieces) m.set(pid, [g.tx, g.ty, g.rot]);
    return m;
  }

  /** Connect g to matching neighbors and the board, finish if done, and report pose jumps. */
  private settle(start: Group, before: Map<number, [number, number, number]>): DropResult {
    const result: DropResult = { connected: false, locked: false, completed: false, rotated: false, moves: [] };
    let g = start;
    const remember = (grp: Group) => {
      for (const pid of grp.pieces) if (!before.has(pid)) before.set(pid, [grp.tx, grp.ty, grp.rot]);
    };

    let changed = true;
    while (changed) {
      changed = false;
      const target = this.findSnapTarget(g);
      if (target) {
        remember(target);
        g = this.merge(g, target);
        result.connected = true;
        changed = true;
        continue;
      }
      if (!g.locked && g.rot === 0 && Math.hypot(g.tx, g.ty) < this.snapDistance) {
        g.tx = 0;
        g.ty = 0;
        g.locked = true;
        changed = true;
      }
    }
    result.locked = g.locked;

    if (this.groups.size === 1 && !this.completed) {
      this.completed = true;
      result.completed = true;
      g.tx = 0;
      g.ty = 0;
      g.rot = 0;
      g.locked = true;
    }

    // Group pieces by the pose they came from. Pivot = center of the final group.
    const [lcx, lcy] = this.cellCenter(g);
    const [px1, py1] = this.toWorld(g, lcx, lcy);
    const a1 = this.angleOf(g);
    const byPose = new Map<string, SnapMove>();
    for (const pid of g.pieces) {
      const prev = before.get(pid);
      if (!prev) continue;
      const [tx0, ty0, rot0] = prev;
      const a0 = rot0 * this.rotationStep * DEG;
      const px0 = Math.cos(a0) * lcx - Math.sin(a0) * lcy + tx0;
      const py0 = Math.sin(a0) * lcx + Math.cos(a0) * lcy + ty0;
      let da = a0 - a1;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(px0 - px1) < 0.01 && Math.abs(py0 - py1) < 0.01 && Math.abs(da) < 1e-6) continue;
      const key = `${tx0.toFixed(2)},${ty0.toFixed(2)},${rot0}`;
      let m = byPose.get(key);
      if (!m) byPose.set(key, (m = { pieces: [], px0, py0, px1, py1, da }));
      m.pieces.push(pid);
    }
    result.moves = [...byPose.values()];
    return result;
  }

  private neighbors(pid: number): number[] {
    const r = Math.floor(pid / this.cols);
    const c = pid % this.cols;
    const out: number[] = [];
    if (r > 0) out.push(pid - this.cols);
    if (r < this.rows - 1) out.push(pid + this.cols);
    if (c > 0) out.push(pid - 1);
    if (c < this.cols - 1) out.push(pid + 1);
    return out;
  }

  /**
   * Two pieces are correctly placed relative to each other exactly when their
   * groups share the same rotation and translation. So only grid neighbors need checking.
   */
  private findSnapTarget(g: Group): Group | null {
    let best: Group | null = null;
    let bestD = this.snapDistance;
    for (const pid of g.pieces) {
      for (const q of this.neighbors(pid)) {
        const hid = this.pieceGroup[q];
        if (hid === g.id) continue;
        const h = this.groups.get(hid)!;
        if (h.rot !== g.rot) continue;
        const d = Math.hypot(g.tx - h.tx, g.ty - h.ty);
        if (d < bestD) {
          bestD = d;
          best = h;
        }
      }
    }
    return best;
  }

  /** Moving group g joins stationary group h and takes h's pose. */
  private merge(g: Group, h: Group): Group {
    for (const pid of g.pieces) {
      this.pieceGroup[pid] = h.id;
      h.pieces.push(pid);
    }
    h.locked = h.locked || g.locked;
    this.groups.delete(g.id);
    this.groupBoxes.delete(g.id);
    this.z = this.z.filter((id) => id !== g.id);
    this.computeBox(h);
    this.bringToTop(h.id);
    return h;
  }

  private bringToTop(id: number) {
    this.z = this.z.filter((z) => z !== id);
    this.z.push(id);
  }

  private computeBox(g: Group) {
    const box: BBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const pid of g.pieces) {
      const s = this.shapes[pid];
      box.minX = Math.min(box.minX, s.x + s.bbox.minX);
      box.minY = Math.min(box.minY, s.y + s.bbox.minY);
      box.maxX = Math.max(box.maxX, s.x + s.bbox.maxX);
      box.maxY = Math.max(box.maxY, s.y + s.bbox.maxY);
    }
    this.groupBoxes.set(g.id, box);
  }

  /** Keep the group on the table, allowing it to hang over the edge a little. */
  private clamp(g: Group, tx: number, ty: number): [number, number] {
    const b = this.boundsAt(g, tx, ty, g.rot);
    const m = this.base * 0.5;
    const t = this.table;
    let dx = 0;
    let dy = 0;
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    if (w > t.w + 2 * m) dx = t.x + t.w / 2 - (b.minX + b.maxX) / 2;
    else if (b.minX < t.x - m) dx = t.x - m - b.minX;
    else if (b.maxX > t.x + t.w + m) dx = t.x + t.w + m - b.maxX;
    if (h > t.h + 2 * m) dy = t.y + t.h / 2 - (b.minY + b.maxY) / 2;
    else if (b.minY < t.y - m) dy = t.y - m - b.minY;
    else if (b.maxY > t.y + t.h + m) dy = t.y + t.h + m - b.maxY;
    return [tx + dx, ty + dy];
  }
}
