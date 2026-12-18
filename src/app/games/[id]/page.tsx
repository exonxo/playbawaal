import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameArt } from "@/components/illustrations/GameArt";
import { Header } from "@/components/Header";
import { TILE_LIGHT } from "@/components/paper/GameTile";
import { gameLook } from "@/components/paper/gameLook";
import { paperButtonClass } from "@/components/paper/classes";
import { GAMES, getGameInfo } from "@/games/catalog";
import { isPlayable } from "@/games/playable";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const g = getGameInfo(id);
  return { title: g ? `${g.name} — BAWAAL` : "Game — BAWAAL", description: g?.tagline };
}

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = getGameInfo(id);
  if (!game) notFound();
  const playable = isPlayable(game.id);
  const look = gameLook(game.id);
  return (
    <main className="pb-20">
      <Header />
      <article className="mx-auto max-w-3xl px-4">
        <Link href="/games" className="-ml-2 mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-cut px-2 text-p-body font-semibold text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> All games
        </Link>

        <div
          className="cut relative mt-2 flex flex-col overflow-hidden rounded-[24px] sm:flex-row-reverse sm:items-stretch"
          style={{ backgroundColor: look.color, backgroundImage: TILE_LIGHT, color: look.on }}
        >
          <div className="relative h-36 shrink-0 sm:h-auto sm:min-h-44 sm:w-[42%]">
            <span aria-hidden className="absolute left-1/2 top-1/2 size-32 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/15" />
            <GameArt id={game.id} className="absolute inset-0 h-full w-full p-3" />
          </div>
          <div className="flex flex-1 flex-col justify-center px-5 pb-5 sm:py-7 sm:pl-7 sm:pr-0">
            <p className="text-p-note font-bold uppercase tracking-[0.18em] opacity-80">{game.category}</p>
            <h1 className="mt-1 text-p-show font-extrabold text-balance">{game.name}</h1>
            <p className="mt-2 text-p-lead opacity-90">{game.tagline}</p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-3 gap-2.5 text-center sm:gap-3">
          {[
            ["Ages", game.ages],
            ["Players", game.players],
            ["Time", game.duration],
          ].map(([k, v]) => (
            <div key={k} className="surface px-2 py-3">
              <dt className="text-p-note font-bold uppercase tracking-[0.14em] text-muted">{k}</dt>
              <dd className="font-display mt-0.5 text-p-body font-extrabold leading-tight">{v}</dd>
            </div>
          ))}
        </dl>

        {game.inShort && (
          <div className="cut mt-7 rounded-soft bg-[#fff3a8] p-5 text-[#1e1a17]">
            <div className="text-p-note font-bold uppercase tracking-[0.18em]">In short</div>
            <ul className="mt-1.5 space-y-1 text-p-lead font-medium">
              {game.inShort.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-7 text-p-lead">{game.description}</p>
        <p className="mt-3 text-p-body text-muted">No TV needed — phones alone are fine. The host runs the game from their phone.</p>

        <h2 className="mt-10 scroll-mt-20 text-p-title font-extrabold">How to play</h2>
        <ol className="surface mt-3 divide-y-[1.5px] divide-line px-4 sm:px-5">
          {game.howToPlay.map((step, i) => (
            <li key={i} className="flex gap-3.5 py-3.5 text-p-lead">
              <span className="font-display mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-turmeric text-p-body font-extrabold leading-none text-[#1e1a17] shadow-lift-1">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <h2 className="mt-9 scroll-mt-20 text-p-title font-extrabold">Points</h2>
        <p className="mt-2 text-p-lead">{game.scoring}</p>

        <div className="mt-8 rounded-soft border-[1.5px] border-leaf/30 bg-leaf/10 p-4 text-p-lead sm:p-5">
          <span className="font-bold text-leaf">Family tip: </span>
          {game.familyTip}
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          {playable ? (
            <>
              <Link href="/host" className={paperButtonClass("turmeric", "lg")}>
                Start a party
              </Link>
              <Link href="/join" className={paperButtonClass("paper", "lg")}>
                Have a code? Join
              </Link>
            </>
          ) : (
            <span className="rounded-[var(--radius-btn)] bg-tint px-5 py-3.5 text-p-lead font-bold text-muted">Coming soon</span>
          )}
        </div>
      </article>
    </main>
  );
}
