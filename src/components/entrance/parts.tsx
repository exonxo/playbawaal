"use client";
/**
 * The building blocks of an entrance: avatar motions, name lettering and backdrops.
 * Everything animates transform and opacity only.
 */
import { motion } from "motion/react";
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { graphemes, nameUnits, type Palette } from "./logic";
import type { AvatarMotion, BackdropKind, NameFx } from "./styles";

const INK = "#1e1a17";
const CREAM = "#fff7e8";

export interface PartProps {
  pal: Palette;
  /** Size multiplier: 1 on phones, about 1.8 on the TV. */
  k: number;
  /** Time multiplier: 1 normally, smaller when the queue is long. */
  t: number;
}

/* ------------------------------------------------------------------ */
/* Avatar motions                                                       */
/* ------------------------------------------------------------------ */

interface Move {
  kf: Record<string, number[]>;
  times: number[];
  dur: number;
}

const MOVES: Record<AvatarMotion, (k: number) => Move> = {
  slamDrop: (k) => ({ kf: { y: [-300 * k, 0, -16 * k, 0], scaleX: [0.85, 1.25, 0.96, 1], scaleY: [1.2, 0.72, 1.05, 1], opacity: [0, 1, 1, 1] }, times: [0, 0.45, 0.72, 1], dur: 0.6 }),
  slingshot: (k) => ({ kf: { x: [-150 * k, -190 * k, 14 * k, 0], y: [30 * k, 44 * k, -8 * k, 0], rotate: [-25, -38, 8, 0], scale: [0.7, 0.6, 1.1, 1], opacity: [0, 1, 1, 1] }, times: [0, 0.4, 0.75, 1], dur: 0.7 }),
  spinIn: () => ({ kf: { rotate: [-540, 20, 0], scale: [0, 1.18, 1], opacity: [0, 1, 1] }, times: [0, 0.75, 1], dur: 0.65 }),
  rocketUp: (k) => ({ kf: { y: [340 * k, -26 * k, 6 * k, 0], scaleY: [1.35, 1.05, 0.94, 1], scaleX: [0.8, 0.97, 1.05, 1], opacity: [0, 1, 1, 1] }, times: [0, 0.55, 0.8, 1], dur: 0.6 }),
  bounceRoll: (k) => ({ kf: { x: [-300 * k, -200 * k, -100 * k, -40 * k, 0], y: [0, -70 * k, 0, -26 * k, 0], rotate: [-420, -280, -140, -50, 0], opacity: [0, 1, 1, 1, 1] }, times: [0, 0.25, 0.5, 0.75, 1], dur: 0.8 }),
  zoomPunch: () => ({ kf: { scale: [4.5, 0.82, 1.1, 1], rotate: [-12, 4, -2, 0], opacity: [0, 1, 1, 1] }, times: [0, 0.5, 0.78, 1], dur: 0.55 }),
  slideSkid: (k) => ({ kf: { x: [340 * k, -26 * k, 8 * k, 0], skewX: [-22, 14, -4, 0], opacity: [0, 1, 1, 1] }, times: [0, 0.55, 0.8, 1], dur: 0.6 }),
  popGround: (k) => ({ kf: { y: [150 * k, -34 * k, 8 * k, 0], scale: [0.2, 1.15, 0.96, 1], opacity: [0, 1, 1, 1] }, times: [0, 0.55, 0.8, 1], dur: 0.6 }),
  orbitIn: (k) => ({ kf: { x: [190 * k, -100 * k, 46 * k, 0], y: [-70 * k, 60 * k, -28 * k, 0], scale: [0.25, 0.6, 0.9, 1], rotate: [200, 110, 30, 0], opacity: [0, 1, 1, 1] }, times: [0, 0.35, 0.7, 1], dur: 0.8 }),
  coinFlip: (k) => ({ kf: { rotateY: [720, 180, 0], y: [-70 * k, -10 * k, 0], scale: [0.4, 1.12, 1], opacity: [0, 1, 1] }, times: [0, 0.65, 1], dur: 0.7 }),
};

const first = (kf: Record<string, number[]>) => Object.fromEntries(Object.entries(kf).map(([key, v]) => [key, v[0]]));

