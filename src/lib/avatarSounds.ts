"use client";
/**
 * Avatar signature sounds: every avatar has its own 2–4 note motif and its own timbre, so a
 * room can hear who just joined. Synthesised (no audio files), see docs/design/feel-and-sound.md.
 *
 * - All motifs use one C major pentatonic scale (C D E G A), so any two played together never clash.
 * - "short" (300–600 ms) is for joins and taps; "win" (≤ 1.6 s) is the motif plus a resolve.
 * - Mood keeps the same motif: sad plays it slower and one scale step lower, nervous slower with
 *   a tremble, happy and win a touch quicker and brighter.
 * - Everything is scheduled on the audio clock and is the same every time for the same avatar.
 *
 * `avatarSoundPlan` is pure (no audio) so tests can check it; `scheduleAvatarSound` renders a plan
 * on any bus (live or offline); `playAvatarSound` is what screens call.
 */
import { duck, openVoice, readyBus, type AudioBus } from "./sfx";

export type AvatarSoundVariant = "short" | "win";
/** Same names as the avatar art moods. */
export type AvatarSoundMood = "idle" | "happy" | "nervous" | "sad" | "win";

/** C major pentatonic, in semitones above C. */
export const PENTATONIC: readonly number[] = [0, 2, 4, 7, 9];
/** Scale degree 0 is middle C (C4). Degree 5 is C5, degree -5 is C3. */
export const ROOT_HZ = 261.6256;
/** Used when an avatar id is unknown (matches the art's fallback). */
export const FALLBACK_SOUND_AVATAR = "star";
export const SHORT_RANGE = { min: 0.3, max: 0.6 } as const;
export const WIN_MAX = 1.6;

export function degreeToSemitone(degree: number): number {
  const octave = Math.floor(degree / 5);
  return octave * 12 + PENTATONIC[((degree % 5) + 5) % 5];
}
export function degreeToHz(degree: number): number {
  return ROOT_HZ * 2 ** (degreeToSemitone(degree) / 12);
}
const NOTE_NAMES = ["C", "D", "E", "G", "A"];
/** "G4", "C5"… for reading motifs in plain words. */
export function degreeName(degree: number): string {
  return `${NOTE_NAMES[((degree % 5) + 5) % 5]}${4 + Math.floor(degree / 5)}`;
}

export interface AvatarTimbre {
  wave: OscillatorType;
  /** Seconds to reach full level. */
  attack: number;
  /** Each note starts this many cents off and slides onto its pitch (negative = from below). */
  bend: number;
  bendTime: number;
  filter?: { type: "lowpass" | "highpass" | "bandpass"; hz: number; q: number };
  /** An extra sine partial (bell, glass, sparkle) at `ratio` × the note. */
  partial?: { ratio: number; gain: number };
  vibrato?: { hz: number; cents: number };
  /** A tiny noise burst at the start (bark, crackle, whoosh, paper fold). */
  noise?: { gain: number; dur: number; hz: number };
  /** Peak level of one note. */
  level: number;
}

export interface MotifNote {
  degree: number;
  /** Start, seconds from the beginning. */
  at: number;
  /** Length including its fade, seconds. */
  dur: number;
}

export interface AvatarMotif {
  id: string;
  character: string;
  notes: MotifNote[];
  timbre: AvatarTimbre;
}

/** Notes `step` seconds apart, each `dur` long except a longer last one. */
function seq(degrees: number[], step: number, dur: number, last: number): MotifNote[] {
  return degrees.map((degree, i) => ({ degree, at: +(i * step).toFixed(3), dur: i === degrees.length - 1 ? last : dur }));
}

const M = (id: string, character: string, notes: MotifNote[], timbre: AvatarTimbre): AvatarMotif => ({ id, character, notes, timbre });

