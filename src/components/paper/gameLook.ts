/** Each game's paper colour. `shape` is the old motif name, kept for callers; drawings now live in illustrations/GameArt. */
export type TileShape = "envelope" | "ticket" | "card" | "chit" | "cassette" | "megaphone" | "pad" | "chits" | "sleeve" | "ladder" | "board" | "notebook";

export interface GameLook {
  /** Paper colour of the game's object. */
  color: string;
  /** Text/line colour that reads on that paper. */
  on: string;
  shape: TileShape;
}

const INK = "#1e1a17";
const CREAM = "#fffdf8";

export const GAME_LOOK: Record<string, GameLook> = {
  "chor-kaun": { color: "#f2b632", on: INK, shape: "envelope" },
  housie: { color: "#5b2a6e", on: CREAM, shape: "ticket" },
  "emoji-picture": { color: "#8cc8f0", on: INK, shape: "card" },
  charades: { color: "#2f6e45", on: CREAM, shape: "chit" },
  antakshari: { color: "#b8325a", on: CREAM, shape: "cassette" },
  "sound-guru": { color: "#f27b5b", on: INK, shape: "megaphone" },
  "draw-guess": { color: "#fffdf8", on: INK, shape: "pad" },
  "raja-mantri": { color: "#b3261e", on: CREAM, shape: "chits" },
  "odd-word-out": { color: "#9adbc0", on: INK, shape: "sleeve" },
  "kaun-banega-champion": { color: "#23407a", on: CREAM, shape: "ladder" },
  "ludo-yatra": { color: "#f6e7c1", on: INK, shape: "board" },
  "jaldi-bolo": { color: "#cfe0f5", on: INK, shape: "notebook" },
  "spin-bottle": { color: "#2f6f5e", on: CREAM, shape: "card" },
  puno: { color: "#2b2550", on: CREAM, shape: "card" },
};

export function gameLook(id: string): GameLook {
  return GAME_LOOK[id] ?? { color: "#f2b632", on: INK, shape: "card" };
}