export function AvatarEntrance({ kind, pal, k, t, size, children }: PartProps & { kind: AvatarMotion; size: number; children: ReactNode }) {
  const m = MOVES[kind](k);
  const land = m.dur * t * 0.7;
  return (
    <div className="relative" style={{ width: size, height: size, perspective: 600 }}>
      {/* Landing ring */}
      <motion.span
        className="absolute inset-0 rounded-full"
        style={{ border: `${3 * k}px solid ${pal.accent}` }}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: [0.6, 1.9], opacity: [0.9, 0] }}
        transition={{ duration: 0.5 * t, delay: land, ease: "easeOut" }}
      />
      <motion.div className="absolute inset-0" initial={first(m.kf)} animate={m.kf} transition={{ duration: m.dur * t, times: m.times, ease: "easeOut" }}>
        <motion.div
          className="rounded-full"
          style={{ boxShadow: `0 0 0 ${4 * k}px ${CREAM}, 0 0 0 ${5.5 * k}px ${INK}, 0 ${8 * k}px ${16 * k}px rgba(30,26,23,0.35)` }}
          animate={{ y: [0, -5 * k, 0] }}
          transition={{ duration: 0.9, delay: m.dur * t, repeat: Infinity, ease: "easeInOut" }}
        >
          {children}
        </motion.div>
      </motion.div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Name lettering                                                       */
/* ------------------------------------------------------------------ */

/** A font size that fits the name on one line inside the card (the card's width is --ew). */
export function nameSize(name: string, max: number, pad: number, perLetter = 0.76): string {
  return `min(${max}px, calc((var(--ew) - ${pad}px) / ${(nameUnits(name) * perLetter).toFixed(2)}))`;
}

/** Safety net for unusually wide names: measured once, then scaled down with a transform. */
function Fit({ children, pad }: { children: ReactNode; pad: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const room = box.clientWidth - pad;
    const w = el.offsetWidth;
    if (w > room && room > 0) el.style.transform = `scale(${(room / w).toFixed(3)})`;
  }, [pad]);
  return (
    <div className="flex w-full justify-center">
      <div ref={ref} data-entrance-name className="shrink-0 whitespace-nowrap">
        {children}
      </div>
    </div>
  );
}

const display = "font-display font-extrabold uppercase leading-none whitespace-nowrap";
const outlined = (color: string, k: number, w = 1.4): CSSProperties => ({ color, WebkitTextStroke: `${w * k * 2}px ${INK}`, paintOrder: "stroke fill" });

function Letters({ name, render }: { name: string; render: (ch: string, i: number, n: number) => ReactNode }) {
  const gs = graphemes(name);
  return <>{gs.map((g, i) => (g === " " ? <span key={i} className="inline-block" style={{ width: "0.3em" }} /> : render(g, i, gs.length)))}</>;
}

