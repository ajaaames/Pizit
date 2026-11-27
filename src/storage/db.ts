import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { PuzzleSnapshot } from "../engine/puzzle";
import type { TimerState } from "../timer/timer";

/** One unfinished puzzle, kept in this browser only. */
export interface SaveRecord {
  id: "current";
  title: string;
  image: Blob;
  imageW: number;
  imageH: number;
  puzzle: PuzzleSnapshot;
  timer: TimerState;
  createdAt: number;
  updatedAt: number;
}

interface JigsawDB extends DBSchema {
  saves: { key: string; value: SaveRecord };
}

let dbPromise: Promise<IDBPDatabase<JigsawDB>> | null = null;

function db() {
  dbPromise ??= openDB<JigsawDB>("pizit", 1, {
    upgrade(d) {
      d.createObjectStore("saves", { keyPath: "id" });
    },
  });
  return dbPromise;
}

export async function saveGame(record: SaveRecord): Promise<boolean> {
  try {
    await (await db()).put("saves", record);
    return true;
  } catch (e) {
    console.warn("Could not save puzzle", e);
    return false;
  }
}

export async function loadGame(): Promise<SaveRecord | null> {
  try {
    return (await (await db()).get("saves", "current")) ?? null;
  } catch (e) {
    console.warn("Could not load saved puzzle", e);
    return null;
  }
}

export async function clearGame(): Promise<void> {
  try {
    await (await db()).delete("saves", "current");
  } catch (e) {
    console.warn("Could not clear saved puzzle", e);
  }
}

// Small preferences live in localStorage.
export interface Prefs {
  sound: boolean;
  /** The tap-to-turn / hold-to-move hint has been shown. */
  hintSeen: boolean;
}

const PREFS_KEY = "pizit:prefs";

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { sound: false, hintSeen: false, ...JSON.parse(raw) };
  } catch {
    /* storage blocked */
  }
  return { sound: false, hintSeen: false };
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* storage blocked */
  }
}
