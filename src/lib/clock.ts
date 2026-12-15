import { Store } from './store';
import { osStore, showBanner } from './os';

/** Stopwatch and timer of the Uhr app; kept outside the component so they keep running in the background. */

export interface ClockState {
  /** Stopwatch: accumulated ms before the current run, start of the current run, lap split times. */
  swElapsed: number;
  swStartedAt: number | null;
  laps: number[];
  /** Timer: chosen duration, remaining ms when paused, end time while running. */
  timerDuration: number;
  timerRemaining: number;
  timerEndsAt: number | null;
  timerRinging: boolean;
}

export const clockStore = new Store<ClockState>({
  swElapsed: 0,
  swStartedAt: null,
  laps: [],
  timerDuration: 5 * 60_000,
  timerRemaining: 5 * 60_000,
  timerEndsAt: null,
  timerRinging: false
});

export const stopwatchTime = (s: ClockState, now: number) => s.swElapsed + (s.swStartedAt ? now - s.swStartedAt : 0);

export const stopwatch = {
  toggle() {
    const s = clockStore.get();
    if (s.swStartedAt) clockStore.set({ swElapsed: stopwatchTime(s, Date.now()), swStartedAt: null });
    else clockStore.set({ swStartedAt: Date.now() });
  },
  lapOrReset() {
    const s = clockStore.get();
    if (s.swStartedAt) clockStore.set({ laps: [stopwatchTime(s, Date.now()), ...s.laps] });
    else clockStore.set({ swElapsed: 0, laps: [] });
  }
};

let timerHandle: number | null = null;
let ringHandle: number | null = null;
let audio: AudioContext | null = null;

function beep() {
  audio ??= new AudioContext();
  const ctx = audio;
  void ctx.resume();
  [0, 0.18, 0.36].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + offset;
    osc.type = 'triangle';
    osc.frequency.value = 1320;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.25, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  });
}

function ring() {
  clockStore.set({ timerEndsAt: null, timerRemaining: clockStore.get().timerDuration, timerRinging: true });
  if (osStore.get().foreground !== 'clock') showBanner({ app: 'clock', title: 'Timer', body: 'Der Timer ist abgelaufen.', route: 'timer' });
  beep();
  let count = 0;
  ringHandle = window.setInterval(() => {
    if (++count >= 4) timer.dismiss();
    else beep();
  }, 1200);
}

function watch() {
  if (timerHandle !== null) window.clearInterval(timerHandle);
  timerHandle = window.setInterval(() => {
    const { timerEndsAt } = clockStore.get();
    if (timerEndsAt === null) {
      window.clearInterval(timerHandle!);
      timerHandle = null;
    } else if (Date.now() >= timerEndsAt) {
      window.clearInterval(timerHandle!);
      timerHandle = null;
      ring();
    }
  }, 250);
}

export const timerRemaining = (s: ClockState, now: number) => (s.timerEndsAt ? Math.max(0, s.timerEndsAt - now) : s.timerRemaining);

export const timer = {
  setDuration(ms: number) {
    clockStore.set({ timerDuration: ms, timerRemaining: ms, timerEndsAt: null });
  },
  start() {
    const s = clockStore.get();
    if (s.timerEndsAt || s.timerRemaining <= 0) return;
    // Unlock audio during the user gesture so the alarm can play later.
    audio ??= new AudioContext();
    void audio.resume();
    clockStore.set({ timerEndsAt: Date.now() + s.timerRemaining, timerRinging: false });
    watch();
  },
  pause() {
    const s = clockStore.get();
    if (!s.timerEndsAt) return;
    clockStore.set({ timerRemaining: Math.max(0, s.timerEndsAt - Date.now()), timerEndsAt: null });
  },
  cancel() {
    clockStore.set({ timerEndsAt: null, timerRemaining: clockStore.get().timerDuration });
  },
  dismiss() {
    if (ringHandle !== null) window.clearInterval(ringHandle);
    ringHandle = null;
    clockStore.set({ timerRinging: false });
  }
};
