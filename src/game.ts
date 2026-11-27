import { gridFor } from "./engine/grid";
import { Puzzle } from "./engine/puzzle";
import { randomSeed } from "./engine/rng";
import { bitmapFromBlob, makeWorkingImage, type Crop } from "./image/image";
import type { SaveRecord } from "./storage/db";
import { DIFFICULTIES, rotationFor, type Game, type PickedImage, type SetupSettings } from "./store";
import { GameTimer } from "./timer/timer";

export function piecesFor(settings: SetupSettings): number {
  return settings.difficulty === "custom" ? settings.customPieces : DIFFICULTIES[settings.difficulty].pieces;
}

/** Width / height of the play area, used to shape the table that holds loose pieces. */
export function viewAspect(): number {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight - 64);
  return w / h;
}

export async function createGame(picked: PickedImage, crop: Crop, settings: SetupSettings): Promise<Game> {
  const work = await makeWorkingImage(picked.source, crop);
  const { cols, rows } = gridFor(piecesFor(settings), work.width / work.height);
  const puzzle = new Puzzle({
    cols,
    rows,
    width: work.width,
    height: work.height,
    seed: randomSeed(),
    rotationStep: rotationFor(settings.difficulty),
    tableAspect: viewAspect(),
  });
  const timer = new GameTimer({
    mode: settings.timerMode,
    durationMs: settings.timerMode === "countdown" ? settings.countdownMin * 60_000 : 0,
    elapsedMs: 0,
    finishedMs: null,
  });
  return { puzzle, image: work.bitmap, blob: work.blob, timer, title: picked.title, createdAt: Date.now() };
}

export async function restoreGame(rec: SaveRecord): Promise<Game> {
  const image = await bitmapFromBlob(rec.image);
  const puzzle = Puzzle.restore(rec.puzzle);
  puzzle.matchTableAspect(viewAspect());
  const timer = new GameTimer(rec.timer);
  return { puzzle, image, blob: rec.image, timer, title: rec.title, createdAt: rec.createdAt };
}

export function toSaveRecord(game: Game): SaveRecord {
  return {
    id: "current",
    title: game.title,
    image: game.blob,
    imageW: game.puzzle.width,
    imageH: game.puzzle.height,
    puzzle: game.puzzle.snapshot(),
    timer: game.timer.state(),
    createdAt: game.createdAt,
    updatedAt: Date.now(),
  };
}

/** Same image and grid, freshly cut and scattered. */
export function restartGame(game: Game): Game {
  const old = game.puzzle;
  const puzzle = new Puzzle({
    cols: old.cols,
    rows: old.rows,
    width: old.width,
    height: old.height,
    seed: randomSeed(),
    rotationStep: old.rotationStep,
    tableAspect: viewAspect(),
  });
  const timer = new GameTimer({ mode: game.timer.mode, durationMs: game.timer.durationMs, elapsedMs: 0, finishedMs: null });
  return { ...game, puzzle, timer, createdAt: Date.now() };
}