const MOTIFS: Record<string, AvatarMotif> = {
  cat: M("cat", "Sly and curious: three meowing slides", seq([3, 5, 2], 0.12, 0.14, 0.22), { wave: "triangle", attack: 0.02, bend: -300, bendTime: 0.08, filter: { type: "lowpass", hz: 2200, q: 4 }, level: 0.3 }),
  dog: M("dog", "Low and bold: two barks and a proud jump", seq([-5, -5, -2], 0.13, 0.12, 0.2), { wave: "sawtooth", attack: 0.005, bend: 200, bendTime: 0.05, filter: { type: "lowpass", hz: 1100, q: 2 }, noise: { gain: 0.05, dur: 0.04, hz: 600 }, level: 0.26 }),
  bird: M("bird", "High and quick: four chirps", seq([8, 10, 9, 10], 0.075, 0.09, 0.12), { wave: "sine", attack: 0.004, bend: -400, bendTime: 0.03, level: 0.2 }),
  fish: M("fish", "Bubbly: three bloops rising", seq([2, 4, 7], 0.12, 0.1, 0.14), { wave: "sine", attack: 0.006, bend: -700, bendTime: 0.06, level: 0.28 }),
  rabbit: M("rabbit", "Hoppy: bouncing octave jumps", seq([1, 6, 3, 8], 0.1, 0.09, 0.13), { wave: "triangle", attack: 0.004, bend: -150, bendTime: 0.025, level: 0.3 }),
  squirrel: M("squirrel", "Jittery, nutty chatter", seq([6, 7, 6, 8], 0.07, 0.07, 0.12), { wave: "square", attack: 0.003, bend: 0, bendTime: 0, filter: { type: "highpass", hz: 700, q: 1 }, vibrato: { hz: 18, cents: 40 }, level: 0.13 }),
  turtle: M("turtle", "Slow and gentle, takes its time", seq([-1, 0, 2], 0.14, 0.2, 0.18), { wave: "sine", attack: 0.05, bend: 0, bendTime: 0, partial: { ratio: 2, gain: 0.15 }, level: 0.32 }),
  snail: M("snail", "Starts slow, then zooms off", [{ degree: -3, at: 0, dur: 0.18 }, { degree: 0, at: 0.2, dur: 0.1 }, { degree: 7, at: 0.3, dur: 0.16 }], { wave: "triangle", attack: 0.01, bend: -500, bendTime: 0.09, filter: { type: "lowpass", hz: 2600, q: 1 }, level: 0.28 }),
  panda: M("panda", "Round and sweet, a soft wobble", seq([0, 2, 0], 0.13, 0.15, 0.2), { wave: "triangle", attack: 0.015, bend: 0, bendTime: 0, filter: { type: "lowpass", hz: 1400, q: 1 }, vibrato: { hz: 5, cents: 15 }, level: 0.34 }),
  rocket: M("rocket", "Launch: rising fast with a whoosh", seq([0, 3, 5, 8], 0.08, 0.09, 0.18), { wave: "sawtooth", attack: 0.004, bend: -200, bendTime: 0.04, filter: { type: "lowpass", hz: 2400, q: 3 }, noise: { gain: 0.06, dur: 0.3, hz: 1500 }, level: 0.2 }),
  flower: M("flower", "Soft and pretty, a little bloom", seq([7, 4, 5], 0.12, 0.18, 0.22), { wave: "sine", attack: 0.02, bend: 0, bendTime: 0, partial: { ratio: 3, gain: 0.18 }, level: 0.26 }),
  sun: M("sun", "Bright, warm sunrise arpeggio", seq([5, 7, 8], 0.1, 0.14, 0.24), { wave: "triangle", attack: 0.008, bend: 0, bendTime: 0, partial: { ratio: 2, gain: 0.3 }, level: 0.28 }),
  moon: M("moon", "Dreamy lullaby, drifting down", seq([4, 2, -1], 0.14, 0.2, 0.18), { wave: "sine", attack: 0.06, bend: 0, bendTime: 0, partial: { ratio: 2, gain: 0.1 }, vibrato: { hz: 4.5, cents: 12 }, level: 0.32 }),
  star: M("star", "Sparkly high pings", seq([9, 7, 10], 0.1, 0.14, 0.22), { wave: "sine", attack: 0.002, bend: 0, bendTime: 0, partial: { ratio: 4, gain: 0.2 }, level: 0.22 }),
  flame: M("flame", "Crackly and fiery", seq([3, 6, 4], 0.09, 0.11, 0.2), { wave: "sawtooth", attack: 0.004, bend: 100, bendTime: 0.03, filter: { type: "bandpass", hz: 1600, q: 1.2 }, noise: { gain: 0.07, dur: 0.12, hz: 4000 }, level: 0.28 }),
  gem: M("gem", "Glassy shimmer", seq([7, 9, 7, 10], 0.08, 0.12, 0.2), { wave: "sine", attack: 0.003, bend: 0, bendTime: 0, partial: { ratio: 3, gain: 0.3 }, vibrato: { hz: 7, cents: 6 }, level: 0.2 }),
  feather: M("feather", "Light and giggly trill", seq([7, 6, 7, 8], 0.065, 0.08, 0.13), { wave: "triangle", attack: 0.006, bend: 0, bendTime: 0, filter: { type: "highpass", hz: 900, q: 0.8 }, vibrato: { hz: 9, cents: 30 }, level: 0.3 }),
  origami: M("origami", "Paper boat bugle: ahoy!", seq([-2, 0, 3], 0.12, 0.14, 0.22), { wave: "square", attack: 0.012, bend: -80, bendTime: 0.04, filter: { type: "lowpass", hz: 1300, q: 1.5 }, noise: { gain: 0.04, dur: 0.03, hz: 3000 }, level: 0.14 }),
};

