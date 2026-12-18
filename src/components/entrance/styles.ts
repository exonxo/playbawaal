/**
 * The entrance styles. Each one is a combination of four parts, so every style looks
 * different: how the avatar arrives, how the name is lettered, what happens behind,
 * and which colour pair is built from the player's own colour.
 */
import type { Sfx } from "@/lib/sfx";

export const AVATAR_MOTIONS = ["slamDrop", "slingshot", "spinIn", "rocketUp", "bounceRoll", "zoomPunch", "slideSkid", "popGround", "orbitIn", "coinFlip"] as const;
export const NAME_FX = ["stamp", "neon", "chrome", "comic", "ticker", "graffiti", "splitFly", "extrude", "glitch", "wave"] as const;
export const BACKDROPS = ["sunburst", "speedLines", "confetti", "coins", "rings", "zigzag", "spotlight", "stickerBomb", "halftone"] as const;
export const PALETTES = ["solid", "night", "paper", "duo"] as const;

export type AvatarMotion = (typeof AVATAR_MOTIONS)[number];
export type NameFx = (typeof NAME_FX)[number];
export type BackdropKind = (typeof BACKDROPS)[number];
export type PaletteKind = (typeof PALETTES)[number];

export interface EntranceStyle {
  id: string;
  /** Shown nowhere in the app; used in tests, screenshots and reports. */
  name: string;
  avatar: AvatarMotion;
  nameFx: NameFx;
  backdrop: BackdropKind;
  palette: PaletteKind;
  sfx: Sfx;
}

const s = (id: string, name: string, avatar: AvatarMotion, nameFx: NameFx, backdrop: BackdropKind, palette: PaletteKind, sfx: Sfx): EntranceStyle => ({ id, name, avatar, nameFx, backdrop, palette, sfx });

export const ENTRANCE_STYLES: readonly EntranceStyle[] = [
  s("dhamaka-drop", "Dhamaka Drop", "slamDrop", "stamp", "sunburst", "solid", "thud"),
  s("neon-nawab", "Neon Nawab", "spinIn", "neon", "rings", "night", "reveal"),
  s("rocket-raja", "Rocket Raja", "rocketUp", "extrude", "speedLines", "duo", "whoosh"),
  s("comic-dhishoom", "Comic Dhishoom", "zoomPunch", "comic", "halftone", "paper", "pop"),
  s("sikka-barsaat", "Sikka Barsaat", "bounceRoll", "chrome", "coins", "night", "ding"),
  s("gali-graffiti", "Gali Graffiti", "slideSkid", "graffiti", "stickerBomb", "paper", "whoosh"),
  s("spotlight-star", "Spotlight Star", "popGround", "splitFly", "spotlight", "night", "fanfare"),
  s("zigzag-zinger", "Zigzag Zinger", "slingshot", "wave", "zigzag", "solid", "turn"),
  s("breaking-news", "Breaking News", "slideSkid", "ticker", "halftone", "duo", "ding"),
  s("glitch-guru", "Glitch Guru", "orbitIn", "glitch", "speedLines", "night", "reveal"),
  s("confetti-king", "Confetti King", "slamDrop", "splitFly", "confetti", "paper", "fanfare"),
  s("coin-toss", "Coin Toss", "coinFlip", "stamp", "coins", "solid", "ding"),
  s("chakkar-champ", "Chakkar Champ", "orbitIn", "chrome", "rings", "duo", "turn"),
  s("mela-marquee", "Mela Marquee", "bounceRoll", "ticker", "sunburst", "paper", "fanfare"),
  s("bijli-entry", "Bijli Entry", "zoomPunch", "neon", "zigzag", "night", "pop"),
  s("sticker-toofan", "Sticker Toofan", "spinIn", "comic", "stickerBomb", "solid", "pop"),
  s("teen-d-tashan", "3D Tashan", "popGround", "extrude", "sunburst", "night", "reveal"),
  s("patang-udaan", "Patang Udaan", "rocketUp", "wave", "confetti", "duo", "whoosh"),
  s("gulel-shot", "Gulel Shot", "slingshot", "graffiti", "speedLines", "paper", "whoosh"),
  s("stage-dhamaal", "Stage Dhamaal", "slamDrop", "chrome", "spotlight", "night", "thud"),
  s("halla-bol", "Halla Bol", "zoomPunch", "stamp", "rings", "duo", "thud"),
  s("disco-deewana", "Disco Deewana", "coinFlip", "glitch", "rings", "night", "turn"),
  s("tez-raftaar", "Tez Raftaar", "slideSkid", "splitFly", "speedLines", "solid", "whoosh"),
  s("mithai-pop", "Mithai Pop", "popGround", "comic", "confetti", "duo", "pop"),
  s("lattoo-spin", "Lattoo Spin", "spinIn", "wave", "halftone", "solid", "turn"),
  s("jackpot-jalwa", "Jackpot Jalwa", "rocketUp", "ticker", "coins", "paper", "fanfare"),
  s("gully-superstar", "Gully Superstar", "bounceRoll", "extrude", "stickerBomb", "duo", "fanfare"),
  s("andhere-ka-hero", "Andhere Ka Hero", "slingshot", "glitch", "spotlight", "night", "reveal"),
];
