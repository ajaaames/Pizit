import type { Rect } from "./puzzle";

/**
 * Maps board units to screen (CSS) pixels:
 * screenX = boardX * scale + ox, screenY = boardY * scale + oy.
 */
export class Camera {
  scale = 1;
  ox = 0;
  oy = 0;
  fitScale = 1;
  viewW = 1;
  viewH = 1;

  toBoard(sx: number, sy: number): [number, number] {
    return [(sx - this.ox) / this.scale, (sy - this.oy) / this.scale];
  }

  toScreen(bx: number, by: number): [number, number] {
    return [bx * this.scale + this.ox, by * this.scale + this.oy];
  }

  get minScale() {
    return this.fitScale * 0.6;
  }

  get maxScale() {
    return this.fitScale * 8;
  }

  /** Show the whole rect centered in the view. */
  fit(rect: Rect, viewW: number, viewH: number, margin = 12) {
    this.viewW = viewW;
    this.viewH = viewH;
    const s = Math.min((viewW - margin * 2) / rect.w, (viewH - margin * 2) / rect.h);
    this.fitScale = s > 0 ? s : 1;
    this.scale = this.fitScale;
    this.ox = (viewW - rect.w * this.scale) / 2 - rect.x * this.scale;
    this.oy = (viewH - rect.h * this.scale) / 2 - rect.y * this.scale;
  }

  /** Zoom by a factor while keeping the board point under (sx, sy) fixed. */
  zoomAt(sx: number, sy: number, factor: number) {
    const next = Math.min(this.maxScale, Math.max(this.minScale, this.scale * factor));
    const [bx, by] = this.toBoard(sx, sy);
    this.scale = next;
    this.ox = sx - bx * next;
    this.oy = sy - by * next;
  }

  panBy(dx: number, dy: number) {
    this.ox += dx;
    this.oy += dy;
  }

  /** Keep at least a band of the rect visible so the table cannot get lost off screen. */
  clampTo(rect: Rect) {
    const keep = 80;
    const left = rect.x * this.scale + this.ox;
    const right = (rect.x + rect.w) * this.scale + this.ox;
    const top = rect.y * this.scale + this.oy;
    const bottom = (rect.y + rect.h) * this.scale + this.oy;
    if (right < keep) this.ox += keep - right;
    if (left > this.viewW - keep) this.ox -= left - (this.viewW - keep);
    if (bottom < keep) this.oy += keep - bottom;
    if (top > this.viewH - keep) this.oy -= top - (this.viewH - keep);
  }
}
