"use client";
import { Check, Dices } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { playerColor } from "@/lib/colors";
import { playAvatarSound } from "@/lib/avatarSounds";
import { playSfx, vibrate } from "@/lib/sfx";
import { AVATARS } from "@/lib/util";
import { AvatarArt, avatarName } from "./art";
import { AvatarSoundPreview } from "./AvatarSoundPreview";

const COLS = 6;

/** Motion for the picker. Everything is transform/opacity only, and off when the phone asks for less motion. */
const CSS = `
.avp-cell{transition:transform .18s cubic-bezier(.2,0,0,1)}
.avp-cell:active{transform:scale(.9)}
.avp-cell[data-on="1"]{transform:translateY(-3px) scale(1.1)}
.avp-cell[data-on="1"]:active{transform:translateY(-1px) scale(1)}
.avp-cell:focus-visible{outline:3px solid var(--blue);outline-offset:5px;border-radius:9999px}
.avp-dice:active{transform:translateY(1px) scale(.97)}
@keyframes avp-pop{0%{transform:scale(.55) rotate(-14deg)}55%{transform:scale(1.12) rotate(5deg)}78%{transform:scale(.96) rotate(-2deg)}100%{transform:none}}
@keyframes avp-flip{0%{transform:translateY(-26%) scale(.9);opacity:.3}100%{transform:none;opacity:1}}
@keyframes avp-bob{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-5px) rotate(2deg)}}
@keyframes avp-blink{0%,91%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes avp-shadow{0%,100%{transform:scaleX(1);opacity:.2}50%{transform:scaleX(.8);opacity:.12}}
@keyframes avp-tag{0%{transform:translateY(5px);opacity:0}100%{transform:none;opacity:1}}
@keyframes avp-ring{0%{transform:scale(.7);opacity:.7}100%{transform:scale(1.35);opacity:0}}
@keyframes avp-roll{to{transform:rotate(360deg)}}
.avp-bob{animation:avp-bob 3.2s ease-in-out infinite}
.avp-pop{animation:avp-pop .5s cubic-bezier(.2,.9,.3,1) both}
.avp-flip{animation:avp-flip .09s ease-out both}
.avp-hero .av-eyes{transform-box:fill-box;transform-origin:center;animation:avp-blink 4.2s infinite}
.avp-shadow{animation:avp-shadow 3.2s ease-in-out infinite}
.avp-tag{animation:avp-tag .22s cubic-bezier(.2,0,0,1) both}
.avp-ring{animation:avp-ring .5s ease-out both}
.avp-rolling{animation:avp-roll .5s linear infinite}
@media (prefers-reduced-motion: reduce){
.avp-cell,.avp-cell:active,.avp-dice:active{transition:none}
.avp-cell:active{transform:none}
.avp-cell[data-on="1"],.avp-cell[data-on="1"]:active{transform:translateY(-3px) scale(1.1)}
.avp-bob,.avp-pop,.avp-flip,.avp-shadow,.avp-tag,.avp-rolling,.avp-hero .av-eyes{animation:none}
.avp-ring{display:none}
}
`;

/**
 * Sticker picker: a live "this is you in the lobby" preview, a radio grid of characters and a Surprise me button.
 * `name` is what the player has typed so far; `disabled` is true until their saved identity has loaded.
 */
