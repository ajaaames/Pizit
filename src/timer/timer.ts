export type TimerMode = "none" | "stopwatch" | "countdown";

export interface TimerState {
  mode: TimerMode;
  /** Countdown length. 0 for other modes. */
  durationMs: number;
  /** Time played so far. */
  elapsedMs: number;
  /** Elapsed time when the puzzle was finished, or null. */
  finishedMs: number | null;
}

/**
 * Elapsed time from timestamps, never from counting ticks, so a throttled
 * background tab still reports the right time.
 */
export class GameTimer {
  readonly mode: TimerMode;
  readonly durationMs: number;
  finishedMs: number | null;
  private acc: number;
  private since: number | null = null;

  constructor(state: TimerState) {
    this.mode = state.mode;
    this.durationMs = state.durationMs;
    this.acc = state.elapsedMs;
    this.finishedMs = state.finishedMs;
  }

  get running() {
    return this.since !== null;
  }

  start() {
    if (this.since === null && this.finishedMs === null) this.since = performance.now();
  }

  pause() {
    if (this.since === null) return;
    this.acc += performance.now() - this.since;
    this.since = null;
  }

  finish() {
    this.pause();
    this.finishedMs = this.acc;
  }

  elapsed(): number {
    return this.acc + (this.since === null ? 0 : performance.now() - this.since);
  }

  /** Countdown time left; goes negative in overtime. */
  remaining(): number {
    return this.durationMs - this.elapsed();
  }

  get timeUp(): boolean {
    return this.mode === "countdown" && this.remaining() <= 0;
  }

  /** For countdowns: finished before time ran out. */
  get beatClock(): boolean | null {
    if (this.mode !== "countdown" || this.finishedMs === null) return null;
    return this.finishedMs <= this.durationMs;
  }

  state(): TimerState {
    return { mode: this.mode, durationMs: this.durationMs, elapsedMs: this.elapsed(), finishedMs: this.finishedMs };
  }
}

export function formatTime(ms: number): string {
  const neg = ms < 0;
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const body = `${h > 0 ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
  return neg ? `+${body}` : body;
}
