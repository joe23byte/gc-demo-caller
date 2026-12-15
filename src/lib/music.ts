import { Store } from './store';

/**
 * Tiny WebAudio sequencer for the Musik app: chiptune tracks synthesized live, so no audio files or
 * licences are needed. Sequences are written as one token per 16th note: a note name ("C5", "F#3"),
 * "-" to hold the previous note or "." for a rest. Drum patterns use "x" / "." per 16th and repeat.
 */

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  emoji: string;
  colors: [string, string];
  bpm: number;
  wave: OscillatorType;
  lead: string;
  bass: string;
  kick?: string;
  snare?: string;
  hat?: string;
  loops: number;
}

export const TRACKS: Track[] = [
  {
    id: 'elise',
    title: 'Für Elise (Warteschleifen-Edition)',
    artist: 'L. v. Beethoven feat. ACD',
    album: 'Ihr Anruf ist uns wichtig',
    emoji: '🎹',
    colors: ['#7f5af0', '#2cb67d'],
    bpm: 100,
    wave: 'triangle',
    lead: `E5 D#5 E5 B4 D5 C5  A4 - - C4 E4 A4  B4 - - E4 G#4 B4  C5 - - E4 E5 D#5
           E5 D#5 E5 B4 D5 C5  A4 - - C4 E4 A4  B4 - - E4 C5 B4   A4 - - - E5 D#5`,
    bass: `. . . . . .  A2 - - - - -  E2 - - - - -  A2 - - - - -
           . . . . . .  A2 - - - - -  E2 - - - - -  A2 - - - - -`,
    hat: '..x...',
    loops: 7
  },
  {
    id: 'groove',
    title: 'Agent Desktop Groove',
    artist: 'ACD & The Queues',
    album: 'Next Available Agent',
    emoji: '🎧',
    colors: ['#ff6b6b', '#ffa94d'],
    bpm: 118,
    wave: 'square',
    lead: `C5 . E5 . G5 . E5 . A5 - G5 . E5 . D5 .  C5 . E5 . G5 . C6 . B5 - G5 . A5 - - .
           F5 . A5 . C6 . A5 . G5 - E5 . C5 . D5 .  E5 . D5 . C5 . D5 . E5 - D5 . C5 - - .`,
    bass: `C3 . C3 . C4 . C3 . A2 . A2 . A3 . A2 .  F2 . F2 . F3 . F2 . G2 . G2 . G3 . G2 .
           F2 . F2 . F3 . F2 . C3 . C3 . C4 . C3 .  G2 . G2 . G3 . G2 . C3 . C3 . C4 . C3 .`,
    kick: 'x...x...x...x...',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    loops: 6
  },
  {
    id: 'sla',
    title: 'SLA-Blues',
    artist: 'Service Level 80/20',
    album: 'Average Handle Time',
    emoji: '🎷',
    colors: ['#1e3a8a', '#06b6d4'],
    bpm: 92,
    wave: 'sawtooth',
    lead: `A4 - C5 . D5 . D#5 E5 - - G5 . E5 . D5 .  C5 - A4 . - - . . G4 . A4 - - - . .
           D5 - F5 . G5 . G#5 A5 - - C6 . A5 . G5 .  E5 - D5 . C5 . A4 - - - - - . . . .`,
    bass: `A2 . C3 . E3 . F#3 . G3 . F#3 . E3 . C3 .  A2 . C3 . E3 . G3 . A3 . G3 . E3 . C3 .
           D3 . F3 . A3 . B3 . C4 . B3 . A3 . F3 .    E3 . G#3 . B3 . D4 . E3 . D3 . B2 . G#2 .`,
    kick: 'x.....x...x.....',
    snare: '....x.......x...',
    hat: 'x.x.x.x.x.x.x.x.',
    loops: 4
  },
  {
    id: 'geduld',
    title: 'Bitte haben Sie noch etwas Geduld',
    artist: 'Ihre Position: 1',
    album: 'Lo-Fi für Warteschlangen',
    emoji: '☕️',
    colors: ['#f59e0b', '#be185d'],
    bpm: 76,
    wave: 'sine',
    lead: `A4 - - - C5 - - - F5 - - - E5 - D5 -  C5 - - - A4 - - - G4 - - - - - - -
           A4 - - - C5 - - - D5 - - - C5 - A4 -  G4 - - - F4 - - - - - - - - - - -`,
    bass: `F2 - - - - - - - C3 - - - - - - -  D3 - - - - - - - C3 - - - - - - -
           A#2 - - - - - - - C3 - - - - - - -  F2 - - - - - - - - - - - - - - -`,
    kick: 'x.......x.x.....',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    loops: 4
  }
];

interface NoteEvent {
  len: number;
  freq: number;
}