/** Avatar ids that have a signature sound. */
export const AVATAR_SOUND_IDS: readonly string[] = Object.keys(MOTIFS);

/** The avatar's motif and timbre (unknown ids get the fallback's). Pure, no audio. */
export function avatarMotif(id: string | undefined): AvatarMotif {
  return MOTIFS[id && Object.prototype.hasOwnProperty.call(MOTIFS, id) ? id : FALLBACK_SOUND_AVATAR];
}

/** How a mood changes the motif: tempo (>1 = slower), pitch shift in scale steps, brightness. */
export const MOOD_SHAPE: Readonly<Record<AvatarSoundMood, { tempo: number; shift: number; bright: number; tremble: boolean }>> = {
  idle: { tempo: 1, shift: 0, bright: 1, tremble: false },
  happy: { tempo: 0.94, shift: 0, bright: 1.35, tremble: false },
  win: { tempo: 0.94, shift: 0, bright: 1.5, tremble: false },
  nervous: { tempo: 1.18, shift: 0, bright: 0.9, tremble: true },
  sad: { tempo: 1.3, shift: -1, bright: 0.75, tremble: false },
};

export interface PlannedNote extends MotifNote {
  hz: number;
  /** Level relative to the timbre's note level. */
  level: number;
}

export interface AvatarSoundPlan {
  id: string;
  variant: AvatarSoundVariant;
  mood: AvatarSoundMood;
  notes: PlannedNote[];
  timbre: AvatarTimbre;
  /** Seconds from the first note to the end of the last. */
  duration: number;
  tempo: number;
  shift: number;
  brightness: number;
}

const round = (n: number) => Math.round(n * 1e4) / 1e4;

/** Exactly what will play, as data. Pure and the same every time for the same inputs. */
export function avatarSoundPlan(id: string | undefined, variant: AvatarSoundVariant = "short", mood: AvatarSoundMood = "idle"): AvatarSoundPlan {
  const motif = avatarMotif(id);
  const shape = MOOD_SHAPE[mood] ?? MOOD_SHAPE.idle;
  const win = variant === "win";
  // The win version takes a little more time and air.
  const f = shape.tempo * (win ? 1.1 : 1);
  const brightness = shape.bright * (win ? 1.15 : 1);
  const note = (degree: number, at: number, dur: number, level: number): PlannedNote => ({ degree, at: round(at), dur: round(dur), hz: round(degreeToHz(degree)), level });
  const notes = motif.notes.map((n) => note(n.degree + shape.shift, n.at * f, n.dur * f, 1));
  if (win) {
    // Resolve: land on the C above the motif's lowest note, with the G under it, held.
    const last = motif.notes[motif.notes.length - 1];
    const low = Math.min(...motif.notes.map((n) => n.degree));
    const home = 5 * Math.floor(low / 5) + 5 + shape.shift;
    const at = (last.at + last.dur * 0.6) * f + 0.08;
    const dur = 0.55 * shape.tempo;
    notes.push(note(home, at, dur, 0.8), note(home - 2, at + 0.02, dur - 0.02, 0.45));
  }
  const timbre: AvatarTimbre = { ...motif.timbre };
  if (shape.tremble && !timbre.vibrato) timbre.vibrato = { hz: 7, cents: 25 };
  if (timbre.filter) timbre.filter = { ...timbre.filter, hz: round(timbre.filter.hz * brightness) };
  else if (brightness < 1) timbre.filter = { type: "lowpass", hz: round(2600 * brightness), q: 0.7 };
  if (timbre.partial) timbre.partial = { ...timbre.partial, gain: round(Math.min(0.5, timbre.partial.gain * brightness)) };
  else if (brightness > 1) timbre.partial = { ratio: 2, gain: round(0.25 * (brightness - 1)) };
  const duration = round(Math.max(...notes.map((n) => n.at + n.dur)));
  return { id: motif.id, variant, mood, notes, timbre, duration, tempo: f, shift: shape.shift, brightness: round(brightness) };
}

