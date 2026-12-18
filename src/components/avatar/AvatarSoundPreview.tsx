"use client";
/**
 * Dev-only listening panel for the avatar signature sounds. Shown under the avatar picker when
 * the URL has ?avatarSounds=1 and the app is not a production build (e.g. `npx next dev`, then
 * /join?avatarSounds=1). Every button is a tap, so the browser allows sound.
 */
import { useEffect, useState } from "react";
import { AVATAR_SOUND_IDS, avatarMotif, degreeName, playAvatarSound, scheduleAvatarSound, type AvatarSoundMood } from "@/lib/avatarSounds";
import { playSfxOn, readyBus } from "@/lib/sfx";
import { AvatarArt, avatarName } from "./art";

const MOODS: AvatarSoundMood[] = ["idle", "happy", "nervous", "sad", "win"];

export function AvatarSoundPreview() {
  const [on, setOn] = useState(false);
  const [mood, setMood] = useState<AvatarSoundMood>("idle");
  useEffect(() => {
    try {
      setOn(new URLSearchParams(window.location.search).get("avatarSounds") === "1");
    } catch {}
  }, []);
  if (!on) return null;

  /** Six joins in a row, the way a lobby fills up. */
  const lobby = () => {
    const bus = readyBus();
    if (!bus) return;
    const t = bus.ac.currentTime + 0.05;
    ["dog", "bird", "cat", "rocket", "moon", "fish"].forEach((id, i) => scheduleAvatarSound(bus, id, "short", "idle", t + i * 0.75));
  };
  /** The loudest pile-up we allow: two signatures over a fanfare. */
  const stack = () => {
    const bus = readyBus();
    if (!bus) return;
    const t = bus.ac.currentTime + 0.05;
    playSfxOn(bus, "fanfare", t);
    scheduleAvatarSound(bus, "dog", "win", "idle", t);
    scheduleAvatarSound(bus, "sun", "win", "idle", t + 0.05);
  };

  return (
    <section aria-label="Avatar sound preview (dev only)" className="mt-6 rounded-soft border-[1.5px] border-dashed border-edge-strong p-3">
      <p className="font-display text-p-lead font-extrabold">Avatar sounds (dev)</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-p-note">
        <label className="flex items-center gap-1.5">
          Mood
          <select value={mood} onChange={(e) => setMood(e.target.value as AvatarSoundMood)} className="rounded border border-edge bg-paper px-2 py-1">
            {MOODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={lobby} className="min-h-11 rounded-full border border-edge-strong bg-paper px-3 font-bold">
          Lobby: 6 joins
        </button>
        <button type="button" onClick={stack} className="min-h-11 rounded-full border border-edge-strong bg-paper px-3 font-bold">
          Loudest stack
        </button>
      </div>
      <ul className="mt-3 grid gap-2">
        {AVATAR_SOUND_IDS.map((id) => {
          const m = avatarMotif(id);
          return (
            <li key={id} data-avatar-sound={id} className="flex items-center gap-2">
              <span className="h-9 w-9 shrink-0">
                <AvatarArt id={id} size={36} />
              </span>
              <span className="min-w-0 flex-1 text-p-note leading-tight">
                <b>{avatarName(id)}</b> · {m.notes.map((n) => degreeName(n.degree)).join(" ")}
                <br />
                <span className="text-muted">{m.character}</span>
              </span>
              <button type="button" onClick={() => playAvatarSound(id, "short", mood)} className="min-h-11 rounded-full border border-edge-strong bg-paper px-3 text-p-note font-bold">
                Short
              </button>
              <button type="button" onClick={() => playAvatarSound(id, "win", mood)} className="min-h-11 rounded-full border border-edge-strong bg-paper px-3 text-p-note font-bold">
                Win
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
