"use client";
import { Trophy, X } from "lucide-react";
import { useEffect, useState } from "react";
import { celebrate } from "@/lib/celebrate";
import type { GameResult } from "@/lib/results";
import { Sticker } from "./paper/Paper";

const DISMISS_KEY = "bacchaparty-result-seen";
/** Results already celebrated on this page, so confetti fires once per result however often it re-renders. */
const celebrated = new Set<string>();

/**
 * "Game over" scorecard for the game that just ended. Shown in the lobby until
 * the next game starts or this person closes it. `big` is for the TV.
 */
export function ResultsCard({ result, big = false }: { result: GameResult | null | undefined; big?: boolean }) {
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => {
    try {
      setHidden(sessionStorage.getItem(DISMISS_KEY));
    } catch {}
  }, []);
  useEffect(() => {
    if (!result || hidden === result.id || celebrated.has(result.id)) return;
    celebrated.add(result.id);
    celebrate();
    // Celebrate once per result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.id]);
  if (!result || hidden === result.id) return null;
  const winners = result.rows.filter((r) => r.place === 1);
  const headline = result.headline ?? (winners.length > 1 ? "It’s a tie!" : `${winners[0]?.name ?? ""} wins!`);
  const close = () => {
    setHidden(result.id);
    try {
      sessionStorage.setItem(DISMISS_KEY, result.id);
    } catch {}
  };
  return (
    <section aria-label={`${result.gameName} results`} className={`cut m-celebrate relative mb-5 overflow-hidden rounded-soft bg-card ${big ? "p-8" : "p-4 sm:p-5"}`}>
      {/* Confetti corner: decorative, behind the text. */}
      <svg aria-hidden viewBox="0 0 120 80" className={`pointer-events-none absolute right-0 top-0 ${big ? "h-40 w-60" : "h-20 w-[7.5rem]"}`}>
        <path d="M120 0v62Q84 58 62 34 48 18 44 0Z" fill="var(--turmeric)" opacity="0.22" />
        <rect x="70" y="14" width="9" height="5" rx="1.5" fill="var(--vermilion)" transform="rotate(-24 74 16)" />
        <rect x="94" y="34" width="9" height="5" rx="1.5" fill="var(--leaf)" transform="rotate(30 98 36)" />
        <circle cx="58" cy="10" r="3" fill="var(--turmeric)" />
        <circle cx="104" cy="56" r="2.5" fill="var(--vermilion)" />
        <path d="M84 24l1.700 4.300 4.300 1.700-4.300 1.700-1.700 4.300-1.700-4.300-4.300-1.700 4.300-1.700Z" fill="var(--turmeric)" stroke="var(--ink)" strokeWidth="1" strokeLinejoin="round" />
      </svg>
      {!big && (
        <button onClick={close} aria-label="Close results" className="absolute right-1 top-1 z-10 flex h-11 w-11 items-center justify-center rounded-full text-ink/70 hover:text-ink">
          <X className="h-5 w-5" />
        </button>
      )}
      <p className={`relative pr-10 font-bold uppercase tracking-[0.2em] text-turmeric-ink ${big ? "text-p-lead" : "text-p-note"}`}>Game over · {result.gameName}</p>
      <h2 className={`relative mt-1 flex items-center gap-2.5 pr-8 font-extrabold ${big ? "text-6xl" : "text-p-title"}`}>
        <span className={`flex shrink-0 items-center justify-center rounded-full bg-turmeric text-[#1e1a17] shadow-lift-1 ${big ? "h-20 w-20" : "h-9 w-9"}`}>
          <Trophy className={big ? "h-10 w-10" : "h-5 w-5"} strokeWidth={2.4} />
        </span>
        <span className="min-w-0">{headline}</span>
      </h2>
      {result.note && <p className={`relative mt-2 font-semibold text-muted ${big ? "text-p-lead" : "text-p-note"}`}>{result.note}</p>}
      <ol className={`relative mt-4 overflow-hidden rounded-cut border-[1.5px] border-line bg-bg ${big ? "text-3xl" : "text-p-body"}`}>
        {result.rows.map((r, i) => (
          <li key={`${r.place}-${r.name}-${i}`} className={`flex items-center gap-3 px-3 ${big ? "py-4" : "py-2"} ${i ? "border-t-[1.5px] border-line" : ""} ${r.place === 1 ? "bg-turmeric/20" : ""}`}>
            <span
              className={`font-display flex shrink-0 items-center justify-center rounded-full font-extrabold ${big ? "h-12 w-12" : "h-7 w-7 text-p-note"} ${
                r.place === 1 ? "bg-turmeric text-[#1e1a17]" : "bg-tint-2 text-ink"
              }`}
            >
              {r.place}
            </span>
            <span className="flex shrink-0 -space-x-2">
              {r.avatars.slice(0, 5).map((a, i) => (
                <Sticker key={i} id={a} size={big ? 48 : 30} />
              ))}
            </span>
            <span className="min-w-0 flex-1 truncate font-bold">{r.name}</span>
            {r.score !== null && (
              <span className="flex shrink-0 items-baseline gap-1.5">
                {result.unit === "level" && <span className={`font-semibold text-muted ${big ? "text-xl" : "text-p-note"}`}>Level</span>}
                <span className="font-display font-extrabold tabular-nums">{r.score}</span>
                {result.unit && result.unit !== "level" && <span className={`font-semibold text-muted ${big ? "text-xl" : "text-p-note"}`}>{result.unit}</span>}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