export function AvatarPicker({ value, name, onChange, disabled = false }: { value: string | undefined; name: string; onChange: (avatar: string) => void; disabled?: boolean }) {
  const hintId = useId();
  const reduce = useReducedMotion();
  const cells = useRef<(HTMLButtonElement | null)[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** While the slot machine spins, the avatar flashing past (the real choice is already saved). */
  const [spin, setSpin] = useState<string | null>(null);
  /** Goes up on every pick so the hero replays its pop. */
  const [beat, setBeat] = useState(0);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const shown = spin ?? value;
  const spinning = spin !== null;
  const index = Math.max(0, (AVATARS as readonly string[]).indexOf(value ?? ""));
  const trimmed = name.trim();

  function stopSpin() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setSpin(null);
  }

  function choose(a: string, quiet = false) {
    if (disabled) return;
    stopSpin();
    setBeat((b) => b + 1);
    if (a !== value) onChange(a);
    if (!quiet) {
      // Each avatar's own signature sound (on this phone only; silent when muted).
      playAvatarSound(a, "short");
      vibrate(12);
    }
  }

  function surprise() {
    if (disabled || spinning) return;
    const others = AVATARS.filter((a) => a !== value);
    const final = others[Math.floor(Math.random() * others.length)];
    if (reduce) return choose(final);
    // Save the result straight away (so joining mid-spin still gets it), then put on the show.
    onChange(final);
    const steps = 11;
    let last: string = value ?? "";
    const step = (i: number) => {
      if (i >= steps) {
        timer.current = null;
        setSpin(null);
        setBeat((b) => b + 1);
        playAvatarSound(final, "short", "happy");
        vibrate([14, 40, 22]);
        return;
      }
      const pool = AVATARS.filter((a) => a !== last && a !== final);
      last = i === steps - 1 ? (pool.find((a) => a !== final) ?? final) : pool[Math.floor(Math.random() * pool.length)];
      setSpin(last);
      playSfx("tick");
      if (i % 3 === 0) vibrate(6);
      timer.current = setTimeout(() => step(i + 1), 55 + i * i * 2.2); // slows down like a slot machine
    };
    step(0);
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const n = AVATARS.length;
    let to = -1;
    if (e.key === "ArrowRight") to = (index + 1) % n;
    else if (e.key === "ArrowLeft") to = (index - 1 + n) % n;
    else if (e.key === "ArrowDown") to = index + COLS < n ? index + COLS : index % COLS;
    else if (e.key === "ArrowUp") to = index - COLS >= 0 ? index - COLS : Math.min(n - 1, index + COLS * Math.floor((n - 1 - index) / COLS));
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = n - 1;
    if (to < 0) return;
    e.preventDefault();
    choose(AVATARS[to]);
    cells.current[to]?.focus();
  }

  return (
    <fieldset className="min-w-0">
      <style>{CSS}</style>
      {/* The legend names the group for screen readers; the visible heading row also holds the Surprise button. */}
      <legend className="sr-only">Pick your avatar</legend>
      <div className="flex items-center justify-between gap-3">
        <p aria-hidden className="font-display text-p-lead font-extrabold">
          Pick your avatar
        </p>
        <button
          type="button"
          onClick={surprise}
          disabled={disabled}
          aria-label="Surprise me: pick a random avatar"
          className="avp-dice cut press inline-flex shrink-0 min-h-11 items-center gap-1.5 rounded-full bg-turmeric px-3 text-p-note font-extrabold text-[#1e1a17] disabled:opacity-50"
        >
          <Dices aria-hidden className={`h-[18px] w-[18px] ${spinning ? "avp-rolling" : ""}`} strokeWidth={2.4} />
          Surprise me
        </button>
      </div>
      <p id={hintId} className="mt-1 text-p-note text-muted">
        If someone already has it, we’ll give you the next free one.
      </p>

      {/* Live preview: how you will look in the lobby. Fixed height, so picking never moves the page. */}
      <div className="avp-hero relative mt-3 flex h-[11.5rem] flex-col items-center overflow-hidden rounded-soft border-[1.5px] border-edge bg-card pt-3" style={{ boxShadow: "var(--shadow-card)" }}>
        <HeroBackdrop color={playerColor(shown)} />
        <div className="relative z-[1] h-24 w-24">
          <div className={spinning ? "h-full w-full" : "avp-bob h-full w-full"}>
            {!spinning && beat > 0 && <span key={`r${beat}`} aria-hidden className="avp-ring pointer-events-none absolute inset-0 rounded-full border-[3px] border-ink/50" />}
            <div
              key={spinning ? `s-${spin}` : `b-${beat}`}
              className={`h-full w-full overflow-hidden rounded-full border-2 border-edge-strong ${spinning ? "avp-flip" : beat > 0 ? "avp-pop" : ""}`}
              style={{ background: playerColor(shown), boxShadow: "var(--hi), 0 2px 0 0 var(--edge-strong), var(--lift-2)" }}
            >
              <AvatarArt id={shown} size={96} />
            </div>
          </div>
        </div>
        <span aria-hidden className="avp-shadow relative z-[1] mt-1.5 block h-1.5 w-14 rounded-[50%] bg-ink opacity-20" />

        {/* Name plate: the name they typed, as the lobby will show it. */}
        <div aria-hidden className="relative z-[1] mt-1.5 flex max-w-[calc(100%-1.5rem)] items-center rounded-full border-[1.5px] border-edge-strong bg-paper px-3.5 py-1" style={{ boxShadow: "var(--hi), var(--lift-1)" }}>
          <span className={`font-display truncate text-p-lead font-extrabold leading-tight ${trimmed ? "" : "text-ink/35"}`}>{trimmed || "Your name"}</span>
        </div>
        <p className="relative z-[1] mt-1 h-[1.1rem] text-p-note font-bold uppercase leading-[1.1rem] tracking-[0.14em] text-ink/70">
          <span key={shown} aria-hidden className="avp-tag inline-block">
            {avatarName(shown)}
          </span>
        </p>
        {/* Spoken once per real choice (not for every flash of the spin). */}
        <span className="sr-only" aria-live="polite">
          {beat > 0 && !spinning ? `${avatarName(value)} chosen` : ""}
        </span>
      </div>

      <div role="radiogroup" aria-label="Pick your avatar" aria-describedby={hintId} onKeyDown={onKey} className="mt-4 grid grid-cols-6 gap-x-2 gap-y-3">
        {AVATARS.map((a, i) => {
          const on = value === a;
          const lit = shown === a;
          return (
            <button
              type="button"
              role="radio"
              key={a}
              ref={(el) => {
                cells.current[i] = el;
              }}
              aria-checked={on}
              aria-label={avatarName(a)}
              title={avatarName(a)}
              tabIndex={on || (!value && i === 0) ? 0 : -1}
              disabled={disabled}
              data-on={lit ? "1" : "0"}
              onClick={() => choose(a)}
              className="avp-cell relative flex aspect-square min-h-11 min-w-11 scroll-mb-28 items-center justify-center rounded-full lg:scroll-mb-0"
            >
              <span
                className="block h-[92%] w-[92%] overflow-hidden rounded-full border-[1.5px] border-edge-strong"
                style={{ background: playerColor(a), boxShadow: lit ? "0 0 0 2.5px var(--card), 0 0 0 5px var(--ink), var(--lift-2)" : "var(--hi), var(--lift-1)" }}
              >
                <AvatarArt id={a} size={44} />
              </span>
              {on && !spinning && (
                <span aria-hidden className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full border-[1.5px] border-ink bg-leaf text-white">
                  <Check className="h-3 w-3" strokeWidth={4} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* Local only: /join?avatarSounds=1 lists all 18 signature sounds (never in a production build). */}
      {process.env.NODE_ENV !== "production" && <AvatarSoundPreview />}
    </fieldset>
  );
}

/** Soft sunburst in the player's colour behind the hero. */
function HeroBackdrop({ color }: { color: string }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 320 184" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full">
      <rect width="320" height="184" fill={color} opacity={0.16} />
      <g fill={color} opacity={0.2}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <path key={i} d="M160 60L140 -180L180 -180Z" transform={`rotate(${i * 36 + 18} 160 60)`} />
        ))}
      </g>
      <g fill={color} opacity={0.55}>
        <circle cx="34" cy="40" r="4" />
        <circle cx="58" cy="120" r="2.5" />
        <circle cx="282" cy="96" r="3.5" />
        <circle cx="262" cy="150" r="2.5" />
        <path d="M40 150l2.2 5.2 5.2 2.2-5.2 2.2-2.2 5.2-2.2-5.2-5.2-2.2 5.2-2.2Z" />
        <path d="M290 62l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8Z" />
      </g>
      <path d="M0 150Q160 120 320 150V184H0Z" fill={color} opacity={0.22} />
    </svg>
  );
}
