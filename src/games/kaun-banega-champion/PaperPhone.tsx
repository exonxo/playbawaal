"use client";
import { Armchair, Baby, Brain, Check, Flag, Pause, Play, Shield, SkipForward, Trophy, Users } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useState } from "react";
import { dur, ease, screenIn, spring, staggerDelay } from "@/components/paper/motion";
import { InkDefs, Stamp, VerdictSlip } from "@/components/paper/objects";
import { PaperButton, PaperSheet, Sticker } from "@/components/paper/Paper";
import { celebrate } from "@/lib/celebrate";
import { useOnChange, useSfx } from "@/lib/roomAudio";
import type { Level, PhoneProps, Player } from "@/lib/types";
import { LADDER, SAFE, type Priv, type Pub } from "./index";
import { ordinal, sharedPlaces } from "@/lib/results";
import { kbcStandings } from "./standings";

export const NAVY = "#23407a";
export const NAVY_DEEP = "#182d57";
const CREAM = "#fffdf8";
const INK = "#1e1a17";

type Shape = "triangle" | "diamond" | "circle" | "square";

/** Each answer has a colour AND a shape, so colour-blind players (and a room shouting "the triangle!") can tell them apart. */
export const OPTION_LOOK: { color: string; on: string; shape: Shape; name: string }[] = [
  { color: "#c23a22", on: CREAM, shape: "triangle", name: "Triangle" },
  { color: "#1d4ed8", on: CREAM, shape: "diamond", name: "Diamond" },
  { color: "#2f7d4f", on: CREAM, shape: "circle", name: "Circle" },
  { color: "#f2b632", on: INK, shape: "square", name: "Square" },
];

const LEVELS: { id: Level; name: string; hint: string; Icon: typeof Baby }[] = [
  { id: "kids", name: "Kids", hint: "Easy questions · ages 7–10", Icon: Baby },
  { id: "family", name: "Family", hint: "For everyone · a bit tricky", Icon: Users },
  { id: "adults", name: "Grown-ups", hint: "Hard · for GK champions", Icon: Brain },
];

export const LEVEL_NAME: Record<Level, string> = { kids: "Kids", family: "Family", adults: "Grown-ups" };

