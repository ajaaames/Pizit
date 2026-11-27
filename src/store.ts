import { create } from "zustand";
import type { Puzzle, RotationStep } from "./engine/puzzle";
import type { SourceImage } from "./image/image";
import { loadPrefs, savePrefs, type Prefs } from "./storage/db";
import type { GameTimer, TimerMode } from "./timer/timer";

export type Screen = "home" | "setup" | "play";

export interface PickedImage {
  source: SourceImage;
  width: number;
  height: number;
  title: string;
}

export type AspectKey = "original" | "square" | "landscape" | "portrait";
export type Difficulty = "easy" | "medium" | "hard" | "custom";

export const ASPECTS: Record<AspectKey, { label: string; value: number | null }> = {
  original: { label: "Original", value: null },
  square: { label: "Square", value: 1 },
  landscape: { label: "Landscape 4:3", value: 4 / 3 },
  portrait: { label: "Portrait 3:4", value: 3 / 4 },
};

export const DIFFICULTIES: Record<Exclude<Difficulty, "custom">, { label: string; pieces: number; rotation: RotationStep }> = {
  easy: { label: "Easy", pieces: 16, rotation: 90 },
  medium: { label: "Medium", pieces: 64, rotation: 90 },
  hard: { label: "Hard", pieces: 144, rotation: 90 },
};

/** Custom puzzles turn in quarter steps. */
export const CUSTOM_ROTATION: RotationStep = 90;

export function rotationFor(d: Difficulty): RotationStep {
  return d === "custom" ? CUSTOM_ROTATION : DIFFICULTIES[d].rotation;
}

/** How a rotation step reads in the setup screen. */
export function rotationLabel(step: RotationStep): string {
  return step === 0 ? "pieces start upright" : "pieces start turned on any of 4 sides";
}

export interface SetupSettings {
  aspect: AspectKey;
  difficulty: Difficulty;
  customPieces: number;
  timerMode: TimerMode;
  countdownMin: number;
}

export interface Game {
  puzzle: Puzzle;
  image: ImageBitmap;
  blob: Blob;
  timer: GameTimer;
  title: string;
  createdAt: number;
}

interface AppState {
  screen: Screen;
  picked: PickedImage | null;
  settings: SetupSettings;
  game: Game | null;
  prefs: Prefs;
  pickImage: (img: PickedImage) => void;
  setSettings: (s: Partial<SetupSettings>) => void;
  startGame: (g: Game) => void;
  goHome: () => void;
  goSetup: () => void;
  setPrefs: (p: Partial<Prefs>) => void;
}

export const useApp = create<AppState>((set, get) => ({
  screen: "home",
  picked: null,
  settings: { aspect: "original", difficulty: "easy", customPieces: 36, timerMode: "stopwatch", countdownMin: 10 },
  game: null,
  prefs: loadPrefs(),
  pickImage: (img) => set({ picked: img, screen: "setup" }),
  setSettings: (s) => set({ settings: { ...get().settings, ...s } }),
  startGame: (g) => set({ game: g, screen: "play" }),
  goHome: () => set({ screen: "home", game: null }),
  goSetup: () => set({ screen: "setup" }),
  setPrefs: (p) => {
    const prefs = { ...get().prefs, ...p };
    savePrefs(prefs);
    set({ prefs });
  },
}));
