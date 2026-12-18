/**
 * Hero entrances: the pure rules (no React, no DOM).
 * Who gets an entrance, in what order, and which style every screen shows for them.
 */
import { ENTRANCE_STYLES, type EntranceStyle, type PaletteKind } from "./styles";

/** Same prefix as src/lib/testBots.ts (kept local so this file stays dependency-free). */
const BOT_PREFIX = "bot-";

export interface JoinPlayer {
  id: string;
  name: string;
  avatar: string;
}

/* ------------------------------------------------------------------ */
/* Who just joined                                                      */
/* ------------------------------------------------------------------ */

export interface JoinTracker {
  /** False until this screen has seen its first player list. */
  primed: boolean;
  /** Every player id this screen has seen in this session. */
  seen: ReadonlySet<string>;
}

export const newTracker = (): JoinTracker => ({ primed: false, seen: new Set() });

export interface DetectOptions {
  /** Entrances only play while the room is in the lobby. */
  lobby: boolean;
  /** The player using this screen, if it is a phone. */
  selfId?: string;
  /** This phone already showed its own "you're in" (e.g. the page was refreshed). */
  selfWelcomed?: boolean;
  /** Never play this screen's own entrance (the host made the room; they did not "join"). */
  skipSelf?: boolean;
}

export interface Join {
  player: JoinPlayer;
  /** The joining player's own phone. */
  self: boolean;
}

/**
 * Compares the player list with what this screen has seen so far.
 * - The first list a screen receives plays nothing (no replay storm on refresh), except the
 *   joining player's own "you're in", once.
 * - An id seen before never plays again (a reconnect is not a join).
 * - Test bots never play.
 * - Outside the lobby nothing plays, but ids are still remembered, so a mid-game joiner
 *   does not get a late entrance when the room returns to the lobby.
 */
export function detectJoins(tracker: JoinTracker, players: readonly JoinPlayer[] | null | undefined, opts: DetectOptions): { tracker: JoinTracker; joins: Join[] } {
  // An empty list is a room that has not loaded yet, not a first look at who is here.
  if (!players || (!tracker.primed && players.length === 0)) return { tracker, joins: [] };
  const seen = new Set(tracker.seen);
  const joins: Join[] = [];
  for (const p of players) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    if (!opts.lobby || p.id.startsWith(BOT_PREFIX)) continue;
    const self = !!opts.selfId && p.id === opts.selfId;
    if (self) {
      if (!opts.skipSelf && !opts.selfWelcomed) joins.push({ player: { id: p.id, name: p.name, avatar: p.avatar }, self: true });
    } else if (tracker.primed) {
      joins.push({ player: { id: p.id, name: p.name, avatar: p.avatar }, self: false });
    }
  }
  return { tracker: { primed: true, seen }, joins };
}

/* ------------------------------------------------------------------ */
/* Queue                                                                */
/* ------------------------------------------------------------------ */

export type EntranceItem =
  | { kind: "player"; key: string; player: JoinPlayer; self: boolean }
  | { kind: "crowd"; key: string; count: number };

/** At most this many single entrances wait in line; the rest become one "+N more joined!" card. */
export const QUEUE_CAP = 8;

export function enqueue(queue: readonly EntranceItem[], joins: readonly Join[], cap = QUEUE_CAP): EntranceItem[] {
  const out = queue.slice();
  for (const j of joins) {
    const last = out[out.length - 1];
    if (last?.kind === "crowd") {
      out[out.length - 1] = { ...last, count: last.count + 1 };
    } else if (out.length >= cap) {
      out.push({ kind: "crowd", key: `crowd-${j.player.id}`, count: 1 });
    } else {
      out.push({ kind: "player", key: `p-${j.player.id}`, player: j.player, self: j.self });
    }
  }
  return out;
}

/** How long one entrance stays up, given how many are in line (including this one). */
export function entranceMs(queueLength: number, reduced = false): number {
  if (reduced) return queueLength > 3 ? 1000 : 1600;
  if (queueLength > 6) return 900;
  if (queueLength > 3) return 1200;
  return queueLength === 3 ? 1600 : 1750;
}

