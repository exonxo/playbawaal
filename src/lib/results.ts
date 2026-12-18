import { getGameInfo } from "@/games/catalog";
import { kbcStandings, type KbcView } from "@/games/kaun-banega-champion/standings";
import type { Player } from "./types";

/** One line of a finished game's scorecard: a player or a team. */
export interface ResultRow {
  name: string;
  /** Avatar ids to show (one for a player, several for a team). */
  avatars: string[];
  /** Points, or null when the game ranks by finishing order (Ludo). */
  score: number | null;
  place: number;
}

/** What everyone sees in the lobby after a game ends. */
export interface GameResult {
  id: string;
  gameId: string;
  gameName: string;
  kind: "players" | "teams";
  rows: ResultRow[];
  /** What the number on each row means, when it isn't points (Puno: "cards left", KBC: "level"). */
  unit?: string;
  /** A headline that replaces the usual "X wins!" (KBC: "No champion this time"). */
  headline?: string;
  /** One more line under the headline (KBC: the best audience player). */
  note?: string;
}

const TEAM_NAMES = ["Laddoo", "Jalebi"];

/**
 * The place of each score, in the order given: equal scores share a place and the next one skips
 * ahead (9, 5, 5, 2 → 1, 2, 2, 4). In-game scoreboards use this too, so a tie reads the same on the
 * game-over screen and on the lobby's results card.
 */
export function sharedPlaces(scores: readonly number[]): number[] {
  return scores.map((n) => 1 + scores.filter((m) => m > n).length);
}

/**
 * The one tie order every screen uses: higher score first, then name (A to Z). Phones, the TV and
 * the lobby card all sort with this, so tied players always stand in the same order everywhere.
 */
export function byScoreThenName(a: { score: number; name: string }, b: { score: number; name: string }): number {
  return b.score - a.score || a.name.localeCompare(b.name);
}

/** Sorts anything by score (high first), then name, with the shared tie order above. */
export function sortByScore<T>(items: readonly T[], score: (x: T) => number, name: (x: T) => string): T[] {
  return [...items].sort((a, b) => byScoreThenName({ score: score(a), name: name(a) }, { score: score(b), name: name(b) }));
}

/** Shared place of one player in rows already sorted by score (0 when they aren't listed). */
export function placeOf(rows: readonly { p: { id: string }; s: number }[], id: string): number {
  const i = rows.findIndex((r) => r.p.id === id);
  return i < 0 ? 0 : sharedPlaces(rows.map((r) => r.s))[i];
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th", 11 → "11th", 22 → "22nd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

function rank(rows: Omit<ResultRow, "place">[]): ResultRow[] {
  const sorted = sortByScore(rows, (r) => r.score ?? 0, (r) => r.name);
  const places = sharedPlaces(sorted.map((r) => r.score ?? 0));
  return sorted.map((r, i) => ({ ...r, place: places[i] }));
}

/**
 * Builds the scorecard from a game's public view. Understands the three score
 * shapes the games use: points per player, points per team, or a finishing order.
 * Returns null when there's nothing worth showing (no points scored yet).
 */
export function summarizeGame(gameId: string, view: unknown, players: Player[], now: number): GameResult | null {
  if (!view || typeof view !== "object") return null;
  const v = view as Record<string, unknown>;
  const byId = new Map(players.map((p) => [p.id, p]));
  const gameName = getGameInfo(gameId)?.name ?? gameId;
  const base = { id: `${gameId}-${now}`, gameId, gameName };

  // KBC: the Champion is decided by hot-seat level alone; audience bonus is a separate "best audience".
  if (gameId === "kaun-banega-champion") {
    const k = kbcStandings(v as unknown as KbcView, players);
    if (!k.seat.length) return null;
    return {
      ...base,
      kind: "players",
      unit: "level",
      rows: k.seat.map((r) => ({ name: r.p.name, avatars: [r.p.avatar], score: r.level, place: r.place })),
      ...(k.champions.length ? {} : { headline: "No champion this time" }),
      ...(k.bestAudience ? { note: `Best audience: ${k.bestAudience.players.map((p) => p.name).join(", ")} · +${k.bestAudience.points}` } : {}),
    };
  }

  // Teams: Charades uses { A: [...], B: [...] }, Antakshari uses [[...], [...]].
  if (v.teams && v.scores && typeof v.scores === "object") {
    const teamIds: string[][] = Array.isArray(v.teams) ? (v.teams as string[][]) : [(v.teams as Record<string, string[]>).A ?? [], (v.teams as Record<string, string[]>).B ?? []];
    const scores: number[] = Array.isArray(v.scores) ? (v.scores as number[]) : [(v.scores as Record<string, number>).A ?? 0, (v.scores as Record<string, number>).B ?? 0];
    if (scores.every((n) => !n)) return null;
    const rows = teamIds.map((ids, i) => ({
      name: `Team ${TEAM_NAMES[i] ?? i + 1}`,
      avatars: ids.map((id) => byId.get(id)?.avatar ?? "").filter(Boolean),
      score: scores[i] ?? 0,
    }));
    return { ...base, kind: "teams", rows: rank(rows) };
  }

  // Finishing order with optional cards left (Puno).
  if (Array.isArray(v.ranking) && v.ranking.length) {
    const order = (v.ranking as string[]).filter((id) => byId.has(id));
    const left = v.counts as Record<string, number> | undefined;
    if (!order.length) return null;
    return {
      ...base,
      kind: "players",
      ...(left ? { unit: "cards left" } : {}),
      rows: order.map((id, i) => ({
        name: byId.get(id)!.name,
        avatars: [byId.get(id)!.avatar],
        score: left?.[id] ?? null,
        place: i + 1,
      })),
    };
  }

  // Finishing order (Ludo).
  if (Array.isArray(v.finished) && !v.scores) {
    const order = (v.finished as string[]).filter((id) => byId.has(id));
    if (!order.length) return null;
    return {
      ...base,
      kind: "players",
      rows: order.map((id, i) => ({ name: byId.get(id)!.name, avatars: [byId.get(id)!.avatar], score: null, place: i + 1 })),
    };
  }

  // Points per player.
  if (v.scores && typeof v.scores === "object" && !Array.isArray(v.scores)) {
    const entries = Object.entries(v.scores as Record<string, number>).filter(([id]) => byId.has(id));
    if (!entries.length || entries.every(([, n]) => !n)) return null;
    const rows = entries.map(([id, n]) => ({ name: byId.get(id)!.name, avatars: [byId.get(id)!.avatar], score: typeof n === "number" ? n : 0 }));
    return { ...base, kind: "players", rows: rank(rows) };
  }
  return null;
}
