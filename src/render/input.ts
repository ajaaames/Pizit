import type { DropResult } from "../engine/puzzle";
import type { PuzzleRenderer } from "./renderer";

export interface InputCallbacks {
  onPickUp?: () => void;
  onDrop?: (result: DropResult) => void;
  onRotate?: (result: DropResult) => void;
}

type Mode = "none" | "press" | "drag" | "pan" | "pinch";

/** How long to hold a piece before it lifts and can be moved. */
export const HOLD_MS = 320;
/** Wait this long before showing the hold ring, so quick taps don't flash it. */
const RING_DELAY_MS = 90;

/**
 * Pointer handling for the puzzle canvas (mouse, touch, pen):
 * - tap a piece: turn it one step clockwise
 * - press and hold a piece: pick it up, then drag
 * - drag empty space (or move before the hold completes): pan
 * - two pointers: pinch-zoom; mouse wheel: zoom
 */
export function attachInput(canvas: HTMLCanvasElement, renderer: PuzzleRenderer, cb: InputCallbacks) {
  const pointers = new Map<number, { x: number; y: number }>();
  let mode: Mode = "none";
  let active = -1;
  let press: { pid: number; x: number; y: number; type: string } | null = null;
  let ringTimer = 0;
  let holdTimer = 0;
  let pinchDist = 0;
  let pinchMid = { x: 0, y: 0 };
  let enabled = true;

  const local = (e: PointerEvent | WheelEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const pinchState = () => {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const clearPress = () => {
    window.clearTimeout(ringTimer);
    window.clearTimeout(holdTimer);
    renderer.hidePress();
    press = null;
  };

  const finishDrag = () => {
    if (mode !== "drag") return;
    const result = renderer.currentPuzzle.endDrag();
    renderer.animateMoves(result.moves);
    cb.onDrop?.(result);
  };

  const startHold = (pid: number, pos: { x: number; y: number }, type: string) => {
    press = { pid, x: pos.x, y: pos.y, type };
    mode = "press";
    ringTimer = window.setTimeout(() => {
      if (press) renderer.showPress(press.x, press.y, HOLD_MS - RING_DELAY_MS);
    }, RING_DELAY_MS);
    holdTimer = window.setTimeout(() => {
      if (!press || mode !== "press") return;
      const cur = pointers.get(active) ?? press;
      const [bx, by] = renderer.camera.toBoard(cur.x, cur.y);
      const pid = press.pid;
      clearPress();
      if (renderer.currentPuzzle.beginDrag(pid, bx, by)) {
        mode = "drag";
        canvas.style.cursor = "grabbing";
        cb.onPickUp?.();
      } else {
        mode = "pan";
      }
    }, HOLD_MS);
  };

  const onDown = (e: PointerEvent) => {
    if (!enabled || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.preventDefault();
    renderer.stopCamera();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Pointer already gone (or synthetic); input still works without capture.
    }
    const pos = local(e);
    pointers.set(e.pointerId, pos);

    if (pointers.size === 1) {
      active = e.pointerId;
      const [bx, by] = renderer.camera.toBoard(pos.x, pos.y);
      const pid = renderer.currentPuzzle.pieceAt(bx, by);
      if (pid !== null) startHold(pid, pos, e.pointerType);
      else mode = "pan";
    } else if (pointers.size === 2) {
      clearPress();
      finishDrag();
      mode = "pinch";
      const s = pinchState();
      pinchDist = s.dist;
      pinchMid = s.mid;
    }
  };

  const onMove = (e: PointerEvent) => {
    const pos = local(e);
    if (!pointers.has(e.pointerId)) {
      // Hover feedback for mouse and pen.
      if (enabled && e.pointerType !== "touch") {
        const [bx, by] = renderer.camera.toBoard(pos.x, pos.y);
        canvas.style.cursor = renderer.currentPuzzle.pieceAt(bx, by) !== null ? "grab" : "default";
      }
      return;
    }
    const prev = pointers.get(e.pointerId)!;
    pointers.set(e.pointerId, pos);
    const cam = renderer.camera;

    if (mode === "press" && press && e.pointerId === active) {
      const slop = press.type === "mouse" ? 6 : 10;
      if (Math.hypot(pos.x - press.x, pos.y - press.y) > slop) {
        // Moved before the hold finished: it's a pan, not a pick-up.
        const dx = pos.x - press.x;
        const dy = pos.y - press.y;
        clearPress();
        mode = "pan";
        cam.panBy(dx, dy);
        cam.clampTo(renderer.currentPuzzle.table);
        renderer.requestRender();
      }
    } else if (mode === "drag" && e.pointerId === active) {
      const [bx, by] = cam.toBoard(pos.x, pos.y);
      renderer.currentPuzzle.dragTo(bx, by);
    } else if (mode === "pan") {
      cam.panBy(pos.x - prev.x, pos.y - prev.y);
      cam.clampTo(renderer.currentPuzzle.table);
      renderer.requestRender();
    } else if (mode === "pinch" && pointers.size >= 2) {
      const s = pinchState();
      if (pinchDist > 0) cam.zoomAt(s.mid.x, s.mid.y, s.dist / pinchDist);
      cam.panBy(s.mid.x - pinchMid.x, s.mid.y - pinchMid.y);
      cam.clampTo(renderer.currentPuzzle.table);
      pinchDist = s.dist;
      pinchMid = s.mid;
      renderer.requestRender();
    }
  };

  const onUp = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    try {
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }

    if (mode === "press" && press && e.pointerId === active) {
      // Quick tap on a piece: turn it.
      const pid = press.pid;
      clearPress();
      mode = "none";
      if (e.type === "pointerup") {
        const result = renderer.currentPuzzle.rotate(pid);
        if (result.rotated) {
          renderer.animateMoves(result.moves, "turn");
          cb.onRotate?.(result);
        }
      }
    } else if (mode === "drag" && e.pointerId === active) {
      finishDrag();
      canvas.style.cursor = e.pointerType === "touch" ? "default" : "grab";
      mode = pointers.size > 0 ? "pan" : "none";
    } else if (mode === "pinch") {
      mode = pointers.size === 1 ? "pan" : pointers.size === 0 ? "none" : "pinch";
    } else if (pointers.size === 0) {
      mode = "none";
    }
    if (pointers.size === 1) active = [...pointers.keys()][0];
  };

  const onWheel = (e: WheelEvent) => {
    if (!enabled) return;
    e.preventDefault();
    renderer.stopCamera();
    const pos = local(e);
    // ctrlKey is set for trackpad pinch gestures, which send small deltas.
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0015));
    renderer.camera.zoomAt(pos.x, pos.y, factor);
    renderer.camera.clampTo(renderer.currentPuzzle.table);
    renderer.requestRender();
  };

  const onLost = (e: PointerEvent) => onUp(e);
  const noMenu = (e: Event) => e.preventDefault();

  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("lostpointercapture", onLost);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("contextmenu", noMenu);

  return {
    setEnabled(v: boolean) {
      enabled = v;
      if (!v) {
        clearPress();
        finishDrag();
        pointers.clear();
        mode = "none";
        canvas.style.cursor = "default";
      }
    },
    detach() {
      clearPress();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("lostpointercapture", onLost);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", noMenu);
    },
  };
}
