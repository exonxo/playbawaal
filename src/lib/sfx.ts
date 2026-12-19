"use client";
/**
 * Tiny synthesized sound effects (Web Audio) — no audio files to license or load.
 *
 * Every sound goes through one graph (docs/design/feel-and-sound.md, "Sound rules"):
 *
 *   voice → group gain (ui | game | signature) → master gain → limiter → speakers
 *
 * - Mute turns the master gain to 0, so nothing can leak past it, and skips new sounds.
 * - The limiter is a seatbelt for stacked sounds, not a volume knob: levels are set so peaks stay low.
 * - Repeating sounds (tick, pop, deal, shuffle) get a small pitch and volume nudge, never the same
 *   variant twice in a row, and at most 4 copies at once.
 * - Nothing plays before the first tap, and a suspended context is resumed when the tab comes back
 *   (sounds asked for while it was asleep are dropped, not saved up to burst out together).
 *
 * The graph works on any BaseAudioContext (`createBus`), so tests can render it offline.
 */
export type Sfx = "tick" | "ding" | "buzz" | "fanfare" | "whoosh" | "pop" | "reveal" | "turn" | "rustle" | "thud" | "shuffle" | "deal";
export type SfxGroup = "ui" | "game" | "signature";

/** Which group each sound belongs to: taps, game events, or the big "you" moments. */
export const SFX_GROUP: Readonly<Record<Sfx, SfxGroup>> = {
  tick: "ui",
  pop: "ui",
  rustle: "ui",
  ding: "game",
  buzz: "game",
  whoosh: "game",
  reveal: "game",
  turn: "game",
  thud: "game",
  shuffle: "game",
  deal: "game",
  fanfare: "signature",
};

/** Sounds that repeat a lot and get a random pitch/volume nudge each time. */
export const VARIED_SFX: readonly Sfx[] = ["tick", "pop", "deal", "shuffle"];
/** Most overlapping copies of one sound. */
export const MAX_VOICES = 4;
/** Pitch variants for repeated sounds: up to about ±6% (one semitone). */
export const PITCH_VARIANTS: readonly number[] = [0.94, 0.97, 1, 1.03, 1.06];
/** Volume nudge for repeated sounds, in dB either way. */
export const VOLUME_JITTER_DB = 2;
/** Mix levels (linear gain). Peaks stay well under full scale even when sounds stack. */
export const LEVELS: Readonly<{ master: number } & Record<SfxGroup, number>> = { master: 0.75, ui: 0.9, game: 1, signature: 0.9 };

/** Rough length of each synthesized sound, for counting overlapping copies. */
const SFX_LEN: Readonly<Record<Sfx, number>> = {
  tick: 0.07,
  ding: 0.4,
  buzz: 0.37,
  fanfare: 1.07,
  whoosh: 0.35,
  pop: 0.1,
  reveal: 0.87,
  turn: 0.34,
  rustle: 0.27,
  thud: 0.14,
  shuffle: 1.1,
  deal: 0.07,
};

interface Voice {
  key: string;
  end: number;
  gain: GainNode;
}

export interface AudioBus {
  ac: BaseAudioContext;
  master: GainNode;
  groups: Record<SfxGroup, GainNode>;
  limiter: DynamicsCompressorNode;
  /** Sounds still ringing (pruned as they end). */
  voices: Voice[];
  /** The last variant played per sound, so the same one never plays twice in a row. */
  lastVariant: Map<string, number>;
  random: () => number;
}

/** Builds the graph on any audio context (live or offline). */
export function createBus(ac: BaseAudioContext, opts: { muted?: boolean; random?: () => number } = {}): AudioBus {
  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 4;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  limiter.connect(ac.destination);
  const master = ac.createGain();
  master.gain.value = opts.muted ? 0 : LEVELS.master;
  master.connect(limiter);
  const group = (g: SfxGroup) => {
    const n = ac.createGain();
    n.gain.value = LEVELS[g];
    n.connect(master);
    return n;
  };
  return { ac, master, limiter, groups: { ui: group("ui"), game: group("game"), signature: group("signature") }, voices: [], lastVariant: new Map(), random: opts.random ?? Math.random };
}

/** Mutes or unmutes a bus at its master gain (ringing sounds fade out within a few ms). */
export function setBusMuted(bus: AudioBus, muted: boolean) {
  const g = bus.master.gain;
  const now = bus.ac.currentTime;
  g.cancelScheduledValues(now);
  g.setTargetAtTime(muted ? 0 : LEVELS.master, now, 0.01);
}

/** How many copies of a sound are still ringing at `at` (defaults to now). */
export function activeVoices(bus: AudioBus, key: string, at = bus.ac.currentTime): number {
  return bus.voices.filter((v) => v.key === key && v.end > at).length;
}

/**
 * Opens a voice (its own gain) on a group for a sound starting at `t` and lasting `len` seconds.
 * At `cap` copies already ringing it returns null, or with `steal` fades the oldest out instead.
 */