/** Time needed to play a whole queue, used to check it never lags far behind. */
export function drainMs(queueLength: number): number {
  let total = 0;
  for (let n = queueLength; n > 0; n--) total += entranceMs(n);
  return total;
}

/* ------------------------------------------------------------------ */
/* Which style                                                          */
/* ------------------------------------------------------------------ */

/** FNV-1a with a final mix, so ids that differ by one character land far apart. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Every screen in the room computes the same index for the same player. */
export function styleIndex(roomCode: string, playerId: string, count = ENTRANCE_STYLES.length): number {
  return hash(`${roomCode.toUpperCase()}:${playerId}`) % count;
}

/** Mostly plain English; three keep a light Hinglish accent. */
export const TAGLINES = [
  "Hero has arrived!",
  "Look who's here!",
  "Let's go!",
  "Make some noise!",
  "Game on!",
  "The legend is in!",
  "Now it's a party!",
  "Ready to win!",
  "Big entrance!",
  "Here comes trouble!",
  "Star player incoming!",
  "The squad grows!",
  "Bring it on!",
  "Entry maar di!",
  "Full on bawaal!",
  "Party shuru!",
] as const;

export function taglineFor(roomCode: string, playerId: string): string {
  return TAGLINES[hash(`tag:${roomCode.toUpperCase()}:${playerId}`) % TAGLINES.length];
}

/** Clamps a forced style number (from a prop or the test URL) to a valid index, or null. */
export function clampStyle(n: unknown): number | null {
  const v = typeof n === "string" && n.trim() !== "" ? Number(n) : n;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v >= ENTRANCE_STYLES.length) return null;
  return v;
}

export function pickStyle(roomCode: string, playerId: string, force?: number | null): EntranceStyle {
  const forced = clampStyle(force);
  return ENTRANCE_STYLES[forced ?? styleIndex(roomCode, playerId)];
}

/* ------------------------------------------------------------------ */
/* Colours                                                              */
/* ------------------------------------------------------------------ */

export interface Palette {
  bg: string;
  fg: string;
  accent: string;
  accent2: string;
  /** Text colour that reads on `accent`. */
  onAccent: string;
}

const INK = "#1e1a17";
const CREAM = "#fff7e8";
const NIGHT = "#1b1630";
const PARTNERS = ["#ffc93c", "#ff3d8b", "#2ee6c5", "#4da3ff", "#b36bff", "#ff6b4a", "#c6f432"];

/** A colour pair built from the player's own colour; the partner is picked per player. */
export function paletteFor(kind: PaletteKind, playerColor: string, seed: string): Palette {
  const c = playerColor.toLowerCase();
  const options = PARTNERS.filter((p) => p !== c);
  const partner = options[hash(`pal:${seed}`) % options.length];
  switch (kind) {
    case "solid":
      return { bg: c, fg: INK, accent: CREAM, accent2: partner, onAccent: INK };
    case "night":
      return { bg: NIGHT, fg: CREAM, accent: c, accent2: partner, onAccent: INK };
    case "paper":
      return { bg: CREAM, fg: INK, accent: c, accent2: partner, onAccent: INK };
    case "duo":
      return { bg: partner, fg: INK, accent: c, accent2: CREAM, onAccent: INK };
  }
}

/* ------------------------------------------------------------------ */
/* Names                                                                */
/* ------------------------------------------------------------------ */

/** Splits a name into what a reader sees as letters (keeps emoji and Hindi matras whole). */
export function graphemes(name: string): string[] {
  try {
    const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
    if (Seg) return Array.from(new Seg(undefined, { granularity: "grapheme" }).segment(name), (s) => s.segment);
  } catch {}
  return Array.from(name);
}

/** Rough width of a name in "letters": emoji and wide scripts count for more. */
export function nameUnits(name: string): number {
  let units = 0;
  for (const g of graphemes(name)) units += /^[\x20-\x7e]$/.test(g) ? (g === " " ? 0.5 : /[MWmw@]/.test(g) ? 1.3 : 1) : 1.6;
  return Math.max(units, 4);
}
