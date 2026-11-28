import { useApp } from "./store";

/**
 * Small synthesized chimes, so there is no audio file to download or license.
 * PlopUI's own sounds only cover pick-up and drop; this covers "that piece is in the right place".
 */

let ctx: AudioContext | null = null;

const getContext = (): AudioContext | null => {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  return ctx;
};

/** One soft bell note: sine body plus a quiet octave for sparkle, with a fast attack and a smooth fade. */
function note(ac: AudioContext, freq: number, start: number, length: number, volume: number) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  gain.connect(ac.destination);

  for (const [mult, level] of [[1, 1], [2, 0.25]] as const) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * mult, start);
    g.gain.value = level;
    osc.connect(g).connect(gain);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }
}

// Notes of a C major arpeggio (Hz).
const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;
const E6 = 1318.5;

/** "Right place" chime: two quick rising notes. */
const SUCCESS: [number, number][] = [
  [G5, 0],
  [C6, 0.09],
];

/** Finishing the whole picture: a short rising arpeggio. */
const FANFARE: [number, number][] = [
  [C5, 0],
  [E5, 0.1],
  [G5, 0.2],
  [C6, 0.3],
  [E6, 0.42],
];

function play(notes: [number, number][], length: number, volume: number) {
  if (!useApp.getState().prefs.sound) return;
  const ac = getContext();
  if (!ac) return;
  if (ac.state === "suspended") void ac.resume();
  const t0 = ac.currentTime + 0.01;
  for (const [freq, at] of notes) note(ac, freq, t0 + at, length, volume);
}

/** A piece or group landed where it belongs. */
export const playSuccess = () => play(SUCCESS, 0.45, 0.16);

/** The puzzle is finished. */
export const playComplete = () => play(FANFARE, 0.7, 0.18);
