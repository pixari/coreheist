/**
 * Sound, made in the browser with the Web Audio API: short effects and a generative soundtrack, with
 * no files to download and nothing to license. It knows nothing about the game: the client maps game
 * events to the sounds named here (`match/sounds.ts`).
 *
 * Browsers start audio only after a person's gesture, so the context is created on the first tap or
 * key (`unlock`). On an iPhone, Web Audio follows the silent switch.
 */

export type Sound =
  | 'tap' | 'select' | 'preview' | 'step' | 'hit' | 'critical' | 'down' | 'card' | 'scan' | 'whoosh'
  | 'alarm' | 'pickup' | 'turn' | 'enemyTurn' | 'tick' | 'error' | 'mine' | 'win' | 'lose' | 'draw' | 'signal';

/** How tense the soundtrack is: 0 calm, 1 moving, 2 a core is off its pedestal. */
export type Intensity = 0 | 1 | 2;

export interface SoundSettings {
  readonly effects: boolean;
  readonly music: boolean;
}

type AudioCtor = new () => AudioContext;

const EFFECTS_VOLUME = 0.55;
const MUSIC_VOLUME = 0.28;
/** After the bus compressor, before the limiter. */
const OUTPUT_GAIN = 4;

/** D minor, i–VI–III–VII: D minor, B flat, F, C. MIDI notes of each chord. */
const CHORDS: readonly (readonly number[])[] = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]];
const BPM = 96;

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export class Audio {
  #ctx: AudioContext | null = null;
  #effects!: GainNode;
  #music!: GainNode;
  /** Inputs of the two rooms: the effects' and the soundtrack's, each after its own volume. */
  #fxRoom!: AudioNode;
  #musicRoom!: AudioNode;
  #noise!: AudioBuffer;
  #settings: SoundSettings;
  #intensity: Intensity = 0;
  #step = 0;
  #next = 0;
  #timer: number | null = null;
  readonly #make: AudioCtor | undefined;

  constructor(settings: SoundSettings, make: AudioCtor | undefined = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext) {
    this.#settings = settings;
    this.#make = make;
  }

  /** Creates or resumes the audio context; call it from a person's tap or key press. */
  unlock(): void {
    if (!this.#make) return;
    if (!this.#ctx) this.#build(new this.#make());
    const ctx = this.#ctx;
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    this.#syncMusic();
  }

  /** The page went to the background, or came back: nothing plays while it is hidden. */
  setHidden(hidden: boolean): void {
    const ctx = this.#ctx;
    if (!ctx) return;
    if (hidden) void ctx.suspend().catch(() => undefined);
    else if (this.#settings.effects || this.#settings.music) void ctx.resume().catch(() => undefined);
  }

  set settings(s: SoundSettings) {
    this.#settings = s;
    const ctx = this.#ctx;
    if (!ctx) return;
    this.#effects.gain.setTargetAtTime(s.effects ? EFFECTS_VOLUME : 0, ctx.currentTime, 0.05);
    this.#syncMusic();
  }

  /** How tense the soundtrack is; it changes at the next bar. */
  set intensity(i: Intensity) {
    this.#intensity = i;
  }

  /** Plays an effect now, or `delay` seconds from now. */
  play(sound: Sound, delay = 0): void {
    const ctx = this.#ctx;
    if (!ctx || !this.#settings.effects || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.01 + delay;
    SOUNDS[sound](this, t);
  }

  // ---------------------------------------------------------------- building blocks for the recipes

  /** An oscillator note with an attack and an exponential decay, into the effects bus or `out`. */
  tone(t: number, freq: number, len: number, opts: { type?: OscillatorType; gain?: number; to?: number; attack?: number; out?: AudioNode; detune?: number } = {}): void {
    const ctx = this.#ctx as AudioContext;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + len);
    if (opts.detune) o.detune.value = opts.detune;
    const peak = opts.gain ?? 0.3;
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + len);
    o.connect(g).connect(opts.out ?? this.#effects);
    o.start(t);
    o.stop(t + a + len + 0.05);
  }

  /** A burst of filtered noise (steps, hits, hats). */
  noise(t: number, len: number, opts: { gain?: number; freq?: number; q?: number; type?: BiquadFilterType; to?: number; out?: AudioNode } = {}): void {
    const ctx = this.#ctx as AudioContext;
    const src = ctx.createBufferSource();
    src.buffer = this.#noise;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq ?? 1200, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + len);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    // A 2 ms rise: a burst that starts at full volume clicks.
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.3, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(opts.out ?? this.#effects);
    src.start(t, Math.random() * 1.5);
    src.stop(t + len + 0.05);
  }

  /** The effects bus with some room on it. */
  get wet(): AudioNode {
    return this.#fxRoom;
  }

  // ---------------------------------------------------------------- set-up and the soundtrack

  #build(ctx: AudioContext): void {
    this.#ctx = ctx;
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -14;
    master.ratio.value = 4;
    // Make-up gain into a limiter, so the mix sits near other web games (about −20 LUFS) and never clips.
    const makeup = ctx.createGain();
    makeup.gain.value = OUTPUT_GAIN;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    master.connect(makeup).connect(limiter).connect(ctx.destination);
    this.#effects = ctx.createGain();
    this.#effects.gain.value = this.#settings.effects ? EFFECTS_VOLUME : 0;
    this.#effects.connect(master);
    this.#music = ctx.createGain();
    this.#music.gain.value = 0;
    this.#music.connect(master);
    // White noise, two seconds, reused by every noise burst.
    this.#noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.#noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // A small room: a decaying noise impulse, one for each bus so each keeps its own volume.
    const len = Math.floor(ctx.sampleRate * 2.2);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    const room = (bus: GainNode, level: number): AudioNode => {
      const conv = ctx.createConvolver();
      conv.buffer = ir;
      const g = ctx.createGain();
      g.gain.value = level;
      conv.connect(g).connect(bus);
      return conv;
    };
    this.#fxRoom = room(this.#effects, 0.4);
    this.#musicRoom = room(this.#music, 0.5);
  }

  #syncMusic(): void {
    const ctx = this.#ctx;
    if (!ctx) return;
    const on = this.#settings.music;
    this.#music.gain.setTargetAtTime(on ? MUSIC_VOLUME : 0, ctx.currentTime, on ? 1.2 : 0.3);
    if (on && this.#timer === null) {
      this.#next = ctx.currentTime + 0.1;
      this.#timer = window.setInterval(() => this.#schedule(), 60);
    }
    if (!on && this.#timer !== null) {
      // Let the fade finish before the scheduler stops.
      const timer = this.#timer;
      this.#timer = null;
      window.setTimeout(() => clearInterval(timer), 1500);
    }
  }

  /** Schedules the sixteenth notes of the next fraction of a second. */
  #schedule(): void {
    const ctx = this.#ctx;
    if (!ctx || ctx.state !== 'running') return;
    const sixteenth = 60 / BPM / 4;
    while (this.#next < ctx.currentTime + 0.25) {
      this.#note(this.#step, this.#next, sixteenth);
      this.#step = (this.#step + 1) % (16 * 8);
      this.#next += sixteenth;
    }
  }

  /** One sixteenth of the soundtrack: pads every two bars, bass, hats and an arpeggio with the tension. */
  #note(step: number, t: number, sixteenth: number): void {
    const bar = Math.floor(step / 16);
    const inBar = step % 16;
    const chord = CHORDS[Math.floor(bar / 2) % CHORDS.length] as readonly number[];
    const level = this.#intensity;
    const out = this.#music;
    const root = chord[0] as number;
    if (step % 32 === 0) {
      // The pad: detuned saws through a low filter, swelling over two bars.
      const ctx = this.#ctx as AudioContext;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 700 + level * 350;
      f.Q.value = 0.7;
      f.connect(out);
      f.connect(this.#musicRoom);
      for (const n of chord) {
        for (const d of [-8, 8]) this.tone(t, hz(n), sixteenth * 32, { type: 'sawtooth', gain: 0.05, attack: 1.4, detune: d, out: f });
      }
    }
    // Bass: on the beat, on every eighth once things move.
    if (inBar % 4 === 0 || (level >= 1 && inBar % 2 === 0)) {
      this.tone(t, hz(root - 12), sixteenth * 1.8, { type: 'triangle', gain: inBar % 4 === 0 ? 0.32 : 0.18, out });
    }
    if (level >= 1 && inBar % 2 === 1) this.noise(t, 0.04, { type: 'highpass', freq: 7000, gain: 0.05, out });
    if (level >= 2) {
      if (inBar % 4 === 0) this.tone(t, 110, 0.18, { to: 40, gain: 0.45, out });
      if (inBar % 2 === 0) this.noise(t, 0.03, { type: 'highpass', freq: 9000, gain: 0.04, out });
      const arp = [chord[0], chord[1], chord[2], (chord[1] as number) + 12] as number[];
      this.tone(t, hz((arp[inBar % 4] as number) + 12), sixteenth * 0.9, { type: 'square', gain: 0.025, out: this.#musicRoom });
    }
    if (level === 0 && bar % 2 === 1 && (inBar === 6 || inBar === 10)) {
      // A sparse bell, now and then, while nothing is happening.
      this.tone(t, hz((chord[inBar === 6 ? 2 : 1] as number) + 24), 1.6, { gain: 0.05, out: this.#musicRoom });
    }
  }
}

/** The effects, as small recipes on the engine's building blocks. Times are in seconds. */
const SOUNDS: Readonly<Record<Sound, (a: Audio, t: number) => void>> = {
  tap: (a, t) => a.tone(t, 1400, 0.03, { type: 'triangle', gain: 0.12 }),
  select: (a, t) => {
    a.tone(t, 660, 0.06, { type: 'triangle', gain: 0.18 });
    a.tone(t + 0.05, 990, 0.08, { type: 'triangle', gain: 0.14 });
  },
  preview: (a, t) => a.tone(t, 520, 0.08, { type: 'sine', gain: 0.14, to: 780 }),
  step: (a, t) => {
    a.noise(t, 0.06, { freq: 380 + Math.random() * 120, q: 2, gain: 0.35 });
    a.tone(t, 90, 0.05, { gain: 0.18 });
  },
  hit: (a, t) => {
    a.noise(t, 0.16, { freq: 2400, to: 500, q: 0.8, gain: 0.5 });
    a.tone(t, 180, 0.16, { type: 'square', to: 60, gain: 0.22 });
  },
  critical: (a, t) => {
    a.noise(t, 0.22, { freq: 3200, to: 400, q: 0.8, gain: 0.55 });
    a.tone(t, 240, 0.2, { type: 'sawtooth', to: 50, gain: 0.25 });
    a.tone(t + 0.02, 1800, 0.12, { gain: 0.1, out: a.wet });
  },
  down: (a, t) => {
    a.tone(t, 300, 0.6, { type: 'sawtooth', to: 40, gain: 0.22 });
    a.noise(t, 0.5, { freq: 800, to: 120, gain: 0.3, out: a.wet });
  },
  card: (a, t) => {
    a.noise(t, 0.12, { type: 'highpass', freq: 2000, to: 6000, gain: 0.18 });
    a.tone(t + 0.04, 880, 0.18, { type: 'triangle', gain: 0.12, out: a.wet });
    a.tone(t + 0.08, 1320, 0.22, { type: 'triangle', gain: 0.1, out: a.wet });
  },
  scan: (a, t) => {
    a.tone(t, 400, 0.5, { to: 1600, gain: 0.12, out: a.wet });
    a.tone(t + 0.25, 1600, 0.4, { gain: 0.06, out: a.wet });
  },
  whoosh: (a, t) => a.noise(t, 0.3, { freq: 400, to: 3000, q: 0.7, gain: 0.25 }),
  alarm: (a, t) => {
    for (let i = 0; i < 3; i++) {
      a.tone(t + i * 0.22, 880, 0.12, { type: 'square', gain: 0.1 });
      a.tone(t + i * 0.22 + 0.11, 660, 0.1, { type: 'square', gain: 0.1 });
    }
  },
  pickup: (a, t) => {
    for (const [i, n] of [74, 78, 81, 86].entries()) a.tone(t + i * 0.06, hz(n), 0.25, { type: 'triangle', gain: 0.14, out: a.wet });
  },
  turn: (a, t) => {
    a.tone(t, hz(62), 0.3, { type: 'triangle', gain: 0.16, out: a.wet });
    a.tone(t + 0.1, hz(69), 0.4, { type: 'triangle', gain: 0.16, out: a.wet });
  },
  enemyTurn: (a, t) => {
    a.tone(t, hz(57), 0.3, { type: 'triangle', gain: 0.12, out: a.wet });
    a.tone(t + 0.1, hz(53), 0.4, { type: 'triangle', gain: 0.12, out: a.wet });
  },
  signal: (a, t) => {
    a.tone(t, hz(76), 0.09, { type: 'sine', gain: 0.12, out: a.wet });
    a.tone(t + 0.08, hz(83), 0.14, { type: 'sine', gain: 0.1, out: a.wet });
  },
  tick: (a, t) => a.tone(t, 2000, 0.02, { type: 'square', gain: 0.06 }),
  error: (a, t) => a.tone(t, 160, 0.14, { type: 'square', gain: 0.12, to: 120 }),
  mine: (a, t) => {
    a.tone(t, 120, 0.5, { to: 30, gain: 0.5 });
    a.noise(t, 0.6, { type: 'lowpass', freq: 1200, to: 100, gain: 0.6, out: a.wet });
  },
  win: (a, t) => {
    for (const [i, n] of [62, 66, 69, 74, 78].entries()) a.tone(t + i * 0.12, hz(n), 0.8, { type: 'triangle', gain: 0.16, out: a.wet });
  },
  lose: (a, t) => {
    for (const [i, n] of [62, 60, 57, 50].entries()) a.tone(t + i * 0.18, hz(n), 0.9, { type: 'sawtooth', gain: 0.08, out: a.wet });
  },
  draw: (a, t) => {
    for (const [i, n] of [62, 69, 62].entries()) a.tone(t + i * 0.18, hz(n), 0.6, { type: 'triangle', gain: 0.12, out: a.wet });
  },
};