/* ------------------------------------------------------------------ */
/* Rendering                                                            */
/* ------------------------------------------------------------------ */

/** Small deterministic random numbers, seeded by the avatar id. */
function seeded(id: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  let s = h >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function renderNote(ac: BaseAudioContext, out: AudioNode, n: PlannedNote, t0: number, tb: AvatarTimbre) {
  const t = t0 + n.at;
  const end = t + n.dur;
  const peak = tb.level * n.level;
  const attack = Math.min(tb.attack, n.dur * 0.4);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(peak, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  let head: AudioNode = env;
  if (tb.filter) {
    const f = ac.createBiquadFilter();
    f.type = tb.filter.type;
    f.frequency.value = Math.min(tb.filter.hz, ac.sampleRate / 2 - 100);
    f.Q.value = tb.filter.q;
    env.connect(f);
    head = f;
  }
  head.connect(out);

  const o = ac.createOscillator();
  o.type = tb.wave;
  if (tb.bend && tb.bendTime) {
    o.frequency.setValueAtTime(n.hz * 2 ** (tb.bend / 1200), t);
    o.frequency.exponentialRampToValueAtTime(n.hz, t + Math.min(tb.bendTime, n.dur * 0.6));
  } else o.frequency.setValueAtTime(n.hz, t);
  o.connect(env);
  o.start(t);
  o.stop(end + 0.02);

  let lfo: OscillatorNode | null = null;
  if (tb.vibrato) {
    lfo = ac.createOscillator();
    lfo.frequency.value = tb.vibrato.hz;
    const depth = ac.createGain();
    depth.gain.value = tb.vibrato.cents;
    lfo.connect(depth).connect(o.detune);
    lfo.start(t);
    lfo.stop(end + 0.02);
  }

  if (tb.partial && tb.partial.gain > 0) {
    const p = ac.createOscillator();
    p.type = "sine";
    p.frequency.value = n.hz * tb.partial.ratio;
    const pg = ac.createGain();
    const pEnd = t + Math.max(attack + 0.02, n.dur * 0.6);
    pg.gain.setValueAtTime(0.0001, t);
    pg.gain.exponentialRampToValueAtTime(peak * tb.partial.gain, t + attack);
    pg.gain.exponentialRampToValueAtTime(0.0001, pEnd);
    p.connect(pg).connect(out);
    p.start(t);
    p.stop(pEnd + 0.02);
  }
}

function renderNoise(ac: BaseAudioContext, out: AudioNode, t: number, nz: NonNullable<AvatarTimbre["noise"]>, random: () => number) {
  const buf = ac.createBuffer(1, Math.max(1, Math.floor(ac.sampleRate * nz.dur)), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = nz.hz;
  const g = ac.createGain();
  g.gain.value = nz.gain;
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

/** Most avatar sounds ringing at once: a new one fades the oldest out (never a pile-up). */
export const MAX_SIGNATURES = 2;

/**
 * Renders an avatar sound on a bus, starting at `when` (default: right now). The win variant
 * dips the other groups while it plays. Returns the plan that was played.
 */
export function scheduleAvatarSound(bus: AudioBus, id: string | undefined, variant: AvatarSoundVariant = "short", mood: AvatarSoundMood = "idle", when?: number): AvatarSoundPlan | null {
  const plan = avatarSoundPlan(id, variant, mood);
  const ac = bus.ac;
  const t = Math.max(when ?? 0, ac.currentTime + 0.01);
  const out = openVoice(bus, "avatar", "signature", t, plan.duration + 0.03, { cap: MAX_SIGNATURES, steal: true });
  if (!out) return null;
  if (variant === "win") duck(bus, "signature", t, plan.duration);
  for (const n of plan.notes) renderNote(ac, out, n, t, plan.timbre);
  if (plan.timbre.noise) renderNoise(ac, out, t, plan.timbre.noise, seeded(plan.id));
  return plan;
}

/**
 * Plays an avatar's signature sound on this device. Silent when muted, before the first tap,
 * or where Web Audio is missing. `delay` (seconds) starts it a little later on the audio clock.
 * Returns true when it played.
 */
export function playAvatarSound(avatarId: string | undefined, variant: AvatarSoundVariant = "short", mood: AvatarSoundMood = "idle", delay = 0): boolean {
  const bus = readyBus();
  if (!bus) return false;
  return !!scheduleAvatarSound(bus, avatarId, variant, mood, bus.ac.currentTime + 0.01 + Math.max(0, delay));
}