interface Compiled {
  steps: number;
  lead: (NoteEvent | null)[];
  bass: (NoteEvent | null)[];
}

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function frequency(token: string): number {
  const m = /^([A-G])(#?)(\d)$/.exec(token);
  if (!m) throw new Error(`Unknown note ${token}`);
  const midi = 12 * (Number(m[3]) + 1) + NOTE_INDEX[m[1]] + (m[2] ? 1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

function parse(sequence: string): (NoteEvent | null)[] {
  const tokens = sequence.trim().split(/\s+/);
  const events: (NoteEvent | null)[] = tokens.map(() => null);
  let last: NoteEvent | null = null;
  tokens.forEach((token, i) => {
    if (token === '-') {
      if (last) last.len++;
      return;
    }
    if (token === '.') {
      last = null;
      return;
    }
    last = { len: 1, freq: frequency(token) };
    events[i] = last;
  });
  return events;
}

const compiled = new Map<string, Compiled>();

function compile(track: Track): Compiled {
  let c = compiled.get(track.id);
  if (!c) {
    const lead = parse(track.lead);
    const bass = parse(track.bass);
    c = { steps: Math.max(lead.length, bass.length), lead, bass };
    compiled.set(track.id, c);
  }
  return c;
}

const stepSeconds = (track: Track) => 60 / track.bpm / 4;

export const trackDuration = (track: Track) => compile(track).steps * track.loops * stepSeconds(track);

const LEAD_GAIN: Record<OscillatorType, number> = { sine: 0.24, triangle: 0.26, square: 0.07, sawtooth: 0.07, custom: 0.1 };

export interface MusicState {
  index: number;
  playing: boolean;
  position: number;
  volume: number;
}

class MusicPlayer {
  readonly store = new Store<MusicState>({ index: 0, playing: false, position: 0, volume: 0.7 });
  private ctx: AudioContext | null = null;
  private output: GainNode | null = null;
  private session: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private startTime = 0;
  private nextStep = 0;
  private lastPublish = 0;

  get track(): Track {
    return TRACKS[this.store.get().index];
  }

  private audio(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.output = this.ctx.createGain();
      this.output.gain.value = this.store.get().volume;
      this.output.connect(this.ctx.destination);
      const length = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.ctx;
  }

  play() {
    if (this.store.get().playing) return;
    const ctx = this.audio();
    void ctx.resume();
    const position = this.store.get().position;
    const step = stepSeconds(this.track);
    this.session = ctx.createGain();
    this.session.connect(this.output!);
    this.startTime = ctx.currentTime + 0.05 - position;
    this.nextStep = Math.ceil(position / step - 1e-6);
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.store.set({ playing: true });
    this.schedule();
  }

  pause() {
    if (!this.store.get().playing) return;
    this.stopSession();
    this.store.set({ playing: false, position: this.currentPosition() });
  }

  toggle() {
    if (this.store.get().playing) this.pause();
    else this.play();
  }

  next() {
    this.select((this.store.get().index + 1) % TRACKS.length);
  }

  previous() {
    if (this.currentPosition() > 3) this.seek(0);
    else this.select((this.store.get().index - 1 + TRACKS.length) % TRACKS.length);
  }

  select(index: number) {
    if (this.store.get().playing) this.stopSession();
    this.store.set({ index, position: 0, playing: false });
    this.play();
  }

  seek(position: number) {
    const wasPlaying = this.store.get().playing;
    if (wasPlaying) this.stopSession();
    this.store.set({ position: Math.max(0, Math.min(position, trackDuration(this.track) - 0.1)), playing: false });
    if (wasPlaying) this.play();
  }

  setVolume(volume: number) {
    this.store.set({ volume });
    if (this.ctx && this.output) this.output.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.02);
  }

  private currentPosition(): number {
    const state = this.store.get();
    if (!state.playing || !this.ctx) return state.position;
    return Math.max(0, this.ctx.currentTime - this.startTime);
  }

  private stopSession() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const session = this.session;
    const ctx = this.ctx;
    this.session = null;
    if (session && ctx) {
      session.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      window.setTimeout(() => session.disconnect(), 150);
    }
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.session) return;
    const track = this.track;
    const song = compile(track);
    const step = stepSeconds(track);
    const total = song.steps * track.loops;
    const horizon = ctx.currentTime + 0.15;
    while (this.nextStep < total && this.startTime + this.nextStep * step < horizon) {
      this.playStep(track, song, this.nextStep % song.steps, this.startTime + this.nextStep * step, step);
      this.nextStep++;
    }
    const position = ctx.currentTime - this.startTime;
    if (position >= total * step) {
      this.next();
      return;
    }
    if (ctx.currentTime - this.lastPublish > 0.25) {
      this.lastPublish = ctx.currentTime;
      this.store.set({ position: Math.max(0, position) });
    }
  }

  private playStep(track: Track, song: Compiled, i: number, time: number, step: number) {
    const lead = song.lead[i];
    const bass = song.bass[i];
    if (lead) this.tone(time, lead.freq, lead.len * step, track.wave, LEAD_GAIN[track.wave]);
    if (bass) this.tone(time, bass.freq, bass.len * step, 'triangle', 0.3);
    const hit = (pattern: string | undefined) => !!pattern && pattern[i % pattern.length] === 'x';
    if (hit(track.kick)) this.kick(time);
    if (hit(track.snare)) this.noiseHit(time, 1800, 0.22, 0.12);
    if (hit(track.hat)) this.noiseHit(time, 7500, 0.07, 0.035);
  }

  private tone(time: number, freq: number, duration: number, wave: OscillatorType, gain: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(gain, time + 0.008);
    env.gain.setTargetAtTime(gain * 0.65, time + 0.02, 0.12);
    env.gain.setTargetAtTime(0, time + duration * 0.92, 0.03);
    osc.connect(env).connect(this.session!);
    osc.start(time);
    osc.stop(time + duration + 0.25);
  }

  private kick(time: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    env.gain.setValueAtTime(0.55, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
    osc.connect(env).connect(this.session!);
    osc.start(time);
    osc.stop(time + 0.3);
  }

  private noiseHit(time: number, cutoff: number, gain: number, decay: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    src.buffer = this.noise;
    filter.type = 'highpass';
    filter.frequency.value = cutoff;
    env.gain.setValueAtTime(gain, time);
    env.gain.exponentialRampToValueAtTime(0.001, time + decay);
    src.connect(filter).connect(env).connect(this.session!);
    src.start(time, Math.random() * 0.5);
    src.stop(time + decay + 0.02);
  }
}

export const music = new MusicPlayer();
