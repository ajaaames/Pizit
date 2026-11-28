import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button, Heading, IconButton, Progress, Sheet, toast, useHaptics, useInkBurst, useSound } from "@plop-ui/react";
import type { DropResult } from "../../engine/puzzle";
import { playComplete, playSuccess } from "../../audio";
import { restartGame, toSaveRecord } from "../../game";
import { attachInput } from "../../render/input";
import { PuzzleRenderer } from "../../render/renderer";
import { clearGame, saveGame } from "../../storage/db";
import { useApp, type Game } from "../../store";
import { formatTime } from "../../timer/timer";
import { PreviewWindow } from "../components/PreviewWindow";
import { Tip } from "../components/Tip";
import { ZoomControl } from "../components/ZoomControl";
import { EyeIcon, HelpIcon, HomeIcon, PauseIcon, PlayIcon, RestartIcon, SoundOffIcon, SoundOnIcon } from "../icons";

interface Stats {
  connected: number;
  total: number;
  groups: number;
}

const statsOf = (g: Game): Stats => ({ connected: g.puzzle.connectedCount, total: g.puzzle.pieceCount, groups: g.puzzle.groupCount });

export function Play() {
  const game = useApp((s) => s.game);
  const goHome = useApp((s) => s.goHome);
  const startGame = useApp((s) => s.startGame);
  const prefs = useApp((s) => s.prefs);
  const setPrefs = useApp((s) => s.setPrefs);
  const playSound = useSound();
  const haptics = useHaptics();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<PuzzleRenderer | null>(null);
  const inputRef = useRef<ReturnType<typeof attachInput> | null>(null);
  const saveTimer = useRef(0);

  const [stats, setStats] = useState<Stats>(() => (game ? statsOf(game) : { connected: 0, total: 0, groups: 0 }));
  const [clock, setClock] = useState(0);
  const [paused, setPaused] = useState(false);
  const [preview, setPreview] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [zoomRange, setZoomRange] = useState<[number, number]>([0.6, 8]);
  const [showDone, setShowDone] = useState(() => !!game?.puzzle.completed);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [help, setHelp] = useState(false);
  const timeUpShown = useRef(false);
  const burst = useInkBurst();
  const burstRef = useRef(burst);
  useLayoutEffect(() => {
    burstRef.current = burst;
  });
  // Confetti from the card when it first appears.
  const celebrate = useCallback((el: HTMLDivElement | null) => {
    if (el) burstRef.current(el, undefined, 40, "confetti");
  }, []);

  // Keep feedback callbacks fresh without re-creating the renderer.
  const fx = useRef({ playSound, haptics });
  useLayoutEffect(() => {
    fx.current = { playSound, haptics };
  });

  const persist = useCallback(() => {
    const g = useApp.getState().game;
    if (!g || g.puzzle.completed) return;
    void saveGame(toSaveRecord(g));
  }, []);

  const schedulePersist = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(persist, 600);
  }, [persist]);

  useEffect(() => {
    if (!game) goHome();
  }, [game, goHome]);

  // Image preview URL.
  useEffect(() => {
    if (!game) return;
    const url = URL.createObjectURL(game.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [game]);

  // First puzzle ever: explain tap-to-turn and hold-to-move once.
  useEffect(() => {
    if (!game || game.puzzle.completed || useApp.getState().prefs.hintSeen) return;
    const id = window.setTimeout(() => {
      const turns = game.puzzle.rotationStep !== 0;
      toast(turns ? "Tap a piece to turn it a quarter turn clockwise. Press and hold to pick it up and move it." : "Press and hold a piece to pick it up and move it.", {
        buddy: true,
        duration: 8000,
      });
      useApp.getState().setPrefs({ hintSeen: true });
    }, 600);
    return () => window.clearTimeout(id);
  }, [game]);

  // Renderer, input and resize handling. Rebuilt when the game changes (new puzzle or restart).
  useEffect(() => {
    if (!game || !canvasRef.current || !wrapRef.current) return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const renderer = new PuzzleRenderer(canvas, game.puzzle, game.image);
    rendererRef.current = renderer;
    renderer.onZoom = (z) => {
      setZoom(z);
      setZoomRange(renderer.zoomRange);
    };
    if (import.meta.env.DEV) (window as unknown as { __puzzle: unknown }).__puzzle = { renderer, game };

    const ro = new ResizeObserver(() => renderer.resize(wrap.clientWidth, wrap.clientHeight));
    ro.observe(wrap);
    renderer.resize(wrap.clientWidth, wrap.clientHeight);

    let statsFrame = 0;
    const unsub = game.puzzle.onChange(() => {
      if (statsFrame) return;
      statsFrame = requestAnimationFrame(() => {
        statsFrame = 0;
        setStats(statsOf(game));
      });
    });

    const afterMove = (r: DropResult) => {
      if (r.completed) playComplete();
      else if (r.connected || r.locked) playSuccess();
      if (r.connected || r.locked) fx.current.haptics.tap();
      if (r.completed) {
        game.timer.finish();
        renderer.startReveal();
        const wide = wrap.clientWidth >= 900;
        renderer.focusBoard(wide ? 0 : 300, wide ? 400 : 0);
        fx.current.haptics.success();
        setPreview(false);
        void clearGame();
        window.setTimeout(() => setShowDone(true), 1200);
      } else {
        schedulePersist();
      }
    };

    const input = attachInput(canvas, renderer, {
      onPickUp: () => {
        fx.current.playSound("down");
        fx.current.haptics.tap();
      },
      onDrop: afterMove,
      onRotate: afterMove,
    });
    inputRef.current = input;

    if (!game.puzzle.completed) game.timer.start();

    return () => {
      persist();
      input.detach();
      unsub();
      if (statsFrame) cancelAnimationFrame(statsFrame);
      ro.disconnect();
      renderer.destroy();
      rendererRef.current = null;
      inputRef.current = null;
      game.timer.pause();
    };
  }, [game, persist, schedulePersist]);

  // Clock display and countdown warning. Time itself comes from timestamps.
  useEffect(() => {
    if (!game || game.timer.mode === "none") return;
    timeUpShown.current = game.timer.timeUp;
    const id = window.setInterval(() => {
      const t = game.timer;
      setClock(t.mode === "countdown" ? t.remaining() : t.elapsed());
      if (t.timeUp && !timeUpShown.current && !game.puzzle.completed) {
        timeUpShown.current = true;
        toast("Time's up! Keep going, the puzzle is still yours to finish.", { buddy: true, duration: 6000 });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [game]);

  // Save when leaving the tab or closing the page; save every 15 s as a backstop.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", persist);
    const id = window.setInterval(persist, 15_000);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", persist);
      window.clearInterval(id);
    };
  }, [persist]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !game) return;
    // The clock stops and the table dims while the pause card or the how-to-play card is open.
    const halted = paused || help;
    r.dimmed = halted;
    r.requestRender();
    inputRef.current?.setEnabled(!halted);
    if (halted) game.timer.pause();
    else if (!game.puzzle.completed) game.timer.start();
  }, [paused, help, game]);

  // Escape closes the topmost overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmRestart) setConfirmRestart(false);
      else if (help) setHelp(false);
      else if (paused) setPaused(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmRestart, help, paused]);

  if (!game) return null;

  const doRestart = () => {
    setConfirmRestart(false);
    setShowDone(false);
    setPaused(false);
    const next = restartGame(game);
    startGame(next);
    setStats(statsOf(next));
    void saveGame(toSaveRecord(next));
  };

  const leave = () => {
    persist();
    goHome();
  };

  const done = game.puzzle.completed;
  const t = game.timer;
  const timeLabel =
    t.mode === "none"
      ? null
      : formatTime(
          done && t.finishedMs !== null
            ? t.mode === "countdown"
              ? t.durationMs - t.finishedMs
              : t.finishedMs
            : clock || (t.mode === "countdown" ? t.remaining() : t.elapsed()),
        );
  const overtime = t.mode === "countdown" && (done ? t.beatClock === false : clock < 0);
  const turns = game.puzzle.rotationStep !== 0;

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="relative z-[25] flex flex-wrap items-start gap-x-2 gap-y-1 sm:flex-nowrap px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] sm:items-center sm:gap-x-3 sm:px-5">
        <Tip text="Back to the home screen. Your progress is saved." place="below" align="start">
          <IconButton icon={<HomeIcon />} label="Back to home (progress is saved)" size="sm" variant="plain" onClick={leave} />
        </Tip>
        <div className="min-w-0 flex-1 pt-px">
          <div className="truncate text-base font-bold leading-tight">{game.title}</div>
          <div className="flex flex-wrap items-center gap-x-3 text-sm leading-snug">
            <span className="whitespace-nowrap opacity-80">
              {stats.connected} / {stats.total}
              <span className="hidden sm:inline" aria-hidden="true"> connected</span>
              <span className="visually-hidden"> pieces connected</span>
            </span>
            {timeLabel && (
              <span
                className={`font-mono text-base font-bold tabular-nums ${overtime ? "text-[var(--plop-tomato)]" : ""}`}
                aria-label={t.mode === "countdown" ? "Time left" : "Time"}
                role="timer"
              >
                {timeLabel}
              </span>
            )}
          </div>
        </div>
        <div className="hidden w-44 shrink-0 md:block">
          <Progress label="Progress" value={stats.connected} max={stats.total} valueText={`${stats.connected} of ${stats.total}`} tone="mint" />
        </div>
        <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto sm:gap-2">
          <Tip text={paused ? "Carry on. The clock starts again." : "Stop the clock and rest the table."} place="below">
            <IconButton
              icon={paused ? <PlayIcon /> : <PauseIcon />}
              label={paused ? "Resume" : "Pause"}
              size="sm"
              variant={paused ? "mustard" : "plain"}
              onClick={() => setPaused((p) => !p)}
              disabled={done}
            />
          </Tip>
          <Tip text={preview ? "Hide the picture window." : "Peek at the finished picture in a window you can move."} place="below">
            <IconButton
              icon={<EyeIcon />}
              label={preview ? "Hide picture" : "Show picture"}
              size="sm"
              variant={preview ? "periwinkle" : "plain"}
              onClick={() => setPreview((p) => !p)}
              aria-pressed={preview}
              disabled={done}
            />
          </Tip>
          <Tip text={prefs.sound ? "Mute all game sounds." : "Play a chime when a piece lands in the right place."} place="below">
            <IconButton
              icon={prefs.sound ? <SoundOnIcon /> : <SoundOffIcon />}
              label={prefs.sound ? "Sound off" : "Sound on"}
              size="sm"
              variant="plain"
              onClick={() => setPrefs({ sound: !prefs.sound })}
              aria-pressed={prefs.sound}
            />
          </Tip>
          <Tip text="How to play: controls and tips." place="below" align="end">
            <IconButton icon={<HelpIcon />} label="How to play" size="sm" variant={help ? "periwinkle" : "plain"} onClick={() => setHelp(true)} aria-haspopup="dialog" />
          </Tip>
          <Tip text="Scatter all the pieces again and reset the timer." place="below" align="end">
            <IconButton icon={<RestartIcon />} label="Restart puzzle" size="sm" variant="plain" onClick={() => setConfirmRestart(true)} />
          </Tip>
        </div>
      </header>

      <div ref={wrapRef} className="relative min-h-0 flex-1" style={{ touchAction: "none" }}>
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block h-full w-full select-none"
          style={{ touchAction: "none", WebkitTouchCallout: "none" }}
          aria-label={`Jigsaw puzzle, ${stats.total} pieces. ${turns ? "Tap a piece to turn it. " : ""}Press and hold a piece to move it. Drag empty space to pan; pinch, scroll or use the zoom slider to zoom.`}
          role="img"
        />

        {!done && (
          <div data-zoom-bar className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] z-10">
            <ZoomControl
              zoom={zoom}
              min={zoomRange[0]}
              max={zoomRange[1]}
              onZoom={(z) => rendererRef.current?.setZoom(z)}
              onFit={() => rendererRef.current?.fitView()}
            />
          </div>
        )}

        {preview && previewUrl && !done && (
          <PreviewWindow src={previewUrl} title={game.title} bounds={wrapRef} onClose={() => setPreview(false)} />
        )}

        {paused && !done && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="pause-title">
            <Sheet tape="mustard" tilt={-0.6} className="flex w-full max-w-sm flex-col items-center gap-3 px-7 pb-7 pt-8 text-center">
              <Heading level={2} scribble={false} writeOn={false} id="pause-title">
                Taking a break
              </Heading>
              <p className="m-0 max-w-[30ch] text-base leading-relaxed text-[var(--plop-ink)]">
                The clock is stopped. Your pieces stay right where you left them.
              </p>
              <div className="mt-3">
                <Button onClick={() => setPaused(false)} iconLeft={<PlayIcon />} autoFocus>
                  Resume
                </Button>
              </div>
            </Sheet>
          </div>
        )}

        {help && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(20,16,40,0.35)] p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-title"
          >
            <Sheet tape="periwinkle" tilt={-0.5} className="flex max-h-full w-full max-w-md flex-col gap-4 overflow-hidden p-6">
              <Heading level={2} scribble={false} writeOn={false} id="help-title">
                How to play
              </Heading>
              <ul className="m-0 flex min-h-0 list-none flex-col gap-3 overflow-y-auto p-0 pr-2 text-[var(--plop-ink)]">
                {turns && (
                  <li>
                    <strong>Tap a piece</strong> to turn it a quarter turn clockwise. Pieces only join when they face the same way.
                  </li>
                )}
                <li>
                  <strong>Press and hold a piece</strong> for a moment, then drag to move it. Drop it near its neighbour and it snaps in.
                </li>
                <li>
                  <strong>Drag empty space</strong> to move around the table.
                </li>
                <li>
                  <strong>Pinch, scroll or use the zoom bar</strong> (bottom right) to get closer or see more.
                </li>
                <li>
                  <strong>Joined pieces move together.</strong> Finish by joining every piece into one picture.
                </li>
                <li>
                  <strong>Stuck?</strong> The eye button shows the finished picture. Hover any button to see what it does.
                </li>
              </ul>
              <p className="m-0 text-sm text-[var(--plop-ink)]">The clock is paused while this card is open.</p>
              <div>
                <Button onClick={() => setHelp(false)} autoFocus>
                  Got it
                </Button>
              </div>
            </Sheet>
          </div>
        )}

        {confirmRestart && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(20,16,40,0.35)] p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="restart-title"
          >
            <Sheet tape="none" className="flex w-full max-w-sm flex-col gap-4 p-6">
              <h2 id="restart-title" className="m-0 text-xl font-bold text-[var(--plop-ink)]">
                Start over?
              </h2>
              <p className="m-0 text-[var(--plop-ink)]">All pieces get re-cut and scattered again, and the timer resets.</p>
              <div className="flex flex-wrap gap-3">
                <Button variant="tomato" onClick={doRestart}>
                  Start over
                </Button>
                <Button variant="plain" onClick={() => setConfirmRestart(false)} autoFocus>
                  Keep going
                </Button>
              </div>
            </Sheet>
          </div>
        )}

        {done && showDone && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-4 min-[900px]:inset-x-auto min-[900px]:right-0 min-[900px]:top-0 min-[900px]:items-center min-[900px]:pr-8">
            <div ref={celebrate} className="pointer-events-auto w-full max-w-sm">
              <Sheet tape="mint" tilt={-0.6} className="flex flex-col gap-4 p-6">
                <Heading level={2} writeOn={false}>
                  You did it!
                </Heading>
                <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 text-[var(--plop-ink)]">
                  <dt>Pieces</dt>
                  <dd className="m-0 font-bold">{game.puzzle.pieceCount}</dd>
                  {t.mode !== "none" && t.finishedMs !== null && (
                    <>
                      <dt>Time</dt>
                      <dd className="m-0 font-bold">{formatTime(t.finishedMs)}</dd>
                    </>
                  )}
                  {t.mode === "countdown" && (
                    <>
                      <dt>Countdown</dt>
                      <dd className="m-0 font-bold">{t.beatClock ? "Beat the clock" : "Finished in overtime"}</dd>
                    </>
                  )}
                </dl>
                <div className="flex flex-wrap gap-3">
                  <Button buddy="peek" buddyMood="congrats" onClick={goHome}>
                    New puzzle
                  </Button>
                  <Button variant="plain" onClick={() => setShowDone(false)}>
                    Admire it
                  </Button>
                </div>
              </Sheet>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
