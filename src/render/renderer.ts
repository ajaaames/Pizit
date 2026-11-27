import { Camera } from "../engine/camera";
import { TAB_REACH } from "../engine/geometry";
import type { Puzzle, SnapMove } from "../engine/puzzle";

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type PuzzleImage = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function ctxOf(c: AnyCanvas): Ctx2D {
  const ctx = c.getContext("2d") as Ctx2D | null;
  if (!ctx) throw new Error("Canvas 2D is not available");
  return ctx;
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/** A pose change being animated for one piece (see SnapMove). */
interface PieceAnim extends SnapMove {
  start: number;
  dur: number;
}

interface CamPose {
  scale: number;
  ox: number;
  oy: number;
}

export interface RendererTheme {
  table: string;
  tableEdge: string;
  board: string;
  boardEdge: string;
  ring: string;
  ringTrack: string;
}

const SNAP_MS = 160;
const TURN_MS = 200;
const REVEAL_MS = 1100;

/**
 * Draws a Puzzle onto one canvas. Each piece is cut out of the image once
 * (with a bevel and a separate shadow sprite), so a frame is just drawImage calls.
 */
export class PuzzleRenderer {
  readonly camera = new Camera();
  dimmed = false;
  /** Called after a frame when the zoom level changed. */
  onZoom: ((zoom: number) => void) | null = null;
  theme: RendererTheme = matchMedia("(prefers-color-scheme: dark)").matches
    ? {
        table: "rgba(255, 248, 231, 0.07)",
        tableEdge: "rgba(255, 248, 231, 0.16)",
        board: "rgba(255, 248, 231, 0.06)",
        boardEdge: "rgba(246, 196, 69, 0.55)",
        ring: "#F6C445",
        ringTrack: "rgba(255, 248, 231, 0.25)",
      }
    : {
        table: "rgba(255, 253, 247, 0.6)",
        tableEdge: "rgba(40, 72, 216, 0.18)",
        board: "rgba(40, 72, 216, 0.07)",
        boardEdge: "rgba(40, 72, 216, 0.35)",
        ring: "#2848D8",
        ringTrack: "rgba(40, 72, 216, 0.2)",
      };

  private canvas: HTMLCanvasElement;
  private puzzle: Puzzle;
  private image: PuzzleImage;
  private ctx: CanvasRenderingContext2D;
  private pieces: AnyCanvas[] = [];
  private shadows: AnyCanvas[] = [];
  private pad = 0;
  private shadowPad = 0;
  private anims = new Map<number, PieceAnim>();
  private revealStart = 0;
  private frame = 0;
  private dpr = 1;
  private unsub: (() => void) | null = null;
  private fitted = false;
  private lastZoom = 0;
  private reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private camAnim: { from: CamPose; to: CamPose; start: number } | null = null;
  private press: { x: number; y: number; start: number; dur: number } | null = null;

  constructor(canvas: HTMLCanvasElement, puzzle: Puzzle, image: PuzzleImage) {
    this.canvas = canvas;
    this.puzzle = puzzle;
    this.image = image;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.ctx = ctx;
    this.buildSprites();
    this.unsub = puzzle.onChange(() => this.requestRender());
    if (puzzle.completed) this.revealStart = performance.now() - REVEAL_MS;
  }

  get currentPuzzle() {
    return this.puzzle;
  }

  /** Zoom relative to "whole table fits": 1 = fit. */
  get zoom() {
    return this.camera.scale / this.camera.fitScale;
  }

  get zoomRange(): [number, number] {
    return [this.camera.minScale / this.camera.fitScale, this.camera.maxScale / this.camera.fitScale];
  }

  private buildSprites() {
    const p = this.puzzle;
    const base = p.base;
    this.pad = Math.ceil(TAB_REACH * base + 2);
    const blur = Math.max(2, base * 0.05);
    this.shadowPad = Math.ceil(this.pad + blur * 2);
    const line = Math.max(1, base * 0.028);
    this.pieces = [];
    this.shadows = [];

    for (const s of p.shapes) {
      const w = Math.ceil(s.w + this.pad * 2);
      const h = Math.ceil(s.h + this.pad * 2);
      const c = makeCanvas(w, h);
      const ctx = ctxOf(c);
      const path = new Path2D(s.path);
      ctx.translate(this.pad, this.pad);
      ctx.save();
      ctx.clip(path);
      ctx.drawImage(this.image, -s.x, -s.y, p.width, p.height);
      // Bevel: light along the top-left inside edge, shade along the bottom-right.
      ctx.lineWidth = line * 2;
      ctx.translate(line * 0.7, line * 0.7);
      ctx.strokeStyle = "rgba(255,255,255,0.38)";
      ctx.stroke(path);
      ctx.translate(-line * 1.4, -line * 1.4);
      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.stroke(path);
      ctx.restore();
      ctx.lineWidth = Math.max(0.75, line * 0.5);
      ctx.strokeStyle = "rgba(30,25,20,0.35)";
      ctx.stroke(path);
      this.pieces.push(c);

      const sw = Math.ceil(s.w + this.shadowPad * 2);
      const sh = Math.ceil(s.h + this.shadowPad * 2);
      const sc = makeCanvas(sw, sh);
      const sctx = ctxOf(sc);
      // Shadow trick: draw the shape far off-canvas and let only its blurred shadow land here.
      const far = sw + 1000;
      sctx.shadowColor = "rgba(45, 30, 15, 0.5)";
      sctx.shadowBlur = blur;
      sctx.shadowOffsetX = far;
      sctx.translate(this.shadowPad - far, this.shadowPad);
      sctx.fill(path);
      this.shadows.push(sc);
    }
  }

  /** Match the canvas to its CSS size. Refits the view the first time. */
  resize(cssW: number, cssH: number) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.max(1, Math.round(cssW * this.dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * this.dpr));
    const prevW = this.camera.viewW;
    const prevH = this.camera.viewH;
    if (!this.fitted) {
      this.fitView(cssW, cssH);
      this.fitted = true;
    } else {
      // Keep the same board point in the middle of the screen.
      const [cx, cy] = this.camera.toBoard(prevW / 2, prevH / 2);
      const zoom = this.zoom;
      this.camera.fit(this.puzzle.table, cssW, cssH);
      this.camera.scale = this.camera.fitScale * zoom;
      this.camera.ox = cssW / 2 - cx * this.camera.scale;
      this.camera.oy = cssH / 2 - cy * this.camera.scale;
    }
    this.requestRender();
  }

  fitView(cssW = this.camera.viewW, cssH = this.camera.viewH) {
    this.camAnim = null;
    this.camera.fit(this.puzzle.table, cssW, cssH);
    this.requestRender();
  }

  /** Set zoom (1 = fit) around the middle of the view. */
  setZoom(zoom: number) {
    this.camAnim = null;
    const target = zoom * this.camera.fitScale;
    this.camera.zoomAt(this.camera.viewW / 2, this.camera.viewH / 2, target / this.camera.scale);
    this.camera.clampTo(this.puzzle.table);
    this.requestRender();
  }

  /** Animate pieces from their previous pose after a snap or a turn. */
  animateMoves(moves: SnapMove[], kind: "snap" | "turn" = "snap") {
    if (this.reduceMotion) return;
    const now = performance.now();
    const dur = kind === "turn" ? TURN_MS : SNAP_MS;
    for (const m of moves) {
      for (const pid of m.pieces) {
        // Chain onto an animation still running (fast double taps) by starting from where it is now.
        const running = this.anims.get(pid);
        const anim: PieceAnim = { ...m, start: now, dur };
        if (running) {
          const e = 1 - easeOut(Math.min(1, (now - running.start) / running.dur));
          anim.da += running.da * e;
        }
        this.anims.set(pid, anim);
      }
    }
    this.requestRender();
  }

  /** Show the press-and-hold ring at a screen point (CSS px). */
  showPress(x: number, y: number, dur: number) {
    this.press = { x, y, start: performance.now(), dur };
    this.requestRender();
  }

  hidePress() {
    if (!this.press) return;
    this.press = null;
    this.requestRender();
  }

  startReveal() {
    this.revealStart = performance.now() + SNAP_MS;
    this.requestRender();
  }

  /** Smoothly zoom to the finished picture. Insets keep room for UI over the canvas. */
  focusBoard(bottomInset = 0, rightInset = 0) {
    const cam = this.camera;
    const p = this.puzzle;
    const m = p.base * 0.4;
    const vw = Math.max(120, cam.viewW - rightInset);
    const vh = Math.max(120, cam.viewH - bottomInset);
    const scale = Math.min((vw - 32) / (p.width + m * 2), (vh - 32) / (p.height + m * 2));
    const to = { scale, ox: (vw - p.width * scale) / 2, oy: (vh - p.height * scale) / 2 };
    if (this.reduceMotion) {
      Object.assign(cam, to);
      this.requestRender();
      return;
    }
    this.camAnim = { from: { scale: cam.scale, ox: cam.ox, oy: cam.oy }, to, start: performance.now() };
    this.requestRender();
  }

  /** The user took over the view; stop any camera animation. */
  stopCamera() {
    this.camAnim = null;
  }

  private stepCamera(now: number): boolean {
    const a = this.camAnim;
    if (!a) return false;
    const t = Math.min(1, (now - a.start) / 700);
    const e = easeOut(t);
    this.camera.scale = a.from.scale + (a.to.scale - a.from.scale) * e;
    this.camera.ox = a.from.ox + (a.to.ox - a.from.ox) * e;
    this.camera.oy = a.from.oy + (a.to.oy - a.from.oy) * e;
    if (t >= 1) this.camAnim = null;
    return t < 1;
  }

  requestRender() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  destroy() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.unsub?.();
    this.onZoom = null;
    this.pieces = [];
    this.shadows = [];
  }

  private draw() {
    const { ctx, camera, puzzle: p } = this;
    const now = performance.now();
    let animating = this.stepCamera(now);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const k = this.dpr * camera.scale;
    const ex = this.dpr * camera.ox;
    const ey = this.dpr * camera.oy;
    ctx.setTransform(k, 0, 0, k, ex, ey);
    const unit = 1 / camera.scale; // one CSS pixel in board units

    // Table and board outline. No picture on the board: like a real table.
    const t = p.table;
    ctx.fillStyle = this.theme.table;
    ctx.strokeStyle = this.theme.tableEdge;
    ctx.lineWidth = 1.5 * unit;
    roundRect(ctx, t.x, t.y, t.w, t.h, p.base * 0.25);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this.theme.board;
    ctx.fillRect(0, 0, p.width, p.height);
    ctx.setLineDash([6 * unit, 5 * unit]);
    ctx.strokeStyle = this.theme.boardEdge;
    ctx.lineWidth = 1.5 * unit;
    ctx.strokeRect(0, 0, p.width, p.height);
    ctx.setLineDash([]);

    // Visible area in board units, for culling.
    const [vx0, vy0] = camera.toBoard(0, 0);
    const [vx1, vy1] = camera.toBoard(camera.viewW, camera.viewH);

    const dragging = p.draggingGroupId;
    const base = p.base;
    const poses: { pid: number; cx: number; cy: number; a: number }[] = [];
    for (const g of p.drawOrder()) {
      const lifted = g.id === dragging;
      const lift = lifted ? base * 0.05 : 0;
      const so = g.locked ? base * 0.008 : lifted ? base * 0.09 : base * 0.025;
      const ga = p.angleOf(g);
      poses.length = 0;
      for (const pid of g.pieces) {
        const s = p.shapes[pid];
        let [cx, cy] = p.toWorld(g, s.x + s.w / 2, s.y + s.h / 2);
        let a = ga;
        const an = this.anims.get(pid);
        if (an) {
          const tt = (now - an.start) / an.dur;
          if (tt >= 1) this.anims.delete(pid);
          else {
            const e = 1 - easeOut(tt);
            const da = an.da * e;
            const px = an.px1 + (an.px0 - an.px1) * e;
            const py = an.py1 + (an.py0 - an.py1) * e;
            const dx = cx - an.px1;
            const dy = cy - an.py1;
            const c = Math.cos(da);
            const sn = Math.sin(da);
            cx = px + c * dx - sn * dy;
            cy = py + sn * dx + c * dy;
            a += da;
            animating = true;
          }
        }
        const r = Math.hypot(s.w, s.h) / 2 + this.shadowPad;
        if (cx + r < vx0 || cx - r > vx1 || cy + r < vy0 || cy - r > vy1) continue;
        poses.push({ pid, cx, cy: cy - lift, a });
      }
      // Shadows first, so pieces in a group cover each other's inner shadows.
      for (const { pid, cx, cy, a } of poses) {
        const s = p.shapes[pid];
        this.place(k, ex, ey, cx + so * 0.6, cy + so + lift, a);
        ctx.drawImage(this.shadows[pid], -s.w / 2 - this.shadowPad, -s.h / 2 - this.shadowPad);
      }
      for (const { pid, cx, cy, a } of poses) {
        const s = p.shapes[pid];
        this.place(k, ex, ey, cx, cy, a);
        ctx.drawImage(this.pieces[pid], -s.w / 2 - this.pad, -s.h / 2 - this.pad);
      }
    }
    ctx.setTransform(k, 0, 0, k, ex, ey);

    // Finished: fade the clean image in over the seams.
    if (p.completed && this.revealStart) {
      const tt = Math.min(1, Math.max(0, (now - this.revealStart) / REVEAL_MS));
      if (tt > 0) {
        ctx.globalAlpha = easeOut(tt);
        ctx.drawImage(this.image, 0, 0, p.width, p.height);
        ctx.globalAlpha = 1;
      }
      if (tt < 1) animating = true;
    }

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.press) {
      const pr = Math.min(1, (now - this.press.start) / this.press.dur);
      ctx.lineCap = "round";
      ctx.lineWidth = 4;
      ctx.strokeStyle = this.theme.ringTrack;
      ctx.beginPath();
      ctx.arc(this.press.x, this.press.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = this.theme.ring;
      ctx.beginPath();
      ctx.arc(this.press.x, this.press.y, 26, -Math.PI / 2, -Math.PI / 2 + pr * Math.PI * 2);
      ctx.stroke();
      if (pr < 1) animating = true;
    }

    if (this.dimmed) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "rgba(20, 20, 40, 0.35)";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    const zoom = this.zoom;
    if (Math.abs(zoom - this.lastZoom) > 1e-4) {
      this.lastZoom = zoom;
      this.onZoom?.(zoom);
    }

    if (animating) this.requestRender();
  }

  /** Transform so that (0, 0) is a world point (cx, cy), turned by angle a. */
  private place(k: number, ex: number, ey: number, cx: number, cy: number, a: number) {
    const c = Math.cos(a) * k;
    const s = Math.sin(a) * k;
    this.ctx.setTransform(c, s, -s, c, k * cx + ex, k * cy + ey);
  }
}

function roundRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
