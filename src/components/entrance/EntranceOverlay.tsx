"use client";
/**
 * Hero entrance: when someone joins the lobby, every screen plays a short reveal of
 * their avatar and name. An overlay only: it never takes taps or focus and removes
 * itself when the queue is empty.
 */
import confetti from "canvas-confetti";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Sticker } from "@/components/paper/Paper";
import { playerColor } from "@/lib/colors";
import { playAvatarSound } from "@/lib/avatarSounds";
import { RoomAudioProvider, useSfx } from "@/lib/roomAudio";
import { playSfx, type Sfx } from "@/lib/sfx";
import { CROWD_MS, clampStyle, detectJoins, enqueue, entranceMs, holdDeadline, newTracker, paletteFor, pickStyle, GAP_MS, placeTvCard, taglineFor, tvCardSize, type EntranceItem, type JoinPlayer, type Rect, type TvPlacement } from "./logic";
import { AvatarEntrance, Backdrop, NameEntrance, nameSize } from "./parts";

const INK = "#1e1a17";
const CREAM = "#fff7e8";

export interface EntranceAudio {
  /** Everyone is in one room. */
  together: boolean;
  /** This device is the host phone or the TV. */
  isStage: boolean;
  isTv?: boolean;
  /** A TV is showing the room. */
  tvOn?: boolean;
}

export interface EntranceOverlayProps {
  code: string;
  /** The room's players, or null until the first room state arrives. */
  players: readonly JoinPlayer[] | null | undefined;
  /** The room phase; entrances only play in "lobby". */
  phase: string | null | undefined;
  /** "tv": large, placed clear of the room code and QR code. "phone": a card near the top. */
  variant: "phone" | "tv";
  audio: EntranceAudio;
  /** The player using this phone: their own entrance says "You're in!". */
  selfId?: string;
  /** Never play this screen's own entrance (the host). */
  skipSelf?: boolean;
  /** Show this style number for every entrance (screenshots and tests). */
  forceStyle?: number | null;
}

/** For screenshots: `?entranceStyle=7` on the room URL forces style 7 on that screen. */
export function forcedStyleFromUrl(): number | null {
  if (typeof window === "undefined") return null;
  try {
    return clampStyle(new URLSearchParams(window.location.search).get("entranceStyle") ?? undefined);
  } catch {
    return null;
  }
}

const welcomeKey = (code: string, id: string) => `bawaal-entrance-${code}-${id}`;
function wasWelcomed(code: string, id: string): boolean {
  try {
    return sessionStorage.getItem(welcomeKey(code, id)) === "1";
  } catch {
    return false;
  }
}
function markWelcomed(code: string, id: string) {
  try {
    sessionStorage.setItem(welcomeKey(code, id), "1");
  } catch {}
}

/** Style sounds that are just an impact (no tune): they can sit under the avatar's motif. */
const IMPACTS: readonly Sfx[] = ["thud", "whoosh", "pop"];

/**
 * A join's sound: the joiner's avatar motif is the tune. A percussive style sound (thud, whoosh,
 * pop) lands first as the impact with the motif just after; a tuneful one (fanfare, ding…) is
 * left out so two melodies never pile up. At most two sounds per join.
 */
function joinSound(style: Sfx, avatar: string) {
  const impact = IMPACTS.includes(style);
  if (impact) playSfx(style);
  playAvatarSound(avatar, "short", "idle", impact ? 0.09 : 0);
}

export function EntranceOverlay(props: EntranceOverlayProps) {
  return (
    <RoomAudioProvider value={props.audio}>
      <Entrances {...props} />
    </RoomAudioProvider>
  );
}