export function NameEntrance({ kind, name, pal, k, t }: PartProps & { kind: NameFx; name: string }) {
  const delay = 0.32 * t;
  const pad = 40 * k;
  switch (kind) {
    case "stamp":
      return (
        <Fit pad={pad}>
          <motion.div
            className={display}
            style={{ fontSize: nameSize(name, 40 * k, 96 * k), background: pal.accent, color: pal.onAccent, padding: `${9 * k}px ${16 * k}px`, borderRadius: 10 * k, border: `${2.5 * k}px solid ${INK}`, boxShadow: `${4 * k}px ${4 * k}px 0 ${INK}`, outline: `${1.5 * k}px dashed ${INK}`, outlineOffset: -6 * k }}
            initial={{ scale: 3.2, opacity: 0, rotate: -14 }}
            animate={{ scale: [3.2, 0.92, 1], opacity: [0, 1, 1], rotate: [-14, -5, -4] }}
            transition={{ duration: 0.36 * t, delay, times: [0, 0.7, 1], ease: "easeIn" }}
          >
            {name}
          </motion.div>
        </Fit>
      );
    case "neon":
      return (
        <Fit pad={pad}>
          <motion.div
            className={display}
            style={{ fontSize: nameSize(name, 46 * k, 64 * k), color: CREAM, textShadow: `0 0 ${6 * k}px ${pal.accent}, 0 0 ${16 * k}px ${pal.accent}, 0 0 ${30 * k}px ${pal.accent}`, letterSpacing: "0.03em" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.2, 1, 0.5, 1] }}
            transition={{ duration: 0.7 * t, delay, times: [0, 0.15, 0.3, 0.5, 0.7, 1] }}
          >
            {name}
            <motion.span
              className="mt-[0.18em] block rounded-full"
              style={{ height: 4 * k, background: pal.accent2, boxShadow: `0 0 ${10 * k}px ${pal.accent2}` }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.35 * t, delay: delay + 0.3 * t, ease: "easeOut" }}
            />
          </motion.div>
        </Fit>
      );
    case "chrome":
      return (
        <Fit pad={pad}>
          <motion.div
            className={`${display} relative overflow-hidden`}
            style={{ fontSize: nameSize(name, 40 * k, 100 * k), color: INK, padding: `${10 * k}px ${20 * k}px`, borderRadius: 999, border: `${2 * k}px solid ${INK}`, background: `linear-gradient(180deg, #ffffff 0%, ${pal.accent} 52%, ${pal.accent2} 100%)`, boxShadow: `inset 0 ${2 * k}px 0 rgba(255,255,255,0.9), 0 ${5 * k}px ${12 * k}px rgba(30,26,23,0.35)` }}
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: [0, 1.06, 1], opacity: 1 }}
            transition={{ duration: 0.4 * t, delay, ease: "easeOut" }}
          >
            {name}
            <motion.span
              className="absolute inset-y-0 left-0"
              style={{ width: "35%", background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.9), transparent)", skewX: -20 }}
              initial={{ x: "-140%" }}
              animate={{ x: "420%" }}
              transition={{ duration: 0.6 * t, delay: delay + 0.35 * t, repeat: 1, repeatDelay: 0.25, ease: "easeInOut" }}
            />
          </motion.div>
        </Fit>
      );
    case "comic":
      return (
        <Fit pad={pad}>
          <div className="relative" style={{ padding: `${14 * k}px ${26 * k}px` }}>
            <motion.svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              initial={{ scale: 0, rotate: -30, opacity: 0 }}
              animate={{ scale: [0, 1.25, 1], rotate: [-30, 5, 0], opacity: 1 }}
              transition={{ duration: 0.4 * t, delay, ease: "easeOut" }}
            >
              <polygon points={burstPoints(18)} fill={pal.accent2} stroke={INK} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </motion.svg>
            <motion.div
              className={`${display} relative`}
              style={{ fontSize: nameSize(name, 42 * k, 110 * k), ...outlined(CREAM, k, 2), textShadow: `${3 * k}px ${3 * k}px 0 ${INK}`, rotate: -4 }}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.3, 1], opacity: 1 }}
              transition={{ duration: 0.35 * t, delay: delay + 0.12 * t, ease: "easeOut" }}
            >
              {name}
            </motion.div>
          </div>
        </Fit>
      );
    case "ticker": {
      const size = nameSize(name, 30 * k, 150 * k);
      return (
        <motion.div
          className="relative flex w-full items-center overflow-hidden"
          style={{ background: INK, borderTop: `${2 * k}px solid ${pal.accent}`, borderBottom: `${2 * k}px solid ${pal.accent}`, height: 52 * k, rotate: -2, scaleX: 1.06 }}
          initial={{ x: "-110%" }}
          animate={{ x: 0 }}
          transition={{ duration: 0.35 * t, delay, ease: "easeOut" }}
        >
          <span className="relative z-[1] flex h-full shrink-0 items-center font-display font-extrabold uppercase" style={{ background: pal.accent2 === CREAM ? pal.accent : pal.accent2, color: INK, fontSize: 13 * k, padding: `0 ${10 * k}px 0 ${22 * k}px`, letterSpacing: "0.12em" }}>
            Entry
          </span>
          <motion.div className="flex shrink-0 items-center" data-entrance-name initial={{ x: "25%" }} animate={{ x: ["25%", "0%", "-1%"] }} transition={{ duration: 2.2 * t, delay: delay + 0.2 * t, times: [0, 0.25, 1], ease: "easeOut" }}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={display} style={{ fontSize: size, color: CREAM, padding: `0 ${14 * k}px` }}>
                {name} <span style={{ color: pal.accent === CREAM ? pal.accent2 : pal.accent }}>✦</span>
              </span>
            ))}
          </motion.div>
        </motion.div>
      );
    }
    case "graffiti":
      return (
        <Fit pad={pad}>
          <motion.div className="relative" style={{ rotate: -6, skewX: -8, transformOrigin: "0% 50%" }} initial={{ scaleX: 0, opacity: 0 }} animate={{ scaleX: [0, 1.08, 1], opacity: 1 }} transition={{ duration: 0.4 * t, delay, ease: "easeOut" }}>
            <div className={display} style={{ fontSize: nameSize(name, 46 * k, 70 * k), ...outlined(pal.accent, k, 2.2), textShadow: `${3 * k}px ${4 * k}px 0 ${pal.accent2}`, letterSpacing: "-0.01em" }}>
              {name}
            </div>
            <motion.svg className="absolute left-0 w-full" style={{ top: "100%", height: 14 * k, transformOrigin: "0% 50%" }} viewBox="0 0 100 10" preserveAspectRatio="none" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.3 * t, delay: delay + 0.35 * t, ease: "easeOut" }}>
              <path d="M1 6 Q 12 0 25 5 T 50 5 T 75 5 T 99 4" fill="none" stroke={pal.accent2} strokeWidth={3 * k} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </motion.svg>
            {[18, 47, 80].map((left, i) => (
              <motion.span key={left} className="absolute rounded-full" style={{ left: `${left}%`, top: "108%", width: 4 * k, height: (10 + i * 6) * k, background: pal.accent2, transformOrigin: "50% 0%" }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.5 * t, delay: delay + (0.55 + i * 0.1) * t, ease: "easeOut" }} />
            ))}
          </motion.div>
        </Fit>
      );
    case "splitFly":
      return (
        <Fit pad={pad}>
          <div className={display} style={{ fontSize: nameSize(name, 46 * k, 64 * k), color: pal.fg, textShadow: `${2.5 * k}px ${2.5 * k}px 0 ${pal.accent === pal.bg ? pal.accent2 : pal.accent}` }}>
            <Letters
              name={name}
              render={(ch, i) => {
                const a = (i * 137.5 * Math.PI) / 180;
                return (
                  <motion.span key={i} className="inline-block" initial={{ x: Math.cos(a) * 220 * k, y: Math.sin(a) * 160 * k, rotate: (i % 2 ? 1 : -1) * 120, scale: 0.3, opacity: 0 }} animate={{ x: 0, y: 0, rotate: 0, scale: 1, opacity: 1 }} transition={{ duration: 0.42 * t, delay: delay + i * 0.035 * t, ease: [0.2, 1.4, 0.4, 1] }}>
                    {ch}
                  </motion.span>
                );
              }}
            />
          </div>
        </Fit>
      );
    case "extrude": {
      const depth = pal.accent2 === CREAM ? INK : pal.accent2;
      const layers = [1, 2, 3, 4, 5].map((n) => `${n * k}px ${n * k}px 0 ${depth}`).concat(`${6 * k}px ${6 * k}px 0 ${INK}`, `${7 * k}px ${7 * k}px 0 ${INK}`);
      return (
        <div className="w-full" style={{ perspective: 500 }}>
          <Fit pad={pad}>
            <motion.div
              className={display}
              style={{ fontSize: nameSize(name, 46 * k, 76 * k), ...outlined(pal.accent, k, 1.2), textShadow: layers.join(", "), transformOrigin: "50% 100%" }}
              initial={{ rotateX: 90, y: 20 * k, opacity: 0 }}
              animate={{ rotateX: [90, -14, 0], y: 0, opacity: 1 }}
              transition={{ duration: 0.5 * t, delay, ease: "easeOut" }}
            >
              {name}
            </motion.div>
          </Fit>
        </div>
      );
    }
    case "glitch": {
      const size = nameSize(name, 46 * k, 70 * k);
      const jitter = { duration: 0.5 * t, delay, repeat: 1, repeatDelay: 0.45, times: [0, 0.2, 0.4, 0.6, 0.8, 1] };
      return (
        <Fit pad={pad}>
          <motion.div className={`${display} relative`} style={{ fontSize: size, color: CREAM, letterSpacing: "0.02em" }} initial={{ opacity: 0, skewX: 0 }} animate={{ opacity: [0, 1, 0.3, 1, 1, 1], skewX: [0, -14, 10, -4, 0, 0] }} transition={jitter}>
            <motion.span className="absolute inset-0" style={{ color: pal.accent }} initial={{ opacity: 0 }} animate={{ x: [-10 * k, 8 * k, -6 * k, 4 * k, -2 * k, 0], y: [2 * k, -3 * k, 2 * k, 0, 0, 0], opacity: [0.9, 0.9, 0.9, 0.9, 0.9, 0] }} transition={jitter}>
              {name}
            </motion.span>
            <motion.span className="absolute inset-0" style={{ color: pal.accent2 }} initial={{ opacity: 0 }} animate={{ x: [10 * k, -8 * k, 6 * k, -4 * k, 2 * k, 0], y: [-2 * k, 3 * k, -2 * k, 0, 0, 0], opacity: [0.9, 0.9, 0.9, 0.9, 0.9, 0] }} transition={jitter}>
              {name}
            </motion.span>
            <span className="relative" style={{ textShadow: `${2 * k}px 0 0 ${pal.accent}, ${-2 * k}px 0 0 ${pal.accent2}` }}>
              {name}
            </span>
          </motion.div>
        </Fit>
      );
    }
    case "wave":
      return (
        <Fit pad={pad}>
          <div className={display} style={{ fontSize: nameSize(name, 46 * k, 64 * k) }}>
            <Letters
              name={name}
              render={(ch, i) => (
                <motion.span
                  key={i}
                  className="inline-block"
                  style={i % 2 ? { ...outlined(pal.accent === pal.bg ? pal.accent2 : pal.accent, k), textShadow: `${2 * k}px ${2 * k}px 0 ${INK}` } : { color: pal.fg, textShadow: `${2 * k}px ${2 * k}px 0 ${pal.accent === pal.bg ? pal.accent2 : pal.accent}` }}
                  initial={{ y: 34 * k, opacity: 0 }}
                  animate={{ y: [34 * k, -16 * k, 0, -9 * k, 0], opacity: [0, 1, 1, 1, 1] }}
                  transition={{ duration: 0.9 * t, delay: delay + i * 0.045 * t, ease: "easeInOut" }}
                >
                  {ch}
                </motion.span>
              )}
            />
          </div>
        </Fit>
      );
  }
}

