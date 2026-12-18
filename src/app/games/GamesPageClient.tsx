"use client";
import { GameTable, GameTile } from "@/components/paper/GameTile";
import { GamesCatalogClient } from "@/components/loaders";

/** Columns of the catalogue from md up. Each category spans as many columns as it has games. */
const COLS = 3;

/** Static class names, so Tailwind sees them. */
const SPAN: Record<number, string> = { 1: "md:col-span-1", 2: "md:col-span-2", 3: "md:col-span-3" };
const INNER: Record<number, string> = { 1: "grid-cols-2 md:grid-cols-1", 2: "grid-cols-2", 3: "grid-cols-2 md:grid-cols-3" };

export function GamesPageClient() {
  return (
    <GamesCatalogClient
      render={(games, categories) => {
        let n = 0;
        const sections = categories
          .map((cat) => ({ cat, list: games.filter((g) => g.category === cat) }))
          .filter((s) => s.list.length > 0);
        // Full categories get a row each; small ones share rows. The last small one in a row takes the
        // leftover column with a wide tile, so no row ends in an empty column on desktop.
        const big = sections.filter((s) => s.list.length >= COLS);
        const small = sections.filter((s) => s.list.length < COLS);
        const span = new Map<string, number>();
        const widen = new Set<string>();
        let used = 0;
        small.forEach((s, i) => {
          const w = s.list.length;
          if (used + w > COLS) used = 0;
          used += w;
          span.set(s.cat, w);
          const rowEnds = i === small.length - 1 || used + small[i + 1].list.length > COLS;
          if (rowEnds && used === COLS - 1 && w === 1 && used > 1) {
            span.set(s.cat, 2);
            widen.add(s.cat);
            used = COLS;
          }
        });
        return (
          <div className="grid grid-cols-1 gap-x-3 sm:gap-x-4 md:grid-cols-3">
            {[...big, ...small].map(({ cat, list }) => {
              const cols = Math.min(COLS, span.get(cat) ?? list.length);
              return (
                <section key={cat} className={`mt-10 flex min-w-0 flex-col ${list.length >= COLS ? "md:col-span-3" : SPAN[cols]}`}>
                  <h2 className="mb-4 flex items-center gap-3 text-p-title font-extrabold">
                    {cat}
                    <span className="rounded-full bg-tint-2 px-2.5 py-0.5 font-sans text-p-note font-bold tracking-normal text-muted">{list.length}</span>
                    <span aria-hidden className="h-[1.5px] flex-1 rounded-full bg-line" />
                  </h2>
                  <GameTable className={`flex-1 ${list.length >= COLS ? INNER[3] : widen.has(cat) ? "grid-cols-2" : INNER[cols]}`}>
                    {list.map((g) => (
                      <GameTile key={g.id} game={g} index={n++} wideFromMd={widen.has(cat)} />
                    ))}
                  </GameTable>
                </section>
              );
            })}
          </div>
        );
      }}
    />
  );
}