function Entrances({ code, players, phase, variant, selfId, skipSelf, forceStyle }: EntranceOverlayProps) {
  const reduced = !!useReducedMotion();
  const { shared, mine } = useSfx();
  const tracker = useRef(newTracker());
  const [queue, setQueue] = useState<EntranceItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const [urlStyle, setUrlStyle] = useState<number | null>(null);
  const [spoken, setSpoken] = useState("");
  const lobby = phase === "lobby";

  useEffect(() => {
    setMounted(true);
  }, []);

  // New players join the queue.
  useEffect(() => {
    if (!players) return;
    const found = detectJoins(tracker.current, players, { lobby, selfId, skipSelf, selfWelcomed: selfId ? wasWelcomed(code, selfId) : false });
    tracker.current = found.tracker;
    if (!found.joins.length) return;
    if (selfId && found.joins.some((j) => j.self)) markWelcomed(code, selfId);
    setUrlStyle(forcedStyleFromUrl());
    setQueue((q) => enqueue(q, found.joins));
  }, [players, lobby, selfId, skipSelf, code]);

  // A game started: drop whatever was waiting.
  useEffect(() => {
    if (!lobby) setQueue((q) => (q.length ? [] : q));
  }, [lobby]);

  const current = queue[0];
  const queueLength = useRef(0);
  queueLength.current = queue.length;
  const style = current?.kind === "player" ? pickStyle(code, current.player.id, forceStyle ?? urlStyle) : null;
  const styleRef = useRef(style);
  styleRef.current = style;
  const [ms, setMs] = useState(1750);
  const [burstKey, setBurstKey] = useState<string | null>(null);
  const key = current?.key;
  const startedAt = useRef(0);
  const deadline = useRef<number | null>(null);

  // One entrance at a time: sound and one confetti burst as it starts.
  useEffect(() => {
    if (!key) {
      setSpoken("");
      return;
    }
    const item = current;
    const waiting = queueLength.current;
    const hold = item.kind === "crowd" ? Math.min(CROWD_MS, entranceMs(waiting, reduced)) : entranceMs(waiting, reduced);
    startedAt.current = performance.now();
    deadline.current = null;
    setMs(hold);
    if (item.kind === "player") {
      setSpoken(item.self ? `You're in, ${item.player.name}` : `${item.player.name} joined`);
      const s = styleRef.current;
      // Browsers refuse to vibrate before the first tap; skip the buzz rather than log a warning.
      const tapped = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
      const avatar = item.player.avatar;
      // Your own join: your avatar's sound and a buzz, on your phone only.
      if (item.self) mine(() => playAvatarSound(avatar, "short", "happy"), tapped ? [20, 40, 60] : undefined);
      // Someone else: their avatar's sound, once in the room (TV, or the host phone with no TV).
      else if (s) shared(() => joinSound(s.sfx, avatar));
      setBurstKey(s?.backdrop === "confetti" && !reduced && waiting <= 3 ? key : null);
    } else {
      setSpoken(`${item.count} more joined`);
      shared("pop");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per entrance; the rest is read at that moment
  }, [key]);

  // Then the next in line. If more people join while this one is up, its hold shortens.
  const length = queue.length;
  const crowd = current?.kind === "crowd";
  useEffect(() => {
    if (!key) return;
    deadline.current = holdDeadline(startedAt.current, deadline.current, length, reduced, crowd);
    const timer = setTimeout(() => setQueue((q) => (q[0]?.key === key ? q.slice(1) : q)), Math.max(0, deadline.current - performance.now()));
    return () => clearTimeout(timer);
  }, [key, length, reduced, crowd]);

  // On the TV, the card goes where it covers neither the room code nor the QR code.
  const tv = variant === "tv";
  const [place, setPlace] = useState<(TvPlacement & { clear: Rect[] }) | null>(null);
  useLayoutEffect(() => {
    if (!tv || !key) return;
    const clear = keepClear(code);
    setPlace({ ...placeTvCard({ width: window.innerWidth, height: window.innerHeight }, clear), clear });
  }, [tv, key, code]);
  const cardRef = useRef<HTMLDivElement>(null);

  if (!mounted) return null;
  const k = tv ? (place?.k ?? 1.8) : 1;
  const t = reduced ? 1 : ms / 1750;
  const height = tv ? tvCardSize(k).height : 292;
  const width = tv ? `${tvCardSize(k).width}px` : "min(100vw - 24px, 380px)";

  return createPortal(
    <>
      {/* Screen readers hear who joined; the visuals below are decorative. */}
      <div role="status" aria-live="polite" className="sr-only" data-entrance-live>
        {spoken}
      </div>
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.key}
            aria-hidden
            data-entrance={current.kind === "player" ? (style?.id ?? "") : "crowd"}
            data-entrance-self={current.kind === "player" && current.self ? "1" : undefined}
            className={`pointer-events-none fixed inset-0 z-[90] select-none overflow-hidden ${tv ? "" : "flex justify-center"}`}
            style={{ alignItems: "flex-start", paddingTop: tv ? 0 : "max(60px, 10dvh)" }}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: GAP_MS / 1000 } }}
          >
            {/* Confetti sits behind the card and bursts out from under its lower corners, so it never covers the avatar or name. */}
            {burstKey === current.key && current.kind === "player" && <ConfettiBurst color={playerColor(current.player.avatar)} tv={tv} card={cardRef} clear={tv ? place?.clear : undefined} />}
            <motion.div
              ref={cardRef}
              data-entrance-card
              className={tv ? "overflow-hidden" : "relative overflow-hidden"}
              style={
                {
                  ...(tv ? { position: "absolute", left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? undefined : "hidden" } : null),
                  "--ew": width,
                  width: "var(--ew)",
                  height: current.kind === "player" && !reduced ? height : undefined,
                  borderRadius: 28 * k,
                  border: `${1.5 * k}px solid ${INK}`,
                  boxShadow: `0 ${18 * k}px ${40 * k}px rgba(30,26,23,0.30), 0 ${4 * k}px ${10 * k}px rgba(30,26,23,0.22)`,
                } as CSSProperties
              }
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7, y: -30 * k }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              transition={reduced ? { duration: 0.25 } : { type: "spring", stiffness: 520, damping: 26 }}
            >
              {current.kind === "crowd" ? (
                <Crowd count={current.count} k={k} />
              ) : reduced || !style ? (
                <Simple player={current.player} self={current.self} k={k} />
              ) : (
                <Hero player={current.player} self={current.self} code={code} k={k} t={t} height={height} forced={forceStyle ?? urlStyle} />
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}

/**
 * What the TV card must leave visible: the room code (any element whose whole text is the
 * code, so the big code and the header's code) and the QR code. `data-entrance-avoid`
 * marks anything else a page wants kept clear.
 */
function keepClear(code: string): Rect[] {
  const want = code.trim().toUpperCase();
  const out: Rect[] = [];
  const add = (el: Element) => {
    if (el.closest("[data-entrance]")) return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  };
  document.querySelectorAll('[data-entrance-avoid], img[alt*="QR" i]').forEach(add);
  if (want)
    document.querySelectorAll("body *").forEach((el) => {
      if (el.childElementCount === 0 && el.textContent?.trim().toUpperCase() === want) add(el);
    });
  return out;
}

/** One confetti burst on its own canvas, which leaves the page together with the entrance. */
function ConfettiBurst({ color, tv, card, clear }: { color: string; tv: boolean; card: RefObject<HTMLDivElement | null>; clear?: readonly Rect[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let fire: confetti.CreateTypes | null = null;
    try {
      fire = confetti.create(canvas, { resize: true, useWorker: false });
      // offset* ignore the card's entry scale, so this is where it lands.
      const c = card.current;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const left = c ? c.offsetLeft : w * 0.2;
      const right = c ? c.offsetLeft + c.offsetWidth : w * 0.8;
      const bottom = c ? c.offsetTop + c.offsetHeight : h * 0.4;
      const y = Math.min(0.98, (bottom - (c ? c.offsetHeight * 0.15 : 0)) / h);
      const base = { particleCount: tv ? 60 : 32, spread: 55, startVelocity: tv ? 46 : 34, ticks: 110, colors: [color, "#ffc93c", "#ff3d8b", "#2ee6c5"], disableForReducedMotion: true };
      void fire({ ...base, angle: 120, origin: { x: Math.max(0.02, (left + 12) / w), y } });
      void fire({ ...base, angle: 60, origin: { x: Math.min(0.98, (right - 12) / w), y } });
    } catch {}
    return () => {
      try {
        fire?.reset();
      } catch {}
    };
  }, [color, tv, card]);
  // On the TV, the confetti is cut out around the room code and QR code too.
  const holes = clear?.length ? clipOut(clear) : undefined;
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" style={holes ? { clipPath: holes } : undefined} />;
}

/** A clip-path that shows the whole screen except these boxes (with a small margin). */
function clipOut(rects: readonly Rect[]): string {
  const big = "M-9999 -9999 H99999 V99999 H-9999 Z";
  const boxes = rects.map((r) => `M${Math.round(r.left - 8)} ${Math.round(r.top - 8)} H${Math.round(r.right + 8)} V${Math.round(r.bottom + 8)} H${Math.round(r.left - 8)} Z`).join(" ");
  return `path(evenodd, "${big} ${boxes}")`;
}

function Hero({ player, self, code, k, t, height, forced }: { player: JoinPlayer; self: boolean; code: string; k: number; t: number; height: number; forced: number | null | undefined }) {
  const style = pickStyle(code, player.id, forced);
  const pal = paletteFor(style.palette, playerColor(player.avatar), `${code}:${player.id}`);
  const size = Math.round(104 * k);
  return (
    <div className="absolute inset-0" style={{ background: pal.bg, color: pal.fg }}>
      <Backdrop kind={style.backdrop} pal={pal} k={k} t={t} height={height} />
      {/* Soft top light, so the card feels lit rather than flat. */}
      <div className="absolute inset-x-0 top-0" style={{ height: "45%", background: "linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,255,255,0))" }} />
      <div className="relative flex h-full flex-col items-center justify-center" style={{ gap: 12 * k, padding: `${14 * k}px 0` }}>
        <motion.div
          className="font-display font-extrabold uppercase"
          style={{ fontSize: 12 * k, letterSpacing: "0.2em", padding: `${4 * k}px ${12 * k}px`, borderRadius: 999, background: self ? "#ffc93c" : INK, color: self ? INK : CREAM, border: `${1.5 * k}px solid ${INK}` }}
          initial={{ y: -20 * k, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.25 * t, delay: 0.1 * t }}
        >
          {self ? "You’re in!" : "New player"}
        </motion.div>
        <AvatarEntrance kind={style.avatar} pal={pal} k={k} t={t} size={size}>
          <Sticker id={player.avatar} size={size} />
        </AvatarEntrance>
        <div className="flex w-full items-center justify-center" style={{ minHeight: 62 * k }}>
          <NameEntrance kind={style.nameFx} name={player.name} pal={pal} k={k} t={t} />
        </div>
        <motion.div
          className="font-display font-extrabold"
          style={{ fontSize: 15 * k, padding: `${5 * k}px ${14 * k}px`, borderRadius: 999, background: CREAM, color: INK, border: `${1.5 * k}px solid ${INK}`, boxShadow: `0 ${3 * k}px 0 rgba(30,26,23,0.25)`, rotate: 2 }}
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 1.15, 1], opacity: 1 }}
          transition={{ duration: 0.3 * t, delay: 0.7 * t }}
        >
          {self ? "Welcome to the party!" : taglineFor(code, player.id)}
        </motion.div>
      </div>
    </div>
  );
}