function burstPoints(spikes: number): string {
  const pts: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 ? 36 + (i % 4 === 1 ? 3 : 0) : 50;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    pts.push(`${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(" ");
}

/* ------------------------------------------------------------------ */
/* Backdrops                                                            */
/* ------------------------------------------------------------------ */

/** Fixed scatter (percent of the card), so there is no randomness between screens. */
const SCATTER = [
  [8, 12], [88, 10], [20, 78], [80, 82], [50, 6], [6, 48], [94, 46], [34, 22], [68, 24], [14, 92], [60, 90], [92, 70], [28, 54], [74, 58],
] as const;

function Shape({ i, size, a, b }: { i: number; size: number; a: string; b: string }) {
  const fill = i % 2 ? a : b;
  const common = { fill, stroke: INK, strokeWidth: 1.6, strokeLinejoin: "round" as const };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      {i % 4 === 0 && <polygon points="12,2 14.8,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.2,8.6" {...common} />}
      {i % 4 === 1 && <circle cx="12" cy="12" r="8" {...common} />}
      {i % 4 === 2 && <polygon points="13,2 5,13 11,13 9,22 19,10 13,10" {...common} />}
      {i % 4 === 3 && <path d="M12 20 C4 14 3 9 6.5 6.5 C9 5 11 6 12 8 C13 6 15 5 17.5 6.5 C21 9 20 14 12 20 Z" {...common} />}
    </svg>
  );
}

export function Backdrop({ kind, pal, k, t, height }: PartProps & { kind: BackdropKind; height: number }) {
  const soft = pal.accent === CREAM ? "rgba(255,247,232,0.55)" : pal.accent;
  switch (kind) {
    case "sunburst": {
      const S = height * 2.8;
      const wedges = Array.from({ length: 12 }, (_, i) => {
        const a0 = (i * 30 * Math.PI) / 180;
        const a1 = ((i * 30 + 15) * Math.PI) / 180;
        return `M0 0 L${(Math.cos(a0) * 100).toFixed(1)} ${(Math.sin(a0) * 100).toFixed(1)} L${(Math.cos(a1) * 100).toFixed(1)} ${(Math.sin(a1) * 100).toFixed(1)} Z`;
      });
      return (
        <div className="absolute left-1/2 top-[38%] h-0 w-0">
          <motion.svg viewBox="-100 -100 200 200" style={{ width: S, height: S, marginLeft: -S / 2, marginTop: -S / 2, opacity: pal.accent === CREAM ? 0.45 : 0.6 }} initial={{ scale: 0.2, rotate: 0 }} animate={{ scale: 1, rotate: 60 }} transition={{ scale: { duration: 0.45 * t, ease: "easeOut" }, rotate: { duration: 3, ease: "linear" } }}>
            {wedges.map((d, i) => (
              <path key={i} d={d} fill={i % 2 ? pal.accent2 : pal.accent} />
            ))}
          </motion.svg>
        </div>
      );
    }
    case "speedLines":
      return (
        <>
          {Array.from({ length: 10 }, (_, i) => (
            <motion.span
              key={i}
              className="absolute left-0 rounded-full"
              style={{ top: `${4 + i * 9.6}%`, width: `${30 + ((i * 37) % 40)}%`, height: (3 + (i % 3) * 3) * k, background: i % 3 === 0 ? pal.accent2 : soft, opacity: 0.85 }}
              initial={{ x: "-110%" }}
              animate={{ x: "420%" }}
              transition={{ duration: (0.5 + (i % 4) * 0.12) * t, delay: ((i * 0.13) % 0.5) * t, repeat: Infinity, ease: "linear" }}
            />
          ))}
        </>
      );
    case "confetti":
      return (
        <>
          <div className="absolute inset-0" style={{ backgroundImage: `radial-gradient(${soft} ${2 * k}px, transparent ${2.5 * k}px)`, backgroundSize: `${22 * k}px ${22 * k}px`, opacity: 0.5 }} />
          {SCATTER.map(([x, y], i) => (
            <motion.span
              key={i}
              className="absolute"
              style={{ left: `${x}%`, top: `${y}%`, width: (i % 2 ? 7 : 12) * k, height: (i % 2 ? 14 : 7) * k, background: [pal.accent, pal.accent2, "#ff3d8b", "#2ee6c5"][i % 4], border: `${1 * k}px solid ${INK}`, borderRadius: 2 * k }}
              initial={{ scale: 0, rotate: 0, y: -30 * k, opacity: 0 }}
              animate={{ scale: 1, rotate: (i % 2 ? 1 : -1) * (120 + i * 20), y: [-30 * k, 0, 16 * k], opacity: [0, 1, 1] }}
              transition={{ duration: 1.3 * t, delay: (0.1 + i * 0.03) * t, ease: "easeOut" }}
            />
          ))}
        </>
      );
    case "coins":
      return (
        <div className="absolute inset-0" style={{ perspective: 500 }}>
          {Array.from({ length: 10 }, (_, i) => {
            const size = (20 + (i % 3) * 6) * k;
            return (
              <motion.span
                key={i}
                className="absolute flex items-center justify-center rounded-full"
                style={{ left: `${4 + ((i * 31) % 90)}%`, top: 0, width: size, height: size, background: "#ffc93c", border: `${1.6 * k}px solid ${INK}`, boxShadow: `inset 0 0 0 ${3 * k}px #ffe58a` }}
                initial={{ y: -size * 1.5, rotateY: 0, opacity: 1 }}
                animate={{ y: height + size, rotateY: 720 }}
                transition={{ duration: (0.9 + (i % 4) * 0.15) * t, delay: ((i * 0.17) % 0.9) * t, repeat: Infinity, ease: "easeIn" }}
              >
                <span className="rounded-full" style={{ width: size * 0.3, height: size * 0.3, background: INK, opacity: 0.75 }} />
              </motion.span>
            );
          })}
        </div>
      );
    case "rings":
      return (
        <div className="absolute left-1/2 top-[38%] h-0 w-0">
          {[0, 1, 2, 3].map((i) => {
            const S = height * 0.5;
            return (
              <motion.span
                key={i}
                className="absolute rounded-full"
                style={{ width: S, height: S, left: -S / 2, top: -S / 2, border: `${(i % 2 ? 3 : 6) * k}px solid ${i % 2 ? pal.accent2 : soft}` }}
                initial={{ scale: 0.3, opacity: 0 }}
                animate={{ scale: [0.3, 3.4], opacity: [0.95, 0] }}
                transition={{ duration: 1.3 * t, delay: i * 0.3 * t, repeat: Infinity, ease: "easeOut" }}
              />
            );
          })}
        </div>
      );
    case "zigzag":
      return (
        <>
          {[0, 1, 2, 3].map((i) => (
            <motion.svg
              key={i}
              className="absolute left-[-10%] w-[120%]"
              style={{ top: `${6 + i * 25}%`, height: 34 * k }}
              viewBox="0 0 120 20"
              preserveAspectRatio="none"
              initial={{ x: i % 2 ? "110%" : "-110%" }}
              animate={{ x: "0%" }}
              transition={{ duration: 0.35 * t, delay: i * 0.07 * t, ease: "easeOut" }}
            >
              <polyline
                points={Array.from({ length: 13 }, (_, n) => `${n * 10},${n % 2 ? 3 : 17}`).join(" ")}
                fill="none"
                stroke={i % 2 ? pal.accent2 : soft}
                strokeWidth={7 * k}
                strokeLinejoin="miter"
                vectorEffect="non-scaling-stroke"
                opacity={0.9}
              />
            </motion.svg>
          ))}
        </>
      );
    case "spotlight":
      return (
        <>
          <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.28)" }} />
          <motion.div
            className="absolute left-1/2 top-0"
            style={{ width: height * 0.9, height: height * 1.2, marginLeft: -height * 0.45, marginTop: -height * 0.1, transformOrigin: "50% 0%", background: `linear-gradient(180deg, rgba(255,247,232,0.75), rgba(255,247,232,0.08))`, clipPath: "polygon(42% 0, 58% 0, 100% 100%, 0 100%)" }}
            initial={{ rotate: -40, opacity: 0 }}
            animate={{ rotate: [-40, 26, -10, 0], opacity: [0, 1, 1, 1] }}
            transition={{ duration: 0.8 * t, ease: "easeInOut" }}
          />
          <motion.div
            className="absolute left-1/2 rounded-[50%]"
            style={{ top: "52%", width: height * 0.8, height: height * 0.16, marginLeft: -height * 0.4, background: pal.accent, opacity: 0.5 }}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 0.55 }}
            transition={{ duration: 0.3 * t, delay: 0.55 * t }}
          />
        </>
      );
    case "stickerBomb":
      return (
        <>
          {SCATTER.map(([x, y], i) => (
            <motion.span key={i} className="absolute" style={{ left: `${x}%`, top: `${y}%`, marginLeft: -14 * k, marginTop: -14 * k }} initial={{ scale: 0, rotate: -60, opacity: 0 }} animate={{ scale: [0, 1.4, 1], rotate: (i % 2 ? 1 : -1) * (8 + i * 3), opacity: 1 }} transition={{ duration: 0.35 * t, delay: (0.05 + i * 0.045) * t, ease: "easeOut" }}>
              <Shape i={i} size={(24 + (i % 3) * 8) * k} a={pal.accent2} b={pal.accent === CREAM ? "#ffffff" : pal.accent} />
            </motion.span>
          ))}
        </>
      );
    case "halftone":
      return (
        <>
          <motion.div
            className="absolute"
            style={{ left: "-20%", top: "-10%", width: "140%", height: "62%", background: pal.accent === CREAM ? pal.accent2 : pal.accent, rotate: -8, borderBottom: `${3 * k}px solid ${INK}` }}
            initial={{ x: "-110%" }}
            animate={{ x: 0 }}
            transition={{ duration: 0.35 * t, ease: "easeOut" }}
          />
          <motion.div
            className="absolute inset-0"
            style={{ backgroundImage: `radial-gradient(${INK} ${1.6 * k}px, transparent ${2 * k}px)`, backgroundSize: `${11 * k}px ${11 * k}px`, maskImage: "linear-gradient(135deg, black, transparent 70%)", WebkitMaskImage: "linear-gradient(135deg, black, transparent 70%)" }}
            initial={{ opacity: 0, scale: 1.3 }}
            animate={{ opacity: 0.35, scale: 1 }}
            transition={{ duration: 0.5 * t, delay: 0.1 * t }}
          />
        </>
      );
  }
}
