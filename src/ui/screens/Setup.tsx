import { useEffect, useMemo, useState } from "react";
import { Button, Callout, Heading, IconButton, NumberStepper, Radio, RadioGroup, Sheet, Slider } from "@plop-ui/react";
import { createGame, piecesFor } from "../../game";
import { gridFor, MAX_PIECES } from "../../engine/grid";
import { clearGame } from "../../storage/db";
import { ASPECTS, DIFFICULTIES, rotationFor, rotationLabel, useApp, type AspectKey, type Difficulty } from "../../store";
import type { TimerMode } from "../../timer/timer";
import { cropFrom, type CropView } from "../../image/image";
import { CropEditor } from "../components/CropEditor";
import { BackIcon } from "../icons";

export function Setup() {
  const picked = useApp((s) => s.picked);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const startGame = useApp((s) => s.startGame);
  const goHome = useApp((s) => s.goHome);
  const [view, setView] = useState<CropView>(() => ({ zoom: 1, cx: (picked?.width ?? 0) / 2, cy: (picked?.height ?? 0) / 2 }));
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aspect = ASPECTS[settings.aspect].value;
  const crop = useMemo(() => (picked ? cropFrom(picked.width, picked.height, aspect, view) : null), [picked, aspect, view]);
  const grid = crop ? gridFor(piecesFor(settings), crop.w / crop.h) : { cols: 4, rows: 4 };

  useEffect(() => {
    if (!picked) goHome();
  }, [picked, goHome]);

  if (!picked || !crop) return null;

  const start = async () => {
    setStarting(true);
    setError(null);
    try {
      const game = await createGame(picked, crop, settings);
      await clearGame();
      startGame(game);
    } catch {
      setError("Couldn't cut the puzzle from that image. Try another picture.");
      setStarting(false);
    }
  };

  const zoomBy = (factor: number) => {
    const c = crop;
    setView((v) => ({ zoom: Math.min(4, Math.max(1, v.zoom * factor)), cx: c.x + c.w / 2, cy: c.y + c.h / 2 }));
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-16 pt-6 sm:px-8">
      <div className="flex items-center gap-3">
        <IconButton icon={<BackIcon />} label="Back to pictures" size="sm" variant="plain" onClick={goHome} />
        <Heading level={2} scribble={false} writeOn={false}>
          Set up your puzzle
        </Heading>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="flex flex-col gap-4" aria-label="Crop">
          <CropEditor
            image={picked.source}
            width={picked.width}
            height={picked.height}
            crop={crop}
            cols={grid.cols}
            rows={grid.rows}
            onMove={(cx, cy) => setView((v) => ({ ...v, cx, cy }))}
            onZoom={zoomBy}
          />
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <RadioGroup
              legend="Shape"
              value={settings.aspect}
              vertical={false}
              onValueChange={(v) => {
                setSettings({ aspect: v as AspectKey });
                setView({ zoom: 1, cx: picked.width / 2, cy: picked.height / 2 });
              }}
            >
              {(Object.keys(ASPECTS) as AspectKey[]).map((k) => (
                <Radio key={k} value={k}>
                  {ASPECTS[k].label}
                </Radio>
              ))}
            </RadioGroup>
          </div>
          <Slider
            label="Zoom"
            min={1}
            max={4}
            step={0.05}
            value={view.zoom}
            showValue
            formatValue={(v) => `${v.toFixed(1)}×`}
            onValueChange={(z) => setView((v) => ({ ...v, zoom: z, cx: crop.x + crop.w / 2, cy: crop.y + crop.h / 2 }))}
          />
        </section>

        <Sheet tape="periwinkle" tilt={0.5} className="flex flex-col gap-6 p-6">
          <RadioGroup legend="Difficulty" value={settings.difficulty} onValueChange={(v) => setSettings({ difficulty: v as Difficulty })}>
            {(Object.keys(DIFFICULTIES) as (keyof typeof DIFFICULTIES)[]).map((k) => (
              <Radio key={k} value={k}>
                {DIFFICULTIES[k].label} · about {DIFFICULTIES[k].pieces} pieces
              </Radio>
            ))}
            <Radio value="custom">Custom</Radio>
          </RadioGroup>
          {settings.difficulty === "custom" && (
            <Slider
              label="Pieces"
              min={9}
              max={MAX_PIECES}
              step={1}
              value={settings.customPieces}
              showValue
              onValueChange={(n) => setSettings({ customPieces: n })}
            />
          )}
          <div className="flex flex-col gap-1">
            <p className="m-0 font-semibold">
              {grid.cols} × {grid.rows} = {grid.cols * grid.rows} pieces, {rotationLabel(rotationFor(settings.difficulty))}
            </p>
            <p className="m-0 text-sm">Tap a piece to turn it a quarter turn clockwise. Press and hold to move it.</p>
          </div>

          <RadioGroup legend="Timer" value={settings.timerMode} onValueChange={(v) => setSettings({ timerMode: v as TimerMode })}>
            <Radio value="none">No timer</Radio>
            <Radio value="stopwatch">Stopwatch</Radio>
            <Radio value="countdown">Countdown</Radio>
          </RadioGroup>
          {settings.timerMode === "countdown" && (
            <NumberStepper
              label="Minutes"
              min={1}
              max={240}
              value={settings.countdownMin}
              onValueChange={(n) => setSettings({ countdownMin: n })}
            />
          )}

          {error && (
            <Callout tone="error" title="Oops" role="alert">
              {error}
            </Callout>
          )}

          <div className="pt-8">
            <Button size="lg" buddy loading={starting} loadingLabel="Cutting pieces" onClick={start} className="w-full">
              Start puzzle
            </Button>
          </div>
        </Sheet>
      </div>
    </main>
  );
}