/** Reduced motion: a still card that fades in and out. */
function Simple({ player, self, k }: { player: JoinPlayer; self: boolean; k: number }) {
  return (
    <div data-entrance-simple className="flex items-center" style={{ gap: 14 * k, padding: `${14 * k}px ${18 * k}px`, background: CREAM, color: INK }}>
      <Sticker id={player.avatar} size={Math.round(56 * k)} />
      <div className="min-w-0 flex-1">
        <div className="font-display font-extrabold uppercase" style={{ fontSize: 11 * k, letterSpacing: "0.18em", opacity: 0.7 }}>
          {self ? "You’re in!" : "New player"}
        </div>
        <div className="truncate font-display font-extrabold leading-tight" style={{ fontSize: nameSize(player.name, 26 * k, 130 * k, 0.7) }}>
          {player.name}
        </div>
      </div>
    </div>
  );
}

function Crowd({ count, k }: { count: number; k: number }) {
  return (
    <div data-entrance-crowd className="flex flex-col items-center text-center" style={{ gap: 4 * k, padding: `${20 * k}px ${18 * k}px`, background: "#ffc93c", color: INK }}>
      <motion.div className="font-display font-extrabold leading-none" style={{ fontSize: 56 * k }} initial={{ scale: 0.4 }} animate={{ scale: [0.4, 1.2, 1] }} transition={{ duration: 0.35 }}>
        +{count}
      </motion.div>
      <div className="font-display font-extrabold" style={{ fontSize: 20 * k }}>
        more joined!
      </div>
    </div>
  );
}
