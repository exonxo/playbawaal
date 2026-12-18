"use client";
import type { Identity } from "@/lib/usePlayerRoom";
import { AvatarPicker } from "./avatar/AvatarPicker";

const MAX = 16;

/** Name on a name-tag, plus the sticker picker with its live lobby preview. */
export function ProfileFields({ me, onChange }: { me: Identity | null; onChange: (me: Identity) => void }) {
  const len = me?.name.length ?? 0;
  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="player-name" className="font-display text-p-lead font-extrabold">
            Your name
          </label>
          <span className={`text-p-note font-semibold tabular-nums ${len >= MAX ? "text-vermilion" : "text-muted"}`}>
            {len}/{MAX}
          </span>
        </div>
        <div className="cut mt-2 rotate-[-0.6deg] rounded-cut bg-card">
          <div className="rounded-t-[3px] bg-vermilion px-3 py-1 text-p-note font-bold uppercase tracking-[0.18em] text-paper">Hello, my name is</div>
          <input
            id="player-name"
            value={me?.name ?? ""}
            onChange={(e) => me && onChange({ ...me, name: e.target.value.slice(0, MAX) })}
            placeholder="e.g. Chintu"
            autoComplete="off"
            maxLength={MAX}
            disabled={!me}
            className="font-display w-full bg-transparent px-3 py-3 text-p-title font-extrabold outline-none placeholder:font-semibold placeholder:text-ink/30"
          />
        </div>
      </div>
      <AvatarPicker value={me?.avatar} name={me?.name ?? ""} disabled={!me} onChange={(avatar) => me && onChange({ ...me, avatar })} />
    </div>
  );
}