export function ShapeIcon({ shape, size = 22, fill, stroke = INK }: { shape: Shape; size?: number; fill: string; stroke?: string }) {
  const common = { fill, stroke, strokeWidth: 2, strokeLinejoin: "round" as const };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      {shape === "triangle" && <path d="M12 3 L21.5 20 H2.5 Z" {...common} />}
      {shape === "diamond" && <path d="M12 2 L22 12 L12 22 L2 12 Z" {...common} />}
      {shape === "circle" && <circle cx="12" cy="12" r="9.5" {...common} />}
      {shape === "square" && <rect x="3" y="3" width="18" height="18" rx="2" {...common} />}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Ladder, timer, lifelines                                             */
/* ------------------------------------------------------------------ */

/** Ten rungs in a row: cleared ones are filled, the current one is navy, the safe level carries a shield. */
function Ladder({ rung, phase }: { rung: number; phase: Pub["phase"] }) {
  return (
    <div aria-label={`Level ${rung + 1} of ${LADDER}. Safe level ${SAFE}.`} role="img">
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: LADDER }, (_, i) => {
          const cleared = i < rung || (i === rung && phase === "reveal");
          const current = i === rung;
          const safe = i + 1 === SAFE;
          return (
            <div key={i} className="flex flex-col items-center gap-0.5">
              <motion.div
                layout
                transition={spring.select}
                className={`font-display flex h-8 w-full items-center justify-center rounded-[3px] border-[1.5px] text-p-note font-extrabold tabular-nums ${
                  current ? "border-ink text-paper" : cleared ? "border-ink bg-leaf text-paper" : "border-line bg-card text-muted"
                }`}
                style={current ? { background: NAVY, boxShadow: "var(--hi), var(--lift-2)" } : undefined}
              >
                {i + 1 === LADDER ? <Trophy className="h-3.5 w-3.5" strokeWidth={2.6} /> : i + 1}
              </motion.div>
              <span className="h-3.5">{safe && <Shield className="h-3.5 w-3.5 text-turmeric-ink" strokeWidth={2.6} aria-hidden />}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Timer({ view, now }: { view: Pub; now: number }) {
  const sfx = useSfx();
  const paused = view.pausedLeft !== null;
  const msLeft = paused ? view.pausedLeft! : view.deadline ? Math.max(0, view.deadline - now) : 0;
  const secs = Math.ceil(msLeft / 1000);
  const frac = Math.max(0, Math.min(1, msLeft / (view.seconds * 1000)));
  const urgent = !paused && secs <= 5;
  useOnChange(secs, (n, p) => {
    if (!paused && n < p && n <= 5 && n > 0) sfx.shared("tick");
  });
  return (
    <div role="timer" aria-label={paused ? `Paused with ${secs} seconds left` : `${secs} seconds left`} className="flex items-center gap-3">
      <div className="h-3 flex-1 overflow-hidden rounded-full border-[1.5px] border-ink bg-card">
        <div
          className={`h-full ${urgent ? "bg-vermilion" : ""}`}
          style={{ width: `${frac * 100}%`, background: urgent ? undefined : NAVY, transition: paused ? "none" : "width 0.25s linear", opacity: paused ? 0.45 : 1 }}
        />
      </div>
      <span className={`font-display w-14 text-right text-p-title font-extrabold tabular-nums ${urgent ? "text-vermilion" : ""}`}>{paused ? <Pause className="ml-auto h-6 w-6" /> : `${secs}s`}</span>
    </div>
  );
}

/** A lifeline as a tear-off coupon. Used coupons are stamped. */
function Coupon({ label, hint, used, onUse, Icon }: { label: string; hint: string; used: boolean; onUse?: () => void; Icon: typeof Users }) {
  const live = !!onUse && !used;
  return (
    <button
      type="button"
      disabled={!live}
      onClick={onUse}
      aria-label={used ? `${label}, already used` : label}
      className={`press relative flex min-h-14 items-stretch overflow-hidden rounded-cut border-[1.5px] text-left ${
        used ? "border-line bg-tint text-muted" : live ? "cut border-ink bg-card" : "border-ink bg-card"
      }`}
    >
      <span className={`flex w-11 shrink-0 items-center justify-center border-r-[1.5px] border-dashed ${used ? "border-line" : "border-ink"}`} style={used ? undefined : { background: NAVY, color: CREAM }}>
        <Icon className="h-5 w-5" strokeWidth={2.4} />
      </span>
      <span className="min-w-0 flex-1 px-2.5 py-1.5">
        <span className={`font-display block text-p-body font-extrabold leading-tight ${used ? "line-through decoration-2" : ""}`}>{label}</span>
        <span className="flex items-center gap-1 truncate text-p-note">
          {used && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />}
          {used ? "Used" : hint}
        </span>
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Question and answers                                                 */
/* ------------------------------------------------------------------ */

/** Seconds left, also shown on the question card so it stays in view while scrolling to the answers. */
function secondsLeft(view: Pub, now: number) {
  const ms = view.pausedLeft !== null ? view.pausedLeft : view.deadline ? Math.max(0, view.deadline - now) : 0;
  return Math.ceil(ms / 1000);
}

function QuestionCard({ view, now }: { view: Pub; now: number }) {
  const q = view.question!;
  const answering = view.phase === "question";
  const secs = secondsLeft(view, now);
  const paused = view.pausedLeft !== null;
  return (
    <motion.section
      key={q.q}
      aria-label="Question"
      initial={{ rotateX: -18, y: -10, opacity: 0 }}
      animate={{ rotateX: 0, y: 0, opacity: 1, transition: spring.settle }}
      className="cut relative rounded-soft p-4 pb-5"
      style={{ background: NAVY, color: CREAM }}
    >
      <div className="flex items-center justify-between text-p-note font-bold uppercase tracking-[0.16em] opacity-80">
        <span>
          Question {view.rung + 1}
          {view.level && ` · ${LEVEL_NAME[view.level]}`}
        </span>
        {answering && (
          <span
            aria-hidden
            className={`rounded-full border-[1.5px] px-2.5 py-0.5 normal-case tabular-nums tracking-normal ${!paused && secs <= 5 ? "border-paper bg-vermilion text-paper opacity-100" : "border-paper/60"}`}
          >
            {paused ? "Paused" : `${secs}s`}
          </span>
        )}
      </div>
      {q.news && <p className="mt-1 text-p-note font-semibold opacity-80">{q.news}</p>}
      <h2 className="font-display mt-2 text-[1.4rem] font-extrabold leading-snug text-balance">{q.q}</h2>
      <div aria-hidden className="absolute inset-x-3 -bottom-[7px] h-2 rounded-b-[4px] border-x-[1.5px] border-b-[1.5px] border-ink" style={{ background: NAVY_DEEP }} />
    </motion.section>
  );
}

function Option({
  i,
  text,
  removed,
  picked,
  correct,
  onPick,
}: {
  i: number;
  text: string;
  removed: boolean;
  /** This is the answer that was locked (by the hot seat, or by me in the audience). */
  picked: boolean;
  /** null until the answer is revealed. */
  correct: number | null;
  onPick?: () => void;
}) {
  const look = OPTION_LOOK[i];
  const revealed = correct !== null;
  const isRight = revealed && correct === i;
  const isWrongPick = revealed && picked && !isRight;
  if (removed) {
    return (
      <div className="flex min-h-14 items-center gap-3 rounded-cut border-[1.5px] border-dashed border-line px-3 text-p-note font-semibold text-muted" aria-label={`${look.name}: removed by 50:50`}>
        <ShapeIcon shape={look.shape} fill="transparent" stroke="var(--line)" />
        Removed by 50:50
      </div>
    );
  }
  const dim = revealed && !isRight && !isWrongPick;
  return (
    <motion.button
      type="button"
      disabled={!onPick}
      onClick={onPick}
      aria-pressed={picked}
      aria-label={`${look.name}: ${text}`}
      whileTap={onPick ? { scale: 0.97, x: 1, y: 1, boxShadow: "var(--shadow-btn-pressed)", transition: { duration: dur.pressDown, ease: ease.out } } : undefined}
      animate={{ opacity: dim ? 0.4 : 1, rotate: picked && !revealed ? -0.8 : 0 }}
      transition={spring.select}
      className="cut relative flex min-h-[3.75rem] w-full items-center gap-3 rounded-cut px-3 py-2 text-left"
      style={{ background: look.color, color: look.on, outline: picked ? `3px solid ${INK}` : undefined, outlineOffset: 2 }}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-paper">
        <ShapeIcon shape={look.shape} fill={look.color} size={20} />
      </span>
      <span className="font-display min-w-0 flex-1 text-p-lead font-extrabold leading-tight">{text}</span>
      {(picked || isRight) && (
        <motion.span
          key={isRight ? "right" : isWrongPick ? "wrong" : "lock"}
          className="pointer-events-none -my-2 shrink-0 origin-right"
          initial={{ scale: 1.6, opacity: 0, rotate: -18 }}
          animate={{ scale: 0.62, opacity: 1, rotate: -10, transition: { duration: 0.22, ease: ease.out } }}
        >
          <span className="inline-block rounded-cut bg-paper">
            <Stamp tone={isRight ? "leaf" : isWrongPick ? "vermilion" : "ink"}>{isRight ? "Right" : isWrongPick ? "Wrong" : "Lock"}</Stamp>
          </span>
        </motion.span>
      )}
    </motion.button>
  );
}

/** Ask the Family: how the audience voted, only for options still on the card. */
function FamilyBars({ counts, removed }: { counts: number[]; removed: number[] }) {
  const shown = counts.map((c, i) => ({ c, i })).filter(({ i }) => !removed.includes(i));
  const total = shown.reduce((a, b) => a + b.c, 0);
  return (
    <section aria-label="Ask the Family results" className="cut rounded-cut bg-card p-3">
      <div className="font-display text-p-body font-extrabold">What the family said</div>
      {total === 0 && <p className="mt-1 text-p-note text-muted">No votes yet. Bars appear here as the audience answers.</p>}
      <ul className={`mt-2 space-y-1.5 ${total === 0 ? "hidden" : ""}`}>
        {shown.map(({ c, i }) => {
          const pct = total ? Math.round((c / total) * 100) : 0;
          const look = OPTION_LOOK[i];
          return (
            <li key={i} className="flex items-center gap-2">
              <ShapeIcon shape={look.shape} fill={look.color} size={18} />
              <div className="h-5 flex-1 overflow-hidden rounded-[3px] border-[1.5px] border-ink bg-paper">
                <motion.div className="h-full" style={{ background: look.color }} initial={{ width: 0 }} animate={{ width: `${pct}%`, transition: { duration: dur.reveal, ease: ease.expo } }} />
              </div>
              <span className="w-10 text-right text-p-note font-bold tabular-nums">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Standings                                                            */
/* ------------------------------------------------------------------ */

function Standings({ view, players, me }: { view: Pub; players: Player[]; me: Player }) {
  const rows = players
    .filter((p) => p.id in view.scores || p.connected)
    .map((p) => ({ p, best: view.best[p.id] ?? 0, bonus: view.bonus[p.id] ?? 0, total: view.best[p.id] ?? 0, played: view.played.includes(p.id) }))
    .sort((a, b) => b.total - a.total || a.p.name.localeCompare(b.p.name));
  const places = sharedPlaces(rows.map((r) => r.total));
  return (
    <section aria-label="Standings" className="mt-6">
      <h3 className="text-p-note font-bold uppercase tracking-[0.16em] text-muted">Score board · hot-seat level</h3>
      <ul className="mt-2 border-t-[1.5px] border-ink">
        {rows.map(({ p, best, bonus, total, played }, i) => (
          <motion.li
            key={p.id}
            layout
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: p.connected ? 1 : 0.5, y: 0, transition: { duration: dur.screen, ease: ease.out, delay: staggerDelay(i) } }}
            className="flex items-center gap-3 border-b-[1.5px] border-line py-2"
          >
            <span className="w-5 text-p-note font-bold text-muted tabular-nums">{places[i]}</span>
            <Sticker id={p.avatar} size={32} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-p-body font-bold">
                {p.name} {p.id === me.id && <span className="text-p-note font-semibold text-muted">you</span>}
              </span>
              <span className="block text-p-note text-muted">
                {played ? `Hot seat: Level ${best}` : view.phase === "final" ? "Didn’t take the hot seat" : "Hot seat still to come"}
                {bonus > 0 && ` · +${bonus} audience`}
              </span>
            </span>
            <span className="font-display text-p-title font-extrabold tabular-nums">{total}</span>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Host controls                                                        */
/* ------------------------------------------------------------------ */

function HostBar({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Host controls" className="mt-6 border-t-[1.5px] border-dashed border-ink/40 pt-4">
      <h3 className="mb-2 text-p-note font-bold uppercase tracking-[0.16em] text-muted">Host controls</h3>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Phases                                                               */
/* ------------------------------------------------------------------ */

function PickStage({ view, players, me, isHost, hostAct }: PhoneProps<Pub, Priv>) {
  const online = players.filter((p) => p.connected);
  if (isHost) {
    return (
      <div>
        <h1 className="text-p-show font-extrabold leading-none">Who’s in the hot seat?</h1>
        <p className="mt-2 text-p-body text-muted">Tap a player. Everyone else plays along quietly from the audience for bonus points.</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {online.map((p, i) => {
            const played = view.played.includes(p.id);
            return (
              <motion.button
                key={p.id}
                type="button"
                onClick={() => hostAct("hotseat", p.id)}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: { duration: dur.screen, ease: ease.out, delay: staggerDelay(i) } }}
                whileTap={{ scale: 0.96, transition: { duration: dur.pressDown } }}
                className="cut relative flex min-h-[8.5rem] flex-col items-center justify-center gap-2 rounded-soft bg-card p-3 text-center"
                style={{ rotate: `${[-1.2, 0.8, -0.5, 1.1][i % 4]}deg` }}
              >
                <Sticker id={p.avatar} size={60} />
                <span className="font-display w-full truncate text-p-lead font-extrabold">{p.id === me.id ? `${p.name} (you)` : p.name}</span>
                <span className="text-p-note font-semibold text-muted">{played ? `Before: Level ${view.best[p.id] ?? 0}` : "Hasn’t played yet"}</span>
              </motion.button>
            );
          })}
        </div>
        <Standings view={view} players={players} me={me} />
        {view.played.length > 0 && (
          <HostBar>
            <PaperButton tone="paper" onClick={() => hostAct("final")}>
              <Flag className="h-4 w-4" /> End game — show result
            </PaperButton>
          </HostBar>
        )}
      </div>
    );
  }
  return (
    <div>
      <div className="cut flex items-center gap-4 rounded-soft p-4" style={{ background: NAVY, color: CREAM }}>
        <Armchair className="breathe h-12 w-12 shrink-0" strokeWidth={1.8} />
        <div>
          <h1 className="font-display text-p-title font-extrabold leading-tight">The host is picking the hot seat…</h1>
          <p className="mt-1 text-p-body opacity-85">It could be you! Stay ready.</p>
        </div>
      </div>
      <Standings view={view} players={players} me={me} />
    </div>
  );
}

function LevelStage({ view, players, me, send, isHost, hostAct }: PhoneProps<Pub, Priv>) {
  const isHot = view.hotSeat === me.id;
  const hot = players.find((p) => p.id === view.hotSeat);
  return (
    <div>
      {isHot ? (
        <>
          <motion.div
            initial={{ scale: 0.85, rotate: -4, opacity: 0 }}
            animate={{ scale: 1, rotate: -1.2, opacity: 1, transition: spring.settle }}
            className="cut flex items-center gap-4 rounded-soft p-4"
            style={{ background: NAVY, color: CREAM }}
          >
            <Armchair className="h-12 w-12 shrink-0" strokeWidth={1.8} />
            <div>
              <h1 className="font-display text-p-title font-extrabold leading-tight">You’re in the hot seat!</h1>
              <p className="mt-0.5 text-p-body opacity-85">All eyes on you. Good luck!</p>
            </div>
          </motion.div>
          <p className="mt-5 text-p-lead">Pick your level. All your questions will be at this level.</p>
          <div className="mt-5 space-y-3">
            {LEVELS.map(({ id, name, hint, Icon }, i) => (
              <motion.button
                key={id}
                type="button"
                onClick={() => send("level", id)}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0, transition: { duration: dur.screen, ease: ease.out, delay: staggerDelay(i, 0.15) } }}
                whileTap={{ scale: 0.97, transition: { duration: dur.pressDown } }}
                className="cut flex min-h-[4.5rem] w-full items-center gap-4 rounded-soft bg-card px-4 text-left"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink" style={{ background: NAVY, color: CREAM }}>
                  <Icon className="h-6 w-6" strokeWidth={2.2} />
                </span>
                <span>
                  <span className="font-display block text-p-lead font-extrabold">{name}</span>
                  <span className="block text-p-note text-muted">{hint}</span>
                </span>
              </motion.button>
            ))}
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center text-center">
          <span className="breathe mt-4 inline-block">
            <Sticker id={hot?.avatar} size={88} tilt={-5} />
          </span>
          <h1 className="mt-4 text-p-title font-extrabold">{hot?.name ?? "Someone"} is in the hot seat!</h1>
          <p className="mt-1 text-p-body text-muted">Picking a level… You’re in the audience: +1 bonus for each right answer.</p>
          {hot && !hot.connected && <p className="mt-3 text-p-note font-semibold text-vermilion">{hot.name}’s phone is disconnected. They’ll be skipped soon.</p>}
        </div>
      )}
      {isHost && (
        <HostBar>
          <div className="text-p-note text-muted">Wrong person? Seat someone else:</div>
          <div className="flex flex-wrap gap-2">
            {players
              .filter((p) => p.connected && p.id !== view.hotSeat)
              .map((p) => (
                <button key={p.id} type="button" onClick={() => hostAct("hotseat", p.id)} className="press flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-line bg-card py-1 pl-1 pr-3 text-p-body font-bold">
                  <Sticker id={p.avatar} size={30} /> {p.name}
                </button>
              ))}
          </div>
          <SkipButton hostAct={hostAct} name={hot?.name} />
        </HostBar>
      )}
    </div>
  );
}

function SkipButton({ hostAct, name }: { hostAct: PhoneProps<Pub, Priv>["hostAct"]; name?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PaperButton tone="paper" onClick={() => setOpen(true)}>
        <SkipForward className="h-4 w-4" /> Skip hot seat
      </PaperButton>
      <PaperSheet open={open} onClose={() => setOpen(false)} title={`Skip ${name ?? "this player"}?`}>
        <p className="text-p-body text-muted">Their score stays the same. You can pick the next hot seat.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PaperButton tone="paper" size="lg" onClick={() => setOpen(false)}>
            Cancel
          </PaperButton>
          <PaperButton
            tone="vermilion"
            size="lg"
            onClick={() => {
              hostAct("skip");
              setOpen(false);
            }}
          >
            Skip
          </PaperButton>
        </div>
      </PaperSheet>
    </>
  );
}

function PlayStage({ view, priv, players, me, send, now, isHost, hostAct }: PhoneProps<Pub, Priv>) {
  const [quitOpen, setQuitOpen] = useState(false);
  const isHot = view.hotSeat === me.id;
  const hot = players.find((p) => p.id === view.hotSeat);
  const q = view.question!;
  const answering = view.phase === "question";
  const revealed = view.phase === "reveal" ? view.answer : null;
  const mine = priv?.myAnswer ?? null;
  const right = revealed !== null && view.hotAnswer === revealed;
  const lastRung = view.rung === LADDER - 1;

  const pick = (i: number) => {
    if (isHot && answering) send("answer", i);
    else if (!isHot && mine === null && answering) send("audience", i);
  };
  // Audience answers close with the lock, same as the hot seat's.
  const canPick = answering && (isHot || mine === null);

  return (
    <div>
      {/* Who's playing and where they are on the ladder */}
      <div className="flex items-center gap-3">
        <Sticker id={hot?.avatar} size={40} />
        <div className="min-w-0 flex-1">
          <div className="font-display truncate text-p-body font-extrabold leading-tight">{isHot ? "You’re in the hot seat" : `${hot?.name ?? "Someone"} in the hot seat`}</div>
          <div className="text-p-note text-muted">
            Level {view.rung + 1} of {LADDER} · safe at {SAFE}
          </div>
        </div>
        {!isHot && <span className="rounded-cut border-[1.5px] border-ink bg-turmeric px-2 py-0.5 text-p-note font-bold text-ink">Audience</span>}
      </div>
      <div className="mt-3">
        <Ladder rung={view.rung} phase={view.phase} />
      </div>

      {answering && (
        <div className="mt-3">
          <Timer view={view} now={now} />
        </div>
      )}

      <div className="mt-4">
        <QuestionCard view={view} now={now} />
      </div>

      <div className="mt-5 grid gap-2.5">
        {q.options.map((text, i) => (
          <Option
            key={i}
            i={i}
            text={text}
            removed={view.removed.includes(i)}
            picked={isHot ? view.hotAnswer === i : mine === i}
            correct={revealed}
            onPick={canPick ? () => pick(i) : undefined}
          />
        ))}
      </div>

      {/* What's happening, in words */}
      <div aria-live="polite" className="mt-4 min-h-6 text-center">
        {view.phase === "question" &&
          (isHot ? (
            <p className="text-p-body text-muted">Think before you tap — your answer locks right away.</p>
          ) : mine === null ? (
            <p className="text-p-body text-muted">Answer quietly: +1 bonus if you’re right.</p>
          ) : (
            <p className="text-p-body font-semibold">Your answer is locked. {hot?.name ?? "Hot seat"} is still thinking…</p>
          ))}
        {view.phase === "locked" && (
          <p className="text-p-body font-semibold">{isHot ? "Locked! The host will reveal it." : `${hot?.name ?? "Hot seat"} locked an answer. Hold your breath…`}</p>
        )}
        {view.phase === "locked" && !isHot && mine === null && <p className="mt-1 text-p-note font-semibold text-muted">Locked in. Too late to answer.</p>}
        {view.phase === "reveal" && (
          <>
            {!isHot && <p className="mb-1 text-p-note font-bold uppercase tracking-[0.14em] text-muted">{hot?.name ?? "Hot seat"}’s answer</p>}
            <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1, transition: spring.settle }} className="inline-block">
              <VerdictSlip tone={view.timedOut ? "ink" : right ? "leaf" : "vermilion"} seed={view.rung + 3} tilt={-3}>
                {view.timedOut ? "Time’s up!" : right ? (lastRung ? "Champion!" : "Sahi jawab!") : "Wrong answer"}
              </VerdictSlip>
            </motion.div>
          </>
        )}
        {view.phase === "reveal" && !isHot && (
          <p className="mt-3 text-p-body font-semibold">
            {mine === null ? "You didn’t answer from the audience this time." : mine === revealed ? "Your audience answer was right too: +1 bonus!" : "Your audience answer was wrong. Next question!"}
          </p>
        )}
        {view.phase === "reveal" && !right && (
          <p className="mt-2 text-p-body text-muted">{view.rung >= SAFE ? `Saved by the safe level: Level ${SAFE} is yours.` : "Didn’t reach the safe level, so Level 0 this time."}</p>
        )}
      </div>

      {/* Lifelines belong to the hot seat; the audience sees their effect (struck options, vote bars) instead. */}
      {isHot && view.phase !== "reveal" && (
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <Coupon label="50:50" hint="Remove two wrong" used={view.lifelines.fifty} Icon={Flag} onUse={answering ? () => send("fifty") : undefined} />
          <Coupon label="Family vote" hint="Ask the audience" used={view.lifelines.family} Icon={Users} onUse={answering ? () => send("family") : undefined} />
        </div>
      )}
      {view.family && <div className="mt-4">{<FamilyBars counts={view.family} removed={view.removed} />}</div>}

      {isHot && answering && (
        <button type="button" onClick={() => setQuitOpen(true)} className="press mx-auto mt-5 flex min-h-11 items-center gap-2 text-p-body font-semibold underline decoration-line decoration-2 underline-offset-4">
          Stop here and keep Level {view.rung}
        </button>
      )}

      {isHost && (
        <HostBar>
          {view.phase === "locked" && (
            <PaperButton size="lg" onClick={() => hostAct("reveal")}>
              <Check className="h-5 w-5" /> Reveal answer
            </PaperButton>
          )}
          {view.phase === "reveal" && right && !lastRung && (
            <PaperButton size="lg" onClick={() => hostAct("next")}>
              <SkipForward className="h-5 w-5" /> Next question
            </PaperButton>
          )}
          {view.phase === "reveal" && (!right || lastRung) && (
            <PaperButton size="lg" onClick={() => hostAct("finish")}>
              <Trophy className="h-5 w-5" /> See result
            </PaperButton>
          )}
          {view.phase === "question" && (
            <PaperButton tone="paper" onClick={() => hostAct("pause")}>
              {view.pausedLeft !== null ? (
                <>
                  <Play className="h-4 w-4" /> Resume timer
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" /> Pause timer
                </>
              )}
            </PaperButton>
          )}
          {view.phase !== "reveal" && <SkipButton hostAct={hostAct} name={hot?.name} />}
          {hot && !hot.connected && (
            <p className="text-p-note font-semibold text-vermilion">
              {view.phase === "reveal" ? `${hot.name}’s phone is disconnected. Their result is saved and the next pick comes up in 10 seconds.` : `${hot.name}’s phone is disconnected. Auto-skip in 10 seconds.`}
            </p>
          )}
        </HostBar>
      )}

      <PaperSheet open={quitOpen} onClose={() => setQuitOpen(false)} title="Quit the game?">
        <p className="text-p-body">
          You’ll leave with <b>Level {view.rung}</b>. If you go on and get one wrong, you’ll only get {view.rung >= SAFE ? `Level ${SAFE}` : "Level 0"}.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PaperButton tone="paper" size="lg" onClick={() => setQuitOpen(false)}>
            Keep playing
          </PaperButton>
          <PaperButton
            tone="vermilion"
            size="lg"
            onClick={() => {
              send("quit");
              setQuitOpen(false);
            }}
          >
            Stop here
          </PaperButton>
        </div>
      </PaperSheet>
    </div>
  );
}

function OverStage({ view, players, me, isHost, hostAct }: PhoneProps<Pub, Priv>) {
  const r = view.result!;
  const who = players.find((p) => p.id === r.playerId);
  const mine = r.playerId === me.id;
  const everyone = players.filter((p) => p.connected);
  const allPlayed = everyone.length > 0 && everyone.every((p) => view.played.includes(p.id));
  const title =
    r.how === "champion"
      ? mine ? "You’re the Champion!" : `${who?.name ?? "Someone"} is Champion!`
      : r.how === "quit"
        ? `${mine ? "You" : who?.name ?? "Someone"} stopped at Level ${r.won}`
        : `${mine ? "You" : who?.name ?? "Someone"} reached Level ${r.won}`;
  const line =
    r.how === "champion"
      ? "All 10 levels cleared! Amazing."
      : r.how === "quit"
        ? "Smart move to walk away."
        : r.won
          ? `Wrong answer, but safe level ${SAFE} saved you.`
          : "Wrong answer. Next time for sure!";
  return (
    <div>
      <div className="flex flex-col items-center text-center">
        <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: spring.settle }}>
          <Sticker id={who?.avatar} size={84} tilt={-5} />
        </motion.div>
        <h1 aria-live="polite" className="mt-4 text-p-show font-extrabold leading-none text-balance">
          {title}
        </h1>
        <p className="mt-2 text-p-lead text-muted">{line}</p>
        <motion.div className="mt-4" initial={{ scale: 1.6, opacity: 0, rotate: -16 }} animate={{ scale: 1, opacity: 1, rotate: -6, transition: { delay: 0.35, duration: 0.22, ease: ease.out } }}>
          <Stamp tone={r.how === "champion" ? "leaf" : r.how === "quit" ? "ink" : "vermilion"}>{r.how === "champion" ? "Champion" : r.how === "quit" ? "Stopped" : "Out"}</Stamp>
        </motion.div>
      </div>
      {allPlayed && <p className="mt-6 rounded-cut border-[1.5px] border-ink bg-turmeric px-3 py-2 text-center text-p-body font-bold text-ink">Everyone’s had the hot seat! Final result time.</p>}
      <Standings view={view} players={players} me={me} />
      {isHost ? (
        <HostBar>
          {allPlayed ? (
            <PaperButton size="lg" onClick={() => hostAct("nextSeat")}>
              <Trophy className="h-5 w-5" /> Show final result
            </PaperButton>
          ) : (
            <>
              <PaperButton size="lg" onClick={() => hostAct("nextSeat")}>
                <Armchair className="h-5 w-5" /> Next hot seat
              </PaperButton>
              <PaperButton tone="paper" onClick={() => hostAct("final")}>
                <Flag className="h-4 w-4" /> End game — show result
              </PaperButton>
            </>
          )}
        </HostBar>
      ) : (
        <p className="mt-6 text-center text-p-body text-muted">The host will pick the next hot seat…</p>
      )}
    </div>
  );
}

/** The whole game is over: a small podium of hot-seat levels, the best audience player, the full board, and play-again for the host. */
function FinalStage({ view, players, me, isHost, hostAct }: PhoneProps<Pub, Priv>) {
  const k = kbcStandings(view, players);
  const top = k.seat.slice(0, 3);
  const order = [1, 0, 2].filter((i) => top[i]);
  const heights = [116, 84, 60];
  const delays = [0.9, 0.5, 0.1];
  const crowned = new Set(k.champions.map((r) => r.p.id));
  const mine = k.seat.find((r) => r.p.id === me.id);
  const headline = !k.champions.length
    ? "No champion this time"
    : k.champions.length > 1
      ? `Joint Champions: ${k.champions.map((r) => (r.p.id === me.id ? "you" : r.p.name)).join(" & ")}!`
      : k.champions[0].p.id === me.id
        ? "You’re the Champion!"
        : `${k.champions[0].p.name} is the Champion!`;
  return (
    <div>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 1.4, duration: dur.screen, ease: ease.out } }} className="text-center">
        <p className="text-p-note font-bold uppercase tracking-[0.18em] text-muted">Game over</p>
        <h1 aria-live="polite" className="mt-1 text-p-show font-extrabold leading-none text-balance">
          {headline}
        </h1>
        {mine ? (
          <p className="mt-2 text-p-body text-muted">
            You came {ordinal(mine.place)} · hot seat Level {mine.level}
          </p>
        ) : (
          <p className="mt-2 text-p-body text-muted">You played from the audience this game.</p>
        )}
        {k.bestAudience && (
          <p className="mx-auto mt-3 w-fit rounded-full border-[1.5px] border-line bg-card px-3 py-1 text-p-note font-bold">
            Best audience: {k.bestAudience.players.map((p) => (p.id === me.id ? "you" : p.name)).join(", ")} · +{k.bestAudience.points}
          </p>
        )}
      </motion.div>
      <div className="mt-6 flex items-end justify-center gap-3 border-b-[1.5px] border-ink">
        {order.map((i) => {
          const r = top[i];
          const first = crowned.has(r.p.id);
          return (
            <div key={r.p.id} className="flex w-[30%] flex-col items-center">
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: delays[i] + 0.25, ...spring.settle } }} className="flex flex-col items-center">
                {first && <Trophy className="mb-1 h-6 w-6 text-turmeric-ink" />}
                <Sticker id={r.p.avatar} size={i === 0 ? 56 : 46} tilt={i === 0 ? -5 : 4} />
                <span className="mt-1 max-w-full truncate text-p-body font-bold">{r.p.name}</span>
              </motion.div>
              <motion.div
                className="cut mt-1 flex w-full flex-col items-center justify-start rounded-t-cut pt-2"
                style={{ background: first ? NAVY : "var(--paper)", color: first ? CREAM : INK }}
                initial={{ height: 0 }}
                animate={{ height: heights[i], transition: { delay: delays[i], duration: dur.reveal, ease: ease.expo } }}
              >
                <span className="font-display text-p-title font-extrabold tabular-nums">{r.level}</span>
                <span className="text-p-note font-bold uppercase tracking-wider opacity-75">{ordinal(r.place)}</span>
              </motion.div>
            </div>
          );
        })}
      </div>
      <Standings view={view} players={players} me={me} />
      {isHost ? (
        <HostBar>
          <PaperButton size="lg" onClick={() => hostAct("again")}>
            <Armchair className="h-5 w-5" /> Play again
          </PaperButton>
          <p className="text-p-note text-muted">Another game? Tap Home at the top.</p>
        </HostBar>
      ) : (
        <p className="mt-6 text-center text-p-body text-muted">The host will pick the next game…</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Phone                                                                */
/* ------------------------------------------------------------------ */

export function Phone(props: PhoneProps<Pub, Priv>) {
  const { view, priv, me } = props;
  const sfx = useSfx();
  const isHot = view.hotSeat === me.id;

  useOnChange(view.phase, (next) => {
    if (next === "level" && isHot) sfx.mine("turn", [60, 40, 60]);
    if (next === "question") sfx.shared("whoosh");
    if (next === "reveal") {
      sfx.shared("reveal");
      const right = view.answer !== null && view.hotAnswer === view.answer;
      if (isHot) {
        if (right) sfx.mine("ding", [40]);
        else sfx.mine("buzz", [200]);
      } else if (priv?.myAnswer !== null && priv?.myAnswer !== undefined) {
        if (priv.myAnswer === view.answer) sfx.mine("ding", [30]);
      }
    }
    if (next === "final") {
      sfx.shared("fanfare");
      celebrate();
    }
    if (next === "over" && view.result?.how === "champion") {
      sfx.shared("fanfare");
      celebrate();
    }
  });
  useOnChange(view.rung, (n, p) => {
    if (n > p) sfx.shared("whoosh");
  });

  const stageKey =
    view.phase === "pick" ? "pick" : view.phase === "level" ? `level-${view.hotSeat}` : view.phase === "over" ? "over" : view.phase === "final" ? "final" : `play-${view.hotSeat}`;
  const stage =
    view.phase === "pick" ? (
      <PickStage {...props} />
    ) : view.phase === "level" ? (
      <LevelStage {...props} />
    ) : view.phase === "final" ? (
      <FinalStage {...props} />
    ) : view.phase === "over" && view.result ? (
      <OverStage {...props} />
    ) : view.question ? (
      <PlayStage {...props} />
    ) : (
      <PickStage {...props} />
    );

  return (
    <MotionConfig reducedMotion="user">
      <InkDefs />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={stageKey} {...screenIn} className="overflow-x-clip pb-2">
          {stage}
        </motion.div>
      </AnimatePresence>
    </MotionConfig>
  );
}
