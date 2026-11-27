import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { CloseIcon, IconButton } from "@plop-ui/react";

interface Props {
  src: string;
  title: string;
  /** The area the window may move around in. */
  bounds: RefObject<HTMLElement | null>;
  onClose: () => void;
}

const MARGIN = 12;

/**
 * A small floating picture of the finished puzzle, like the box lid.
 * Sits in a corner and can be dragged anywhere so it never covers the work.
 */
export function PreviewWindow({ src, title, bounds, onClose }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);

  const clampPos = (x: number, y: number) => {
    const area = bounds.current;
    const box = boxRef.current;
    if (!area || !box) return { x, y };
    const maxX = area.clientWidth - box.offsetWidth - MARGIN;
    const maxY = area.clientHeight - box.offsetHeight - MARGIN;
    return { x: Math.max(MARGIN, Math.min(maxX, x)), y: Math.max(MARGIN, Math.min(maxY, y)) };
  };

  // Start in the top-right corner; stay inside the area when it resizes.
  useLayoutEffect(() => {
    const area = bounds.current;
    const box = boxRef.current;
    if (!area || !box) return;
    const place = () =>
      setPos((p) => (p ? clampPos(p.x, p.y) : clampPos(area.clientWidth - box.offsetWidth - MARGIN, MARGIN)));
    place();
    const ro = new ResizeObserver(place);
    ro.observe(area);
    ro.observe(box);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds]);

  const nudge = (dx: number, dy: number) => setPos((p) => (p ? clampPos(p.x + dx, p.y + dy) : p));

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label="Picture preview"
      className="absolute left-0 top-0 z-20 w-[min(44vw,260px)] touch-none select-none"
      style={{ transform: pos ? `translate(${pos.x}px, ${pos.y}px)` : undefined, visibility: pos ? "visible" : "hidden" }}
    >
      <div className="overflow-hidden rounded-xl border-2 border-[var(--plop-ink)] bg-[var(--plop-sheet)] text-[var(--plop-ink)] shadow-[4px_5px_0_rgba(40,72,216,0.25)]">
        <div className="flex items-center gap-1 pl-3 pr-1">
          <button
            type="button"
            className="flex-1 cursor-grab appearance-none rounded border-0 bg-transparent px-0 py-1.5 text-left font-[inherit] text-sm font-bold text-[var(--plop-ink)] active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--plop-focus)]"
            aria-label="Move picture preview. Drag, or use arrow keys."
            onPointerDown={(e) => {
              if (!pos) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { id: e.pointerId, dx: e.clientX - pos.x, dy: e.clientY - pos.y };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              setPos(clampPos(e.clientX - d.dx, e.clientY - d.dy));
            }}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 48 : 16;
              const keys: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
              const k = keys[e.key];
              if (k) {
                e.preventDefault();
                nudge(k[0], k[1]);
              }
            }}
          >
            Picture
          </button>
          <IconButton icon={<CloseIcon />} label="Hide picture" size="sm" variant="plain" tilt={0} shadow="none" onClick={onClose} />
        </div>
        <img src={src} alt={`The finished picture: ${title}`} className="block w-full" draggable={false} />
      </div>
    </div>
  );
}
