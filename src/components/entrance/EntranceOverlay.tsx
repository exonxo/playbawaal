"use client";
/**
 * Hero entrance: when someone joins the lobby, every screen plays a short reveal of
 * their avatar and name. An overlay only: it never takes taps or focus and removes
 * itself when the queue is empty.
 */
import confetti from "canvas-confetti";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Sticker } from "@/components/paper/Paper";
import { playerColor } from "@/lib/colors";
import { RoomAudioProvider, useSfx } from "@/lib/roomAudio";
import { clampStyle, detectJoins, enqueue, entranceMs, newTracker, paletteFor, pickStyle, taglineFor, type EntranceItem, type JoinPlayer } from "./logic";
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
  /** "tv": large and central. "phone": a card near the top. */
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

  // One entrance at a time: sound, one confetti burst, then the next in line.
  useEffect(() => {
    if (!key) {
      setSpoken("");
      return;
    }
    const item = current;
    const waiting = queueLength.current;
    const hold = entranceMs(waiting, reduced);
    setMs(hold);
    if (item.kind === "player") {
      setSpoken(item.self ? `You're in, ${item.player.name}` : `${item.player.name} joined`);
      const s = styleRef.current;
      // Browsers refuse to vibrate before the first tap; skip the buzz rather than log a warning.
      const tapped = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
      if (item.self) mine("fanfare", tapped ? [20, 40, 60] : undefined);
      else if (s) shared(s.sfx);
      setBurstKey(s?.backdrop === "confetti" && !reduced && waiting <= 3 ? key : null);
    } else {
      setSpoken(`${item.count} more joined`);
      shared("pop");
    }
    const timer = setTimeout(() => setQueue((q) => (q[0]?.key === key ? q.slice(1) : q)), hold);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per entrance; the rest is read at that moment
  }, [key]);

  if (!mounted) return null;
  const tv = variant === "tv";
  const k = tv ? 1.8 : 1;
  const t = reduced ? 1 : ms / 1750;
  const height = tv ? 500 : 292;
  const width = tv ? "min(72vw, 820px)" : "min(100vw - 24px, 380px)";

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
            className="pointer-events-none fixed inset-0 z-[90] flex select-none justify-center overflow-hidden"
            style={{ alignItems: tv ? "center" : "flex-start", paddingTop: tv ? 0 : "max(60px, 10dvh)" }}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.14 } }}
          >
            <motion.div
              data-entrance-card
              className="relative overflow-hidden"
              style={
                {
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
            {burstKey === current.key && current.kind === "player" && <ConfettiBurst color={playerColor(current.player.avatar)} tv={tv} />}
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}

/** One confetti burst on its own canvas, which leaves the page together with the entrance. */
function ConfettiBurst({ color, tv }: { color: string; tv: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let fire: confetti.CreateTypes | null = null;
    try {
      fire = confetti.create(canvas, { resize: true, useWorker: false });
      void fire({ particleCount: tv ? 110 : 55, spread: 80, startVelocity: tv ? 48 : 32, ticks: 100, origin: { x: 0.5, y: tv ? 0.5 : 0.3 }, colors: [color, "#ffc93c", "#ff3d8b", "#2ee6c5"], disableForReducedMotion: true });
    } catch {}
    return () => {
      try {
        fire?.reset();
      } catch {}
    };
  }, [color, tv]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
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
