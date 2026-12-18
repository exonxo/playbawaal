import { sharedPlaces, sortByScore } from "@/lib/results";
import type { Player } from "@/lib/types";

/** The parts of KBC's public view the standings need. */
export interface KbcView {
  best?: Record<string, number>;
  bonus?: Record<string, number>;
  played?: string[];
}

export interface KbcSeatRow {
  p: Player;
  /** Best hot-seat level reached (0–10). */
  level: number;
  /** Audience bonus points, shown separately; they never decide the Champion. */
  bonus: number;
  place: number;
}

export interface KbcStandings {
  /** Everyone who took the hot seat, by level, then name. */
  seat: KbcSeatRow[];
  /** Top hot-seat level, shared on a tie. Empty when nobody got past level 0. */
  champions: KbcSeatRow[];
  /** Most audience bonus points (ties share it); null when nobody scored from the audience. */
  bestAudience: { players: Player[]; points: number } | null;
  /** Players who only played from the audience. */
  audienceOnly: Player[];
}

/**
 * The owner's rule: the Champion is decided by hot-seat level only. Audience points are shown on
 * their own as "Best audience", and someone who never took the hot seat can't be crowned.
 */
export function kbcStandings(view: KbcView, players: Player[]): KbcStandings {
  const best = view.best ?? {};
  const bonus = view.bonus ?? {};
  const played = new Set(Array.isArray(view.played) ? view.played : []);
  const seated = players.filter((p) => played.has(p.id));
  const sorted = sortByScore(seated, (p) => best[p.id] ?? 0, (p) => p.name);
  const places = sharedPlaces(sorted.map((p) => best[p.id] ?? 0));
  const seat = sorted.map((p, i) => ({ p, level: best[p.id] ?? 0, bonus: bonus[p.id] ?? 0, place: places[i] }));
  const champions = seat.filter((r) => r.place === 1 && r.level > 0);
  const top = Math.max(0, ...players.map((p) => bonus[p.id] ?? 0));
  const bestAudience = top > 0 ? { players: sortByScore(players.filter((p) => (bonus[p.id] ?? 0) === top), () => 0, (p) => p.name), points: top } : null;
  const audienceOnly = players.filter((p) => !played.has(p.id) && (p.id in best || p.id in bonus || p.connected));
  return { seat, champions, bestAudience, audienceOnly };
}
