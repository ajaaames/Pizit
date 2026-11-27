import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Crop, SourceImage } from "../../image/image";

interface Props {
  image: SourceImage;
  width: number;
  height: number;
  crop: Crop;
  cols: number;
  rows: number;
  onMove: (cx: number, cy: number) => void;
  onZoom: (factor: number) => void;
}

/** Shows the photo with a movable crop window and the piece grid inside it. */
export function CropEditor({ image, width, height, crop, cols, rows, onMove, onZoom }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const drag = useRef<{ id: number; x: number; y: number; cx: number; cy: number } | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current!;
    const measure = () => {
      const maxW = el.clientWidth;
      const maxH = Math.max(220, window.innerHeight * 0.58);
      const s = Math.min(maxW / width, maxH / height);
      setBox({ w: Math.floor(width * s), h: Math.floor(height * s) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !box.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = box.w * dpr;
    c.height = box.h * dpr;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, c.width, c.height);
  }, [image, box]);

  const s = box.w / width || 0;
  const cx = crop.x + crop.w / 2;
  const cy = crop.y + crop.h / 2;

  const lines: string[] = [];
  for (let i = 1; i < cols; i++) lines.push(`M${(i / cols) * 100} 0V100`);
  for (let j = 1; j < rows; j++) lines.push(`M0 ${(j / rows) * 100}H100`);

  return (
    <div ref={wrapRef} className="flex w-full justify-center">
      <div
        className="relative overflow-hidden rounded-lg shadow-[4px_5px_0_rgba(40,72,216,0.18)]"
        style={{ width: box.w, height: box.h, touchAction: "none" }}
        onWheel={(e) => onZoom(Math.exp(-e.deltaY * 0.0015))}
      >
        <canvas ref={canvasRef} style={{ width: box.w, height: box.h, display: "block" }} />
        <div
          role="slider"
          aria-label="Crop position. Drag to move, or use arrow keys."
          aria-valuetext={`${Math.round((cx / width) * 100)}% across, ${Math.round((cy / height) * 100)}% down`}
          tabIndex={0}
          className="absolute cursor-move outline-none focus-visible:outline focus-visible:outline-3 focus-visible:outline-[var(--plop-focus)]"
          style={{
            left: crop.x * s,
            top: crop.y * s,
            width: crop.w * s,
            height: crop.h * s,
            boxShadow: "0 0 0 9999px rgba(20, 16, 40, 0.5)",
            border: "2px solid rgba(255,255,255,0.95)",
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, cx, cy };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId || !s) return;
            onMove(d.cx + (e.clientX - d.x) / s, d.cy + (e.clientY - d.y) / s);
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onKeyDown={(e) => {
            const step = Math.max(crop.w, crop.h) * 0.04;
            const moves: Record<string, [number, number]> = {
              ArrowLeft: [-step, 0],
              ArrowRight: [step, 0],
              ArrowUp: [0, -step],
              ArrowDown: [0, step],
            };
            const m = moves[e.key];
            if (m) {
              e.preventDefault();
              onMove(cx + m[0], cy + m[1]);
            }
          }}
        >
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={lines.join("")} stroke="rgba(255,255,255,0.55)" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeDasharray="4 4" fill="none" />
          </svg>
        </div>
      </div>
    </div>
  );
}