export function openVoice(bus: AudioBus, key: string, group: SfxGroup, t: number, len: number, opts: { cap?: number; steal?: boolean; gain?: number } = {}): GainNode | null {
  const { cap = MAX_VOICES, steal = false, gain = 1 } = opts;
  bus.voices = bus.voices.filter((v) => v.end > Math.min(t, bus.ac.currentTime));
  const same = bus.voices.filter((v) => v.key === key && v.end > t);
  if (same.length >= cap) {
    if (!steal) return null;
    const oldest = same[0];
    oldest.gain.gain.cancelScheduledValues(t);
    oldest.gain.gain.setTargetAtTime(0, t, 0.02);
    oldest.end = t;
    bus.voices = bus.voices.filter((v) => v !== oldest);
  }
  const g = bus.ac.createGain();
  g.gain.value = gain;
  g.connect(bus.groups[group]);
  bus.voices.push({ key, end: t + len, gain: g });
  return g;
}

/**
 * Ducking: while a big sound plays, the other groups dip about 12 dB over 0.25 s and come back over 0.4 s.
 */
export function duck(bus: AudioBus, keep: SfxGroup, t: number, hold: number) {
  for (const name of Object.keys(bus.groups) as SfxGroup[]) {
    if (name === keep) continue;
    const g = bus.groups[name].gain;
    const level = LEVELS[name];
    g.cancelScheduledValues(t);
    g.setValueAtTime(level, t);
    g.linearRampToValueAtTime(level * 0.25, t + 0.25);
    g.setValueAtTime(level * 0.25, t + Math.max(0.25, hold));
    g.linearRampToValueAtTime(level, t + Math.max(0.25, hold) + 0.4);
  }
}

/** A nudge for a repeated sound: never the same variant twice in a row. */
export function pickVariant(bus: AudioBus, name: string): { index: number; rate: number; gain: number } {
  const last = bus.lastVariant.get(name);
  const options = PITCH_VARIANTS.map((_, i) => i).filter((i) => i !== last);
  const index = options[Math.min(options.length - 1, Math.floor(bus.random() * options.length))];
  bus.lastVariant.set(name, index);
  const db = (bus.random() * 2 - 1) * VOLUME_JITTER_DB;
  return { index, rate: PITCH_VARIANTS[index], gain: 10 ** (db / 20) };
}

/* ------------------------------------------------------------------ */
/* Live context                                                         */
/* ------------------------------------------------------------------ */

let ctx: AudioContext | null = null;
let live: AudioBus | null = null;
const MUTE_KEY = "bacchaparty-muted";

function wake(ac: AudioContext) {
  if (ac.state !== "running" && ac.state !== "closed") void ac.resume().catch(() => {});
}

function liveBus(): AudioBus | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    live = createBus(ctx, { muted: isMuted() });
    // A phone lock or tab switch can suspend the context: wake it when the page is back.
    const back = () => {
      if (document.visibilityState === "visible" && ctx) wake(ctx);
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
  }
  wake(ctx);
  return live;
}

/**
 * True while the browser lets this page make sound: the context runs, or it is just waking up on
 * a page someone has tapped. A hidden or never-tapped page plays nothing (no backlog to burst out later).
 */
function canSound(ac: BaseAudioContext): boolean {
  if (ac.state === "running") return true;
  if (typeof document !== "undefined" && document.hidden) return false;
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean; hasBeenActive: boolean } }).userActivation;
  return ua ? ua.isActive || ua.hasBeenActive : true;
}

/** The live bus, ready to play into, or null when muted, unsupported or not yet allowed. */
export function readyBus(): AudioBus | null {
  if (isMuted()) return null;
  const bus = liveBus();
  if (!bus || !canSound(bus.ac)) return null;
  return bus;
}

/** Browsers only allow sound after a tap: unlock on the first interaction. */
export function unlockAudioOnFirstTap() {
  if (typeof window === "undefined") return;
  const unlock = () => {
    liveBus();
    window.removeEventListener("pointerdown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { once: true });
}

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(m: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, m ? "1" : "0");
  } catch {}
  if (live) setBusMuted(live, m);
}

/* ------------------------------------------------------------------ */
/* Synthesis                                                            */
/* ------------------------------------------------------------------ */

function tone(ac: BaseAudioContext, out: AudioNode, freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.18, slideTo?: number) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + dur + 0.02);
}

function noise(ac: BaseAudioContext, out: AudioNode, start: number, dur: number, gain = 0.12, rate = 1, random: () => number = Math.random) {
  const buf = ac.createBuffer(1, Math.max(1, Math.floor(ac.sampleRate * dur)), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(800 * rate, start);
  filter.frequency.exponentialRampToValueAtTime(3000 * rate, start + dur);
  const g = ac.createGain();
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(filter).connect(g).connect(out);
  src.start(start);
}

/**
 * Recorded sounds, played when the file is in /public. Until it is (or if it can't load),
 * the synthesized version below plays instead.
 */
const FILES: Partial<Record<Sfx, string>> = {
  shuffle: "/sfx/card-shuffle.mp3",
  deal: "/sfx/card-deal.mp3",
};
const buffers = new Map<string, AudioBuffer | null>();
const loading = new Map<string, Promise<AudioBuffer | null>>();

function loadBuffer(ac: BaseAudioContext, url: string): Promise<AudioBuffer | null> {
  if (buffers.has(url)) return Promise.resolve(buffers.get(url) ?? null);
  let p = loading.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ac.decodeAudioData(b))
      .catch(() => null)
      .then((buf) => {
        buffers.set(url, buf);
        return buf;
      });
    loading.set(url, p);
  }
  return p;
}

