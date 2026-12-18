import type { Metadata } from "next";
import { Header } from "@/components/Header";
import { WaitingForHost } from "@/components/illustrations/States";
import { GAMES } from "@/games/catalog";
import { GamesPageClient } from "./GamesPageClient";

export const metadata: Metadata = { title: "All games — BAWAAL" };

export default function GamesPage() {
  return (
    <main className="pb-16">
      <Header />
      <div className="mx-auto max-w-6xl px-4">
        <div className="mt-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-p-note font-bold uppercase tracking-[0.18em] text-turmeric-ink">{GAMES.length} games · phones + TV</p>
            <h1 className="mt-1 text-p-show font-extrabold">All games</h1>
            <p className="mt-2 max-w-md text-p-body text-muted">Tap a game to read how to play.</p>
          </div>
          <WaitingForHost size={132} className="-mb-2 hidden min-[420px]:block" />
        </div>
        <GamesPageClient />
      </div>
    </main>
  );
}
