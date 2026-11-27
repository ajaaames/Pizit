import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatTime, GameTimer } from "./timer";

describe("GameTimer", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts elapsed time from timestamps and stops while paused", () => {
    const t = new GameTimer({ mode: "stopwatch", durationMs: 0, elapsedMs: 0, finishedMs: null });
    t.start();
    vi.advanceTimersByTime(5000);
    expect(t.elapsed()).toBe(5000);
    t.pause();
    vi.advanceTimersByTime(60_000);
    expect(t.elapsed()).toBe(5000);
    t.start();
    vi.advanceTimersByTime(1000);
    expect(t.elapsed()).toBe(6000);
  });

  it("resumes from saved elapsed time", () => {
    const t = new GameTimer({ mode: "stopwatch", durationMs: 0, elapsedMs: 42_000, finishedMs: null });
    t.start();
    vi.advanceTimersByTime(3000);
    expect(t.state().elapsedMs).toBe(45_000);
  });

  it("countdown reaches zero, keeps going into overtime, and records the result", () => {
    const t = new GameTimer({ mode: "countdown", durationMs: 10_000, elapsedMs: 0, finishedMs: null });
    t.start();
    vi.advanceTimersByTime(9000);
    expect(t.timeUp).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(t.timeUp).toBe(true);
    expect(t.remaining()).toBe(-1000);
    t.finish();
    expect(t.beatClock).toBe(false);
  });

  it("countdown finished in time beats the clock", () => {
    const t = new GameTimer({ mode: "countdown", durationMs: 10_000, elapsedMs: 0, finishedMs: null });
    t.start();
    vi.advanceTimersByTime(4000);
    t.finish();
    vi.advanceTimersByTime(10_000);
    expect(t.beatClock).toBe(true);
    expect(t.elapsed()).toBe(4000);
  });
});

describe("formatTime", () => {
  it("formats minutes, hours and overtime", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(65_000)).toBe("1:05");
    expect(formatTime(3_725_000)).toBe("1:02:05");
    expect(formatTime(-5_000)).toBe("+0:05");
  });
});