/** Starts loading the recorded sounds so the first play isn't late. */
export function preloadSfx(names: Sfx[]) {
  const bus = liveBus();
  if (!bus) return;
  for (const n of names) {
    const url = FILES[n];
    if (url) void loadBuffer(bus.ac, url);
  }
}

/**
 * Plays one sound on a bus at `when` (default: right now). Returns false when it was skipped
 * because enough copies are already ringing.
 */
export function playSfxOn(bus: AudioBus, name: Sfx, when?: number, opts: { files?: boolean } = {}): boolean {
  const ac = bus.ac;
  const t = Math.max(when ?? 0, ac.currentTime + 0.01);
  const v = VARIED_SFX.includes(name) ? pickVariant(bus, name) : { rate: 1, gain: 1 };
  const url = opts.files ? FILES[name] : undefined;
  const cached = url ? buffers.get(url) : undefined;
  const len = cached ? cached.duration / v.rate : SFX_LEN[name] / v.rate;
  const out = openVoice(bus, name, SFX_GROUP[name], t, len, { gain: v.gain });
  if (!out) return false;
  if (cached) {
    const src = ac.createBufferSource();
    src.buffer = cached;
    src.playbackRate.value = v.rate;
    const g = ac.createGain();
    g.gain.value = 0.9;
    src.connect(g).connect(out);
    src.start(t);
    return true;
  }
  if (url && !buffers.has(url)) void loadBuffer(ac, url); // not loaded yet: synth this time, file next time
  synth(ac, out, name, t, v.rate, bus.random);
  return true;
}

export function playSfx(name: Sfx) {
  const bus = readyBus();
  if (!bus) return;
  playSfxOn(bus, name, undefined, { files: true });
}

function synth(ac: BaseAudioContext, out: AudioNode, name: Sfx, t: number, r: number, random: () => number) {
  switch (name) {
    case "tick":
      tone(ac, out, 1200 * r, t, 0.05, "square", 0.06);
      break;
    case "ding":
      tone(ac, out, 880, t, 0.18, "sine", 0.2);
      tone(ac, out, 1320, t + 0.09, 0.3, "sine", 0.18);
      break;
    case "buzz":
      tone(ac, out, 140, t, 0.35, "sawtooth", 0.12);
      tone(ac, out, 147, t, 0.35, "square", 0.06);
      break;
    case "fanfare":
      [523, 659, 784, 1047].forEach((f, i) => tone(ac, out, f, t + i * 0.11, 0.28, "triangle", 0.18));
      tone(ac, out, 1047, t + 0.45, 0.6, "triangle", 0.16);
      break;
    case "whoosh":
      noise(ac, out, t, 0.35, 0.1, 1, random);
      break;
    case "pop":
      tone(ac, out, 600 * r, t, 0.08, "sine", 0.2, 1200 * r);
      break;
    case "reveal":
      tone(ac, out, 220, t, 0.5, "triangle", 0.12, 660);
      tone(ac, out, 880, t + 0.45, 0.4, "sine", 0.16);
      break;
    case "turn":
      tone(ac, out, 660, t, 0.12, "sine", 0.2);
      tone(ac, out, 990, t + 0.12, 0.2, "sine", 0.2);
      break;
    case "rustle":
      // Soft paper sound: two short, quiet bursts of filtered noise.
      noise(ac, out, t, 0.12, 0.035, 1, random);
      noise(ac, out, t + 0.09, 0.16, 0.025, 1, random);
      break;
    case "shuffle":
      // Riffle: quick paper ticks that speed up, then the cards bridging together.
      for (let i = 0; i < 24; i++) noise(ac, out, t + (0.75 * Math.sqrt(i / 24)) / r, 0.025, 0.05, r, random);
      noise(ac, out, t + 0.8 / r, 0.28, 0.04, r, random);
      break;
    case "deal":
      noise(ac, out, t, 0.05, 0.05, r, random);
      tone(ac, out, 900 * r, t, 0.03, "triangle", 0.03, 500 * r);
      break;
    case "thud":
      // A card slapped on the table: a low knock with a short papery burst.
      tone(ac, out, 150, t, 0.12, "sine", 0.26, 70);
      noise(ac, out, t, 0.07, 0.07, 1, random);
      break;
  }
}

export function vibrate(pattern: number | number[]) {
  try {
    if (!isMuted()) navigator.vibrate?.(pattern);
  } catch {}
}
