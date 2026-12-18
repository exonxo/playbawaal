import Link from "next/link";
import { ArrowRight, Clock, Users } from "lucide-react";
import { GameArt } from "@/components/illustrations/GameArt";
import { TILE_LIGHT } from "@/components/paper/GameTile";
import { gameLook } from "@/components/paper/gameLook";
import { GAMES } from "@/games/catalog";

/** Curated first look; the full catalogue lives on /games. All facts come from the catalogue. */
const FEATURED = ["chor-kaun", "housie", "charades", "kaun-banega-champion", "antakshari", "raja-mantri"];

const look = gameLook;

export function HomeGamesSection() {
  const featured = FEATURED.map((id) => GAMES.find((g) => g.id === id)).filter((g) => g !== undefined);
  return (
    <>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {featured.map((g) => (
          <li key={g.id}>
            <Link
              href={`/games/${g.id}`}
              className="bw-pop bw-on-dark bw-btn group flex h-full flex-col overflow-hidden rounded-3xl bg-white text-bw-ink"
            >
              {/* The game's own paper illustration + icon, as used across the app. */}
              <span className="relative block h-44 overflow-hidden border-b-2 border-bw-ink" style={{ backgroundColor: look(g.id).color, backgroundImage: TILE_LIGHT, color: look(g.id).on }}>
                <span aria-hidden className="absolute left-1/2 top-1/2 size-36 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/15" />
                <GameArt id={g.id} className="absolute inset-0 h-full w-full p-4 transition-transform duration-200 group-hover:-rotate-2 group-hover:scale-105" />
                <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-0.5 font-bw-accent text-xs font-extrabold uppercase tracking-wider text-bw-ink shadow-[0_1px_2px_rgb(20_17_43/0.3)]">
                  {g.category}
                </span>
              </span>
              <span className="flex flex-1 flex-col gap-2 px-4 pb-4 pt-3">
                <span className="font-bw-display text-[2rem] leading-none tracking-wide">{g.name}</span>
                <span className="text-base leading-snug text-bw-ink/80">{g.tagline}</span>
                <span className="mt-auto flex flex-wrap gap-2 pt-2 text-sm font-bold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-bw-ink/[0.08] px-2.5 py-0.5">
                    <Users aria-hidden className="size-4" /> {g.players}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-bw-ink/[0.08] px-2.5 py-0.5">
                    <Clock aria-hidden className="size-4" /> {g.duration}
                  </span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex justify-center">
        <Link href="/games" className="bw-pop bw-btn inline-flex min-h-14 items-center gap-2 rounded-2xl bg-bw-yellow px-7 font-bw-display text-[1.65rem] uppercase tracking-wide text-bw-ink">
          See all {GAMES.length} games <ArrowRight aria-hidden className="size-6" strokeWidth={3} />
        </Link>
      </div>
    </>
  );
}
