import Link from "next/link";
import type { GameInfo } from "@/lib/types";
import { GameArt } from "../illustrations/GameArt";
import { gameLook } from "./gameLook";

/** Light falling on the tile from the top-left, over the game's own colour. */
export const TILE_LIGHT = "radial-gradient(130% 80% at 18% 0%, rgb(255 255 255 / 0.26), rgb(255 255 255 / 0) 58%), linear-gradient(to bottom, rgb(0 0 0 / 0) 55%, rgb(0 0 0 / 0.1))";

/**
 * A game as a crafted card: the game's colour, its drawing in a reserved band on top
 * (fixed height, so art can never run under the title on wide or short tiles), then
 * name, tagline and facts. `wide` tiles span two columns and put the art on the right.
 * Used on /games (links to rules) and in the lobby (button that opens the game sheet).
 */
export function GameTile({
  game,
  wide = false,
  wideFromMd = false,
  onSelect,
  disabled,
}: {
  game: GameInfo;
  /** Kept for callers; tiles no longer tilt. */
  index?: number;
  wide?: boolean;
  /** Tall tile on phones, wide (two columns, art on the right) from the md breakpoint up. */
  wideFromMd?: boolean;
  onSelect?: () => void;
  disabled?: boolean;
}) {
  const look = gameLook(game.id);
  const chip = "rounded-full px-2 py-0.5 bg-[color-mix(in_srgb,currentColor_14%,transparent)]";
  const body = (
    <>
      <span className={`relative block shrink-0 ${wide ? "w-[42%] self-stretch" : wideFromMd ? "h-[6.25rem] w-full md:h-auto md:w-[42%] md:self-stretch" : "h-[6.25rem] w-full"}`}>
        <span aria-hidden className="absolute left-1/2 top-1/2 h-[5.25rem] w-[5.25rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/15" />
        <GameArt id={game.id} className="absolute inset-0 h-full w-full p-1 transition-transform duration-200 ease-out-soft group-hover:-rotate-2 group-hover:scale-105" />
      </span>
      <span className={`relative flex min-w-0 flex-1 flex-col ${wide ? "justify-center py-3.5 pl-4 pr-1" : wideFromMd ? "px-3.5 pb-3.5 pt-1 md:justify-center md:py-3.5 md:pl-4 md:pr-1" : "px-3.5 pb-3.5 pt-1"}`}>
        <span className="font-display block text-p-lead font-extrabold leading-tight text-balance">{game.name}</span>
        <span className="mt-1 block text-p-note font-medium leading-snug opacity-90">{game.tagline}</span>
        <span className={`flex flex-wrap gap-1 pt-2.5 text-p-note font-bold ${wide ? "" : wideFromMd ? "mt-auto md:mt-0" : "mt-auto"}`}>
          <span className={chip}>{game.ages}</span>
          <span className={chip}>{game.players}</span>
        </span>
      </span>
    </>
  );
  // h-full: every tile fills its grid row, so tiles side by side are always the same height.
  const cls = `cut press group relative flex h-full overflow-hidden rounded-soft text-left ${
    wide
      ? "col-span-2 min-h-[8.5rem] flex-row-reverse items-stretch"
      : wideFromMd
        ? "min-h-[13rem] flex-col md:col-span-2 md:min-h-[8.5rem] md:flex-row-reverse md:items-stretch"
        : "min-h-[13rem] flex-col"
  } ${disabled ? "opacity-55 saturate-[0.7]" : ""}`;
  const style = { backgroundColor: look.color, backgroundImage: TILE_LIGHT, color: look.on };
  return onSelect ? (
    <button onClick={onSelect} className={cls} style={style}>
      {body}
    </button>
  ) : (
    <Link href={`/games/${game.id}`} className={cls} style={style}>
      {body}
    </Link>
  );
}

/** A table of game cards: columns scale up by breakpoint (2 → 6). `className` replaces the column classes. */
export function GameTable({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`grid auto-rows-fr gap-3 sm:gap-4 ${className ?? "grid-cols-2 md:grid-cols-3 xl:grid-cols-4 min-[1440px]:grid-cols-5 min-[1600px]:grid-cols-6"}`}>
      {children}
    </div>
  );
}
