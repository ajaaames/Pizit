import { IconButton, MinusIcon, PlusIcon, Slider } from "@plop-ui/react";
import { FitIcon } from "../icons";
import { Tip } from "./Tip";

interface Props {
  /** Current zoom, 1 = whole table fits. */
  zoom: number;
  min: number;
  max: number;
  onZoom: (zoom: number) => void;
  onFit: () => void;
}

/** Each +/- press changes zoom by this factor. */
const STEP = 1.25;
const TICKS = 200;

// The slider runs on a log scale so every part of the track feels the same.
const toSlider = (z: number, min: number, max: number) => Math.round((Math.log(z / min) / Math.log(max / min)) * TICKS);
const fromSlider = (v: number, min: number, max: number) => min * Math.pow(max / min, v / TICKS);

/** Zoom slider with − / + for exact steps and a button to fit the whole table. */
export function ZoomControl({ zoom, min, max, onZoom, onFit }: Props) {
  const clamp = (z: number) => Math.min(max, Math.max(min, z));
  const pct = Math.round(zoom * 100);
  return (
    <div className="flex items-center gap-0.5 rounded-2xl border-2 px-1 py-1 sm:gap-2 sm:px-2 sm:py-1.5 border-[var(--plop-ink)] bg-[var(--plop-sheet)] text-[var(--plop-ink)] shadow-[3px_4px_0_rgba(40,72,216,0.25)]">
      <Tip text="Zoom out a step">
        <IconButton icon={<MinusIcon />} label="Zoom out" size="sm" variant="plain" tilt={0} onClick={() => onZoom(clamp(zoom / STEP))} disabled={zoom <= min + 1e-3} />
      </Tip>
      <div className="w-[clamp(88px,26vw,180px)]">
        <Slider
          label={<span className="visually-hidden">Zoom</span>}
          min={0}
          max={TICKS}
          step={1}
          value={toSlider(zoom, min, max)}
          formatValue={() => `${pct}%`}
          onValueChange={(v) => onZoom(fromSlider(v, min, max))}
          seed="zoom"
        />
      </div>
      <Tip text="Zoom in a step">
        <IconButton icon={<PlusIcon />} label="Zoom in" size="sm" variant="plain" tilt={0} onClick={() => onZoom(clamp(zoom * STEP))} disabled={zoom >= max - 1e-3} />
      </Tip>
      <span className="hidden min-w-[3.25rem] text-right sm:inline font-mono text-sm font-bold tabular-nums" aria-hidden="true">
        {pct}%
      </span>
      <Tip text="See the whole table at once" align="end">
        <IconButton icon={<FitIcon />} label="Fit table to screen" size="sm" variant="plain" tilt={0} onClick={onFit} />
      </Tip>
    </div>
  );
}
