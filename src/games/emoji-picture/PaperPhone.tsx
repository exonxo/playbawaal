"use client";
import confetti from "canvas-confetti";
import { Eye, Film, Lightbulb, MapPin, Music, Quote, Shapes, Send, SkipForward, Sparkles, Trophy, Tv, UserRound, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CountUp, PaperButton, PaperSheet, Sticker } from "@/components/paper/Paper";
import { dur, ease, screenIn, spring } from "@/components/paper/motion";
import { InkDefs, Stamp } from "@/components/paper/objects";
import { celebrate } from "@/lib/celebrate";
import { playerColor } from "@/lib/colors";
import { useOnChange, useSfx } from "@/lib/roomAudio";
import type { PhoneProps, Player } from "@/lib/types";
import type { EmojiCategory } from "@/lib/suggest/emoji-category";
import { POINTS, type Pub } from "./shared";
import { ordinal, placeOf, sharedPlaces } from "@/lib/results";

/** Emoji Picture's paper colour: sky blue. */
const SKY = "#8cc8f0";
const SKY_DEEP = "#1f5f8b";
const NOTE = "#fff3a8";

const CATEGORY_ICON: Record<string, LucideIcon> = {
  Movie: Film,
  Food: UtensilsCrossed,
  Place: MapPin,
  Festival: Sparkles,
  Phrase: Quote,
  Cartoon: Tv,
  Sport: Trophy,
  Song: Music,
  Person: UserRound,
  Thing: Shapes,
};

/** What to ask for, per category (shared with the server's category check). */
/** What the answer box asks, per category (English UI; the shared Hinglish map lives in lib/suggest). */
const ASK_EN: Record<EmojiCategory, string> = {
  Movie: "Which movie?",
  Food: "Which dish?",
  Place: "Which place?",
  Festival: "Which festival?",
  Phrase: "Which saying?",
  Cartoon: "Which cartoon?",
  Sport: "Which sport?",
  Song: "Which song?",
  Person: "Who is it?",
  Thing: "What is it?",
};
const ASK: Record<string, string> = ASK_EN;

function ranked(players: Player[], scores: Record<string, number>) {
  return players
    .filter((p) => p.id in scores)
    .map((p) => ({ p, s: scores[p.id] ?? 0 }))
    .sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name));
}

function pointsFor(rank: number) {
  return POINTS[rank] ?? 1;
}

/** A small burst from the answer strip — quieter than the end-of-game confetti. */
function smallConfetti(color: string) {
  try {
    confetti({ particleCount: 28, spread: 55, startVelocity: 26, gravity: 1.1, scalar: 0.8, ticks: 90, origin: { x: 0.5, y: 0.62 }, colors: [color, SKY, "#f2b632"], disableForReducedMotion: true });
  } catch {}
}

/* ------------------------------------------------------------------ */
/* Top bar: progress pips + my score                                    */
/* ------------------------------------------------------------------ */

/** My score; counts up when it changes. */
function ScoreTick({ score }: { score: number }) {
  const prev = useRef(score);
  const from = prev.current;
  useEffect(() => {
    prev.current = score;
  }, [score]);
  return <CountUp key={score} from={from} to={score} />;
}

function TopBar({ idx, total, score, onScores }: { idx: number; total: number; score: number; onScores: () => void }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <div>
        <div className="font-display text-p-title font-extrabold leading-none">
          Card {idx + 1}
          <span className="text-p-lead font-bold text-muted"> / {total}</span>
        </div>
        <div className="mt-1.5 flex gap-1" aria-hidden>
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full border border-ink transition-colors duration-300"
              style={{ width: total > 10 ? 10 : 14, background: i < idx ? "var(--ink)" : i === idx ? SKY : "transparent" }}
            />
          ))}
        </div>
      </div>
      <button
        onClick={onScores}
        aria-label={`Your score: ${score}. Show all scores`}
        className="press flex h-11 items-center gap-1.5 rounded-cut border-[1.5px] border-ink/25 px-2.5 text-p-body font-bold"
      >
        <Trophy className="h-4 w-4 text-turmeric-ink" strokeWidth={2.4} /> <ScoreTick score={score} />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Timer                                                                */
