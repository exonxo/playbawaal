"use client";
import { GameTable, GameTile } from "@/components/paper/GameTile";
import { GamesCatalogClient } from "@/components/loaders";

export function GamesPageClient() {
  return (
    <GamesCatalogClient
      render={(games, categories) => {
        let n = 0;
        return categories.map((cat) => {
          const list = games.filter((g) => g.category === cat);
          if (!list.length) return null;
          return (
            <section key={cat} className="mt-10">
              <h2 className="mb-4 flex items-center gap-3 text-p-title font-extrabold">
                {cat}
                <span className="rounded-full bg-tint-2 px-2.5 py-0.5 font-sans text-p-note font-bold tracking-normal text-muted">{list.length}</span>
                <span aria-hidden className="h-[1.5px] flex-1 rounded-full bg-line" />
              </h2>
              <GameTable>
                {list.map((g) => (
                  <GameTile key={g.id} game={g} index={n++} />
                ))}
              </GameTable>
            </section>
          );
        });
      }}
    />
  );
}