/* ------------------------------------------------------------------ */

/** A paper measuring strip that shortens; calm until the last five seconds. */
function TimeStrip({ deadline, seconds, now }: { deadline: number; seconds: number; now: number }) {
  const left = Math.max(0, deadline - now);
  const secs = Math.ceil(left / 1000);
  const pct = Math.max(0, Math.min(100, (left / (seconds * 1000)) * 100));
  const low = secs <= 5;
  return (
    <div role="timer" aria-label={`${secs} seconds left`} className="flex items-center gap-3">
      <div className="h-3 flex-1 overflow-hidden rounded-full border-[1.5px] border-ink bg-paper">
        <div className="h-full" style={{ width: `${pct}%`, background: low ? "var(--vermilion)" : SKY, transition: "width 0.3s linear, background-color 0.3s" }} />
      </div>
      <span className={`font-display w-10 text-right text-p-title font-extrabold tabular-nums ${low ? "text-vermilion" : ""}`}>{secs}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The flash card                                                       */
/* ------------------------------------------------------------------ */

function emojiSize(emojis: string) {
  const n = [...emojis.replace(/\s/g, "")].length;
  return n <= 3 ? "5rem" : n <= 4 ? "4.25rem" : n <= 6 ? "3.4rem" : "2.8rem";
}

/**
 * The puzzle on a flash card with a category tab. `flipped` turns it over to
 * show the answer; the swap happens at the halfway point of the turn. The
 * cards left in the round sit underneath as a thinning stack.
 */
function FlashCard({ view }: { view: Pub }) {
  const reduce = useReducedMotion();
  const flipped = view.phase === "reveal";
  const Icon = CATEGORY_ICON[view.category] ?? Sparkles;
  const under = Math.min(3, view.total - view.idx - 1);
  const face = "absolute inset-0 flex flex-col items-center justify-center rounded-soft border-[1.5px] border-ink px-4 text-center";
  return (
    <motion.div
      className="relative pt-7"
      initial={{ opacity: 0, y: -28, rotate: -5 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ ...spring.settle, opacity: { duration: 0.18 } }}
    >
      {/* Category tab, like a divider in a card box */}
      <div
        className="absolute left-4 top-0 z-0 flex h-9 items-center gap-1.5 rounded-t-[10px] border-[1.5px] border-b-0 border-ink px-3 text-p-note font-bold uppercase tracking-[0.14em] text-ink"
        style={{ background: SKY }}
      >
        <Icon className="h-4 w-4" strokeWidth={2.4} /> {view.category}
      </div>

      <div className="relative h-64" style={{ perspective: 1100 }}>
        {/* The rest of the deck */}
        {Array.from({ length: under }, (_, i) => (
          <div
            key={i}
            aria-hidden
            className="absolute inset-0 rounded-soft border-[1.5px] border-ink bg-paper"
            style={{ transform: `translate(${(under - i) * 3}px, ${(under - i) * 4}px) rotate(${(i % 2 ? -1 : 1) * (under - i) * 0.5}deg)` }}
          />
        ))}

        {reduce ? (
          <div className="relative h-full">
            <div className={`${face} bg-paper transition-opacity duration-200`} style={{ opacity: flipped ? 0 : 1 }} aria-hidden={flipped}>
              <Front view={view} />
            </div>
            <div className={`${face} transition-opacity duration-200`} style={{ background: SKY, opacity: flipped ? 1 : 0 }} aria-hidden={!flipped}>
              <Back view={view} />
            </div>
          </div>
        ) : (
          <motion.div
            className="relative h-full"
            style={{ transformStyle: "preserve-3d" }}
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ duration: dur.reveal, ease: ease.out }}
          >
            <div className={`${face} bg-paper`} style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", boxShadow: "var(--hi), var(--lift-2)" }} aria-hidden={flipped}>
              <Front view={view} />
            </div>
            <div
              className={face}
              style={{ background: SKY, transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", boxShadow: "var(--hi), var(--lift-2)" }}
              aria-hidden={!flipped}
            >
              <Back view={view} />
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

function Front({ view }: { view: Pub }) {
  return (
    <>
      {/* Printed frame, like a card from a boxed set */}
      <span aria-hidden className="pointer-events-none absolute inset-2 rounded-[9px] border-[1.5px]" style={{ borderColor: SKY }} />
      <span className="absolute left-5 top-3.5 font-display text-p-body font-extrabold tabular-nums" style={{ color: SKY_DEEP }} aria-hidden>
        {view.idx + 1}
      </span>
      <span className="absolute bottom-3.5 right-5 rotate-180 font-display text-p-body font-extrabold tabular-nums" style={{ color: SKY_DEEP }} aria-hidden>
        {view.idx + 1}
      </span>
      {/* The puzzle itself: the only emojis in the app. */}
      <div role="img" aria-label={`Emoji puzzle: ${view.emojis}`} className="leading-[1.15] tracking-[0.08em]" style={{ fontSize: emojiSize(view.emojis) }}>
        {view.emojis}
      </div>
    </>
  );
}

function Back({ view }: { view: Pub }) {
  return (
    <>
      <div className="text-p-note font-bold uppercase tracking-[0.18em]" style={{ color: SKY_DEEP }}>
        Answer
      </div>
      <div className="font-display mt-1 text-p-show font-extrabold text-balance text-ink">{view.answer ?? ""}</div>
      <div className="mt-3 text-[1.6rem] leading-none tracking-[0.08em] opacity-90" aria-hidden>
        {view.emojis}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Hint: a sticky note                                                  */
/* ------------------------------------------------------------------ */

function HintNote({ hint }: { hint: string }) {
  return (
    <motion.div
      className="cut relative z-10 -mt-4 ml-auto mr-2 flex w-[78%] items-start gap-2 rounded-cut px-3 py-2.5 text-ink"
      style={{ background: NOTE }}
      initial={{ opacity: 0, y: -18, rotate: 8, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, rotate: 1.5, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: dur.screenExit, ease: ease.in } }}
      transition={spring.settle}
    >
      <Lightbulb className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={2.4} />
      <div className="leading-tight">
        <div className="text-p-note font-bold uppercase tracking-[0.14em]">Hint</div>
        <div className="text-p-lead font-semibold">{hint}</div>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Answering: a strip of ruled paper                                    */
/* ------------------------------------------------------------------ */

function AnswerStrip({
  emojis,
  category,
  tries,
  got,
  points,
  onSubmit,
}: {
  /** Shown small right above the box while typing: with the keyboard open, the big card scrolls away. */
  emojis?: string;
  category: string;
  tries: number;
  got: boolean;
  points: number;
  onSubmit: (t: string) => void;
}) {
  const [value, setValue] = useState("");
  const [last, setLast] = useState("");
  const [typing, setTyping] = useState(false);
  const inputId = useId();
  const msgId = useId();
  const wrong = tries > 0 && !got;

  if (got) {
    return (
      <motion.div className="cut paper-rule relative mt-2 flex min-h-16 items-center rounded-cut bg-paper pl-4 pr-3" initial={{ scale: 0.98 }} animate={{ scale: 1 }} transition={spring.select}>
        <span className="min-w-0 flex-1 truncate font-display text-p-title font-extrabold">{last || "Correct!"}</span>
        <motion.span className="absolute -top-5 right-12 z-10" initial={{ opacity: 0, scale: 2, rotate: -2 }} animate={{ opacity: 1, scale: 1, rotate: -6 }} transition={{ ...spring.settle, delay: 0.08 }}>
          <span className="inline-block bg-bg px-1 py-0.5">
            <Stamp tone="leaf" className="!text-p-body">
              Sahi jawab!
            </Stamp>
          </span>
        </motion.span>
        <motion.span
          className="font-display ml-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-leaf text-p-lead font-extrabold text-paper"
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...spring.settle, delay: 0.3 }}
        >
          +{points}
        </motion.span>
      </motion.div>
    );
  }

  return (
    <div>
      {typing && emojis && (
        <div aria-hidden className="cut mb-2 rounded-cut bg-paper px-3 py-1.5 text-center text-[2rem] leading-tight">
          {emojis}
        </div>
      )}
      <form
        key={tries}
        className={`flex items-stretch gap-2.5 ${wrong ? "shake" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          const v = value.trim();
          if (!v) return;
          setLast(v);
          onSubmit(v);
          setValue("");
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Your answer. {ASK[category] ?? "What is it?"}
        </label>
        <div className={`cut paper-rule flex min-h-16 min-w-0 flex-1 items-center rounded-cut bg-paper ${wrong ? "!border-vermilion" : ""}`}>
          <input
            id={inputId}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => {
              setTyping(true);
              // Keep the clue strip and the box in view above the keyboard.
              const el = e.currentTarget;
              setTimeout(() => el.closest("form")?.parentElement?.scrollIntoView({ block: "end", behavior: "smooth" }), 250);
            }}
            onBlur={() => setTyping(false)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={60}
            placeholder={ASK[category] ?? "What is it?"}
            aria-describedby={wrong ? msgId : undefined}
            className="font-display h-full w-full bg-transparent px-4 text-p-title font-extrabold outline-none placeholder:font-semibold placeholder:text-ink/35"
          />
        </div>
        <PaperButton type="submit" tone="me" aria-label="Send answer" className="!min-h-16 w-16 shrink-0 !px-0">
          <Send className="h-6 w-6" strokeWidth={2.4} />
        </PaperButton>
      </form>
      <p id={msgId} role="status" className={`mt-2 min-h-6 text-p-body font-semibold ${wrong ? "text-vermilion" : "text-muted"}`}>
        {wrong ? (
          <>
            Not quite, try again{last ? <span className="font-normal text-muted"> — it’s not “{last}”</span> : null}
          </>
        ) : (
          "Small spelling mistakes are fine."
        )}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Who has solved it                                                    */
/* ------------------------------------------------------------------ */

function Solvers({ view, players, me, reveal }: { view: Pub; players: Player[]; me: Player; reveal: boolean }) {
  const inGame = players.filter((p) => p.id in view.scores && (p.connected || view.correct.includes(p.id)));
  const solved = view.correct.map((id) => players.find((p) => p.id === id)).filter((p): p is Player => !!p);
  const thinking = inGame.filter((p) => !view.correct.includes(p.id));
  return (
    <section aria-label="Who has solved it">
      <div className="mb-2 flex items-baseline justify-between">
        <h3 className="text-p-note font-semibold uppercase tracking-[0.14em] text-muted">{reveal ? "Who solved it" : "Solved so far"}</h3>
        <span className="text-p-note font-bold tabular-nums">
          {solved.length}/{inGame.length} solved
        </span>
      </div>
      <ul className="flex min-h-[4.5rem] flex-wrap gap-x-3 gap-y-2">
        {solved.map((p, i) => (
          <motion.li
            key={p.id}
            className="flex w-14 flex-col items-center"
            initial={{ opacity: 0, y: -16, scale: 0.5, rotate: -14 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
            transition={spring.settle}
          >
            <span className="relative">
              <Sticker id={p.avatar} size={44} tilt={i % 2 ? 4 : -4} />
              <span className="absolute -right-2 -top-1.5 rounded-cut border-[1.5px] border-ink bg-leaf px-1 text-[0.6875rem] font-bold leading-4 text-paper">+{pointsFor(i)}</span>
            </span>
            <span className={`mt-1 w-full truncate text-center text-p-note font-bold ${p.id === me.id ? "text-me-ink" : ""}`}>{p.id === me.id ? "You" : p.name}</span>
          </motion.li>
        ))}
        {thinking.map((p) => (
          <li key={p.id} className="flex w-14 flex-col items-center opacity-45">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-dashed border-ink">
              <span className={reveal ? "" : "breathe"}>
                <Sticker id={p.avatar} size={30} className="grayscale" />
              </span>
            </span>
            <span className="mt-1 w-full truncate text-center text-p-note font-semibold">{p.id === me.id ? "You" : p.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Scores                                                               */
/* ------------------------------------------------------------------ */

function ScoreList({ rows, meId, from = 0 }: { rows: { p: Player; s: number }[]; meId: string; from?: number }) {
  // Places are worked out over the whole list, so a tie across the podium cut still shares a place.
  const places = sharedPlaces(rows.map((r) => r.s));
  return (
    <ol className="divide-y-[1.5px] divide-ink/10 border-y-[1.5px] border-ink">
      {rows.slice(from).map(({ p, s }, i) => (
        <li key={p.id} className="flex items-center gap-3 px-1 py-2.5">
          <span className="w-5 text-p-body font-semibold tabular-nums text-muted">{places[from + i]}</span>
          <Sticker id={p.avatar} size={36} />
          <span className="min-w-0 flex-1 truncate text-p-lead font-semibold">
            {p.name}
            {p.id === meId && <span className="ml-1.5 text-p-note font-semibold text-muted">you</span>}
          </span>
          <span className="font-display text-p-title font-extrabold tabular-nums">{s}</span>
        </li>
      ))}
    </ol>
  );
}

/** Paper crown for first place. */
function Crown() {
  return (
    <svg aria-hidden width="38" height="24" viewBox="0 0 38 24">
      <path d="M3 21 L1 6 L11 13 L19 2 L27 13 L37 6 L35 21 Z" fill="#f2b632" stroke="var(--ink)" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="19" cy="15" r="2" fill="var(--vermilion)" stroke="var(--ink)" strokeWidth="1" />
    </svg>
  );
}

/** Final podium: third, then second, then first rise in turn. */
function Podium({ rows, meId }: { rows: { p: Player; s: number }[]; meId: string }) {
  const top = rows.slice(0, 3);
  // Display order: 2nd, 1st, 3rd. Rise order: 3rd, 2nd, 1st.
  const pl = sharedPlaces(rows.map((x) => x.s));
  const slots = [
    { r: top[1], place: pl[1], h: 92, delay: 0.75, bg: "var(--paper)" },
    { r: top[0], place: pl[0], h: 128, delay: 1.3, bg: SKY },
    { r: top[2], place: pl[2], h: 64, delay: 0.2, bg: "var(--paper)" },
  ].map((x) => ({ ...x, bg: x.place === 1 ? SKY : "var(--paper)" }));
  return (
    <div className="flex items-end justify-center gap-2.5 border-b-[1.5px] border-ink px-1" style={{ height: 250 }}>
      {slots.map(({ r, place, h, delay, bg }, slot) =>
        r ? (
          <div key={r.p.id} className="flex w-[30%] max-w-28 flex-col items-center overflow-hidden" style={{ height: "100%", justifyContent: "flex-end" }}>
            <motion.div
              className="flex w-full flex-col items-center"
              initial={{ y: h + 110, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ y: { ...spring.settle, delay }, opacity: { duration: 0.15, delay } }}
            >
              {place === 1 && <Crown />}
              <Sticker id={r.p.avatar} size={place === 1 ? 56 : 46} tilt={place === 1 ? -5 : place === 2 ? 4 : -3} />
              <div className={`mt-1 w-full truncate text-center text-p-body font-bold ${r.p.id === meId ? "text-me-ink" : ""}`}>{r.p.id === meId ? "You" : r.p.name}</div>
              <div className="paper-rule mt-1.5 flex w-full flex-col items-center rounded-t-cut border-[1.5px] border-b-0 border-ink pt-1.5" style={{ height: h, background: bg, boxShadow: "inset -2px 0 0 0 rgb(0 0 0 / 0.12), var(--hi), var(--lift-1)" }}>
                <CountUp from={0} to={r.s} delay={delay + 0.2} className="font-display text-p-title font-extrabold" />
                <span className="text-p-note font-bold uppercase tracking-[0.14em] text-ink/60">{ordinal(place)}</span>
              </div>
            </motion.div>
          </div>
        ) : (
          <div key={`empty-${slot}`} className="w-[30%] max-w-28" />
        ),
      )}
    </div>
  );
}

function Results({ view, players, me, isHost }: { view: Pub; players: Player[]; me: Player; isHost: boolean }) {
  const rows = useMemo(() => ranked(players, view.scores), [players, view.scores]);
  const winner = rows[0];
  const myPlace = placeOf(rows, me.id);
  const iWon = myPlace === 1 && (winner?.s ?? 0) > 0;
  const tie = rows.length > 1 && rows[0].s > 0 && rows[0].s === rows[1].s;
  // The headline only names the winner once first place has risen.
  const [announced, setAnnounced] = useState(false);
  const winnerColor = winner ? playerColor(winner.p.avatar) : SKY;
  useEffect(() => {
    const t = setTimeout(() => {
      setAnnounced(true);
      celebrate([winnerColor, "#fffdf8", "#1e1a17"]);
    }, 1750);
    return () => clearTimeout(t);
  }, [winnerColor]);
  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="text-p-note font-bold uppercase tracking-[0.2em]" style={{ color: SKY_DEEP }}>
          All cards done
        </div>
        <div className="relative mt-1 min-h-[5.75rem]">
          <AnimatePresence mode="wait" initial={false}>
            {announced ? (
              <motion.div key="winner" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.screen, ease: ease.out }}>
                <h2 className="text-p-show font-extrabold text-balance">{tie ? "It’s a tie!" : iWon ? "You win!" : winner && winner.s > 0 ? `${winner.p.name} wins!` : "Game over!"}</h2>
                <p className="mt-1 text-p-lead text-muted">
                  {myPlace > 0 ? (iWon ? `Well played! ${view.scores[me.id] ?? 0} points.` : `You came #${myPlace} — ${view.scores[me.id] ?? 0} points.`) : "Thanks for watching."}
                </p>
              </motion.div>
            ) : (
              <motion.h2 key="wait" className="text-p-show font-extrabold" exit={{ opacity: 0, y: -8, transition: { duration: dur.screenExit, ease: ease.in } }}>
                And the winner is…?
              </motion.h2>
            )}
          </AnimatePresence>
        </div>
      </div>
      <Podium rows={rows} meId={me.id} />
      {rows.length > 3 && (
        <section aria-label="Everyone else">
          <ScoreList rows={rows} meId={me.id} from={3} />
        </section>
      )}
      <p className="text-center text-p-body text-muted">{isHost ? "Next game? Tap the home button at the top." : "The host is picking the next game…"}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Phone                                                                */
/* ------------------------------------------------------------------ */

export function Phone({ view, me, players, send, now, isHost, hostAct }: PhoneProps<Pub, undefined>) {
  const { shared, mine } = useSfx();
  const [showScores, setShowScores] = useState(false);
  const score = view.scores[me.id] ?? 0;
  const myRank = view.correct.indexOf(me.id);
  const got = myRank >= 0;
  const tries = view.tries[me.id] ?? 0;
  const question = view.phase === "question";
  const secsLeft = question ? Math.ceil(Math.max(0, view.deadline - now) / 1000) : -1;
  const showHint = question && now >= view.hintAt;
  const nextIn = view.phase === "reveal" && view.revealUntil ? Math.max(0, Math.ceil((view.revealUntil - now) / 1000)) : null;
  const last = view.idx + 1 >= view.total;

  useOnChange(view.idx, () => {
    if (view.phase === "question") shared("whoosh");
  });
  useOnChange(secsLeft, (n) => {
    if (n > 0 && n <= 5) shared("tick");
  });
  useOnChange(got, (n) => {
    if (n) {
      mine("ding", [40]);
      smallConfetti(playerColor(me.avatar));
    }
  });
  useOnChange(tries, (n, p) => {
    if (n > p && !got) mine("buzz", [120]);
  });
  useOnChange(showHint, (n) => {
    if (n) shared("pop");
  });
  useOnChange(view.phase, (n) => {
    if (n === "reveal") shared("reveal");
    if (n === "over") {
      const top = ranked(players, view.scores)[0];
      if (top?.p.id === me.id) mine("fanfare", [60, 40, 120]);
      else shared("fanfare");
    }
  });

  const announce =
    view.phase === "over"
      ? "Game over. Final scores are shown."
      : view.phase === "reveal"
        ? `The answer was ${view.answer}. ${got ? `You got it, plus ${pointsFor(myRank)}.` : "You did not get this one."}`
        : got
          ? `Correct! Plus ${pointsFor(myRank)} points.`
          : "";

  return (
    <MotionConfig reducedMotion="user">
      <InkDefs />
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {view.phase === "over" ? (
          <motion.div key="over" {...screenIn}>
            <Results view={view} players={players} me={me} isHost={isHost} />
          </motion.div>
        ) : (
          <motion.div key="play" {...screenIn} className="space-y-4">
            <TopBar idx={view.idx} total={view.total} score={score} onScores={() => setShowScores(true)} />

            {/* Fixed-height slot so the card doesn't jump between question and answer. */}
            <div className="h-7">
              {question ? (
                <TimeStrip deadline={view.deadline} seconds={view.seconds} now={now} />
              ) : (
                <p className="flex h-full items-center justify-between text-p-body font-semibold text-muted">
                  <span className={got ? "font-bold text-leaf" : ""}>{got ? `Nice! +${pointsFor(myRank)}` : view.correct.length ? "Not this time. Get the next one!" : "Nobody solved it!"}</span>
                  {nextIn !== null && <span className="tabular-nums">{last ? "Result" : "Next card"} · {nextIn}s</span>}
                </p>
              )}
            </div>

            <div className="pb-2">
              <FlashCard key={view.idx} view={view} />
              <AnimatePresence>{showHint && !got && <HintNote key="hint" hint={view.hint} />}</AnimatePresence>
            </div>

            {question && <AnswerStrip key={view.idx} emojis={view.emojis} category={view.category} tries={tries} got={got} points={pointsFor(myRank)} onSubmit={(t) => send("answer", t)} />}
            {question && got && <p className="-mt-1 text-p-body font-semibold text-muted">Shh… others are still thinking.</p>}

            <Solvers view={view} players={players} me={me} reveal={!question} />

            {isHost && (
              <section aria-label="Host controls" className="mt-2 border-t-[1.5px] border-dashed border-ink/40 pt-3">
                <h3 className="mb-2 text-p-note font-semibold uppercase tracking-[0.14em] text-muted">Host controls</h3>
                {question ? (
                  <PaperButton tone="paper" className="w-full" onClick={() => hostAct("reveal")}>
                    <Eye className="h-4 w-4" strokeWidth={2.4} /> Show answer
                  </PaperButton>
                ) : (
                  <PaperButton className="w-full" onClick={() => hostAct("next")}>
                    <SkipForward className="h-4 w-4" strokeWidth={2.4} /> {last ? "Show result" : "Next card"}
                  </PaperButton>
                )}
              </section>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <PaperSheet open={showScores} onClose={() => setShowScores(false)} title="Scores so far">
        <ScoreList rows={ranked(players, view.scores)} meId={me.id} />
      </PaperSheet>
    </MotionConfig>
  );
}
