import * as React from "react";
import type { ReactNode } from "react";
// The art map below is JSX built when this file loads; plain scripts (tests) need React in scope for that.
void React;

/**
 * One small original drawing per game, for tiles, sheets and rules pages.
 * Pure inline SVG on a 120×80 canvas; decorative (aria-hidden). Objects carry their own
 * cream/colour fills and ink lines, so they read on any tile colour.
 */
const I = "#1e1a17";
const C = "#fffdf8";
const Y = "#f2b632";
const R = "#c23a22";
const G = "#2f7d4f";
const B = "#2a5bd7";

const ln = { stroke: I, strokeWidth: 2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const thin = { ...ln, strokeWidth: 1.5 };
const none = { ...ln, fill: "none" };

/** Soft contact shadow under an object. */
function Ground({ cx = 60, cy = 71, rx = 30 }: { cx?: number; cy?: number; rx?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={3.5} fill={I} opacity={0.16} />;
}

/** Four-point sparkle. */
function Spark({ x, y, s = 5, fill = Y }: { x: number; y: number; s?: number; fill?: string }) {
  const k = s * 0.28;
  return <path d={`M${x} ${y - s} L${x + k} ${y - k} L${x + s} ${y} L${x + k} ${y + k} L${x} ${y + s} L${x - k} ${y + k} L${x - s} ${y} L${x - k} ${y - k} Z`} fill={fill} {...thin} />;
}

const ART: Record<string, ReactNode> = {
  /* Envelope with a secret chit and a wax seal. */
  "chor-kaun": (
    <>
      <Ground rx={34} />
      <rect x="40" y="10" width="40" height="34" rx="3" fill={C} transform="rotate(-6 60 27)" {...ln} />
      <text x="60" y="30" textAnchor="middle" fontSize="17" fontWeight="800" fill={I} transform="rotate(-6 60 27)">?</text>
      <path d="M26 32h68a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4V36a4 4 0 0 1 4-4Z" fill="#f7d98a" {...ln} />
      <path d="M22.5 35 60 56l37.500-21" {...none} />
      <path d="M23 66.500 47 49M97 66.500 73 49" {...none} opacity={0.35} />
      <circle cx="60" cy="55" r="7.5" fill={R} {...ln} />
      <path d="M56.500 54.500c1.200-1.400 2.400-1.400 3.500 0 1.100-1.400 2.300-1.400 3.500 0" {...none} stroke={C} strokeWidth={1.6} />
    </>
  ),
  /* Housie ticket with marked numbers and a called-number token. */
  housie: (
    <>
      <Ground rx={36} />
      <g transform="rotate(-5 56 40)">
        <path d="M16 18h80v12a5 5 0 0 0 0 10v12a5 5 0 0 0 0 10H16V52a5 5 0 0 0 0-10V30a5 5 0 0 0 0-10Z" fill={C} {...ln} />
        {[0, 1, 2].map((r) =>
          [0, 1, 2, 3, 4].map((c) => {
            const on = (r * 5 + c) % 4 === 1 || (r === 2 && c === 0);
            return <rect key={`${r}${c}`} x={24 + c * 14} y={23 + r * 12.5} width="11" height="9.5" rx="2.5" fill={on ? Y : "#efe6d6"} stroke={I} strokeWidth={on ? 1.5 : 0} />;
          }),
        )}
      </g>
      <circle cx="92" cy="54" r="14" fill={R} {...ln} />
      <circle cx="92" cy="54" r="9.5" fill={C} stroke={I} strokeWidth="1.5" />
      <text x="92" y="58.5" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={I}>22</text>
    </>
  ),
  /* Emoji tiles adding up to a guess. */
  "emoji-picture": (
    <>
      <Ground rx={36} />
      <rect x="14" y="22" width="36" height="36" rx="9" fill={C} transform="rotate(-7 32 40)" {...ln} />
      <g transform="rotate(-7 32 40)">
        <circle cx="32" cy="40" r="11.5" fill={Y} {...thin} />
        <circle cx="28" cy="37.5" r="1.6" fill={I} />
        <circle cx="36" cy="37.5" r="1.6" fill={I} />
        <path d="M26.500 42.500q5.500 5.500 11 0" {...none} strokeWidth={1.8} />
      </g>
      <path d="M57 40h8M61 36v8" {...none} strokeWidth={2.6} />
      <rect x="71" y="20" width="36" height="36" rx="9" fill={C} transform="rotate(6 89 38)" {...ln} />
      <path d="M89 48c-9-6-12-10.500-12-14.500a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 4-3 8.500-12 14.500Z" fill={R} transform="rotate(6 89 38)" {...thin} />
      <Spark x={61} y={18} s={5} />
    </>
  ),
  /* Clapperboard. */
  charades: (
    <>
      <Ground rx={32} />
      <rect x="30" y="32" width="60" height="36" rx="5" fill={C} {...ln} />
      <path d="M38 46h26M38 54h44M38 61h18" {...none} strokeWidth={1.6} opacity={0.4} />
      <g transform="rotate(-13 30 31)">
        <rect x="30" y="19" width="60" height="12" rx="3" fill={I} {...ln} />
        {[36, 50, 64, 78].map((x) => (
          <path key={x} d={`M${x} 30l6-10h6l-6 10Z`} fill={C} />
        ))}
      </g>
      <circle cx="33" cy="32" r="2.5" fill={Y} {...thin} />
      <Spark x={99} y={22} s={6} />
      <Spark x={20} y={50} s={4} fill={C} />
    </>
  ),
  /* Cassette and a couple of notes. */
  antakshari: (
    <>
      <Ground rx={36} />
      <rect x="18" y="20" width="74" height="48" rx="6" fill={C} {...ln} />
      <rect x="26" y="27" width="58" height="22" rx="11" fill={Y} {...ln} />
      <circle cx="40" cy="38" r="5.5" fill={C} {...thin} />
      <circle cx="70" cy="38" r="5.5" fill={C} {...thin} />
      <circle cx="40" cy="38" r="1.5" fill={I} />
      <circle cx="70" cy="38" r="1.5" fill={I} />
      <path d="M48 38h14" {...none} strokeWidth={1.5} />
      <path d="M32 68l5-11h36l5 11" fill="#efe6d6" {...ln} />
      <path d="M100 14v17" {...none} strokeWidth={2.4} />
      <path d="M100 14q7 1 8 8" {...none} strokeWidth={2.4} />
      <ellipse cx="96" cy="32" rx="5" ry="3.8" fill={R} transform="rotate(-18 96 32)" {...thin} />
      <ellipse cx="105" cy="52" rx="3.8" ry="2.9" fill={Y} transform="rotate(-18 105 52)" {...thin} />
      <path d="M108 51V41" {...none} strokeWidth={2} />
    </>
  ),
  /* Megaphone with sound waves. */
  "sound-guru": (
    <>
      <Ground cx={52} rx={30} />
      <path d="M38 56l5 11h9l-3-11" fill={C} {...ln} />
      <path d="M22 32h16l34-17v50L38 50H22a4 4 0 0 1-4-4V36a4 4 0 0 1 4-4Z" fill={C} {...ln} />
      <path d="M38 32v18" {...none} />
      <path d="M72 15v50" stroke={Y} strokeWidth="5" strokeLinecap="round" />
      <path d="M72 15v50" {...none} />
      <path d="M82 30q7 10 0 20" {...none} strokeWidth={2.6} />
      <path d="M91 22q13 18 0 36" {...none} strokeWidth={2.6} />
      <path d="M100 15q18 25 0 50" {...none} strokeWidth={2.6} opacity={0.5} />
    </>
  ),
  /* Sketch pad with a doodle and a pencil. */
  "draw-guess": (
    <>
      <Ground rx={34} />
      <rect x="22" y="16" width="58" height="52" rx="5" fill={C} {...ln} />
      {[32, 42, 52, 62, 72].map((x) => (
        <path key={x} d={`M${x} 12v8`} {...none} strokeWidth={2.4} />
      ))}
      <path d="M31 54c5-18 11 6 17-8s9-10 13-2 6 8 10 2" fill="none" stroke={B} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36" cy="33" r="5" fill={Y} {...thin} />
      <g transform="rotate(38 88 44)">
        <rect x="83" y="14" width="10" height="44" rx="2" fill={Y} {...ln} />
        <rect x="83" y="14" width="10" height="8" rx="2" fill={R} {...ln} />
        <path d="M83 58l5 10 5-10Z" fill={C} {...ln} />
        <path d="M86.500 64.500l1.500 3.500 1.500-3.500Z" fill={I} />
      </g>
    </>
  ),
  /* Crown over four folded chits. */
  "raja-mantri": (
    <>
      <Ground rx={36} />
      {[
        [20, 46, -14],
        [44, 50, 5],
        [68, 47, -4],
        [86, 44, 16],
      ].map(([x, y, r], i) => (
        <g key={i} transform={`rotate(${r} ${x + 11} ${y + 9})`}>
          <rect x={x} y={y} width="22" height="18" rx="2" fill={C} {...ln} />
          <path d={`M${x + 11} ${y}v18`} {...none} strokeWidth={1.2} opacity={0.35} />
        </g>
      ))}
      <path d="M38 40l-5-24 14 11 13-17 13 17 14-11-5 24Z" fill={Y} {...ln} />
      <path d="M38 40h44v6H38Z" fill={Y} {...ln} />
      <circle cx="60" cy="10" r="3" fill={C} {...thin} />
      <circle cx="33" cy="16" r="3" fill={C} {...thin} />
      <circle cx="87" cy="16" r="3" fill={C} {...thin} />
      <circle cx="60" cy="31" r="3.2" fill={B} {...thin} />
    </>
  ),
  /* Three matching cards and the odd one out. */
  "odd-word-out": (
    <>
      <Ground rx={38} />
      {[14, 39, 64].map((x, i) => (
        <g key={x}>
          <rect x={x} y={26} width="22" height="30" rx="5" fill={C} {...ln} />
          <circle cx={x + 11} cy={38} r="4.5" fill={G} {...thin} />
          <path d={`M${x + 6} 48h10`} {...none} strokeWidth={1.6} opacity={i === 1 ? 0.5 : 0.35} />
        </g>
      ))}
      <g transform="rotate(10 98 36)">
        <rect x="87" y="18" width="22" height="30" rx="5" fill={Y} {...ln} />
        <path d="M94 28.500l8 5.500-8 5.500Z" fill={R} {...thin} />
        <path d="M93 41h10" {...none} strokeWidth={1.6} opacity={0.5} />
      </g>
    </>
  ),
  /* Trophy on a stepped plinth. */
  "kaun-banega-champion": (
    <>
      <Ground rx={30} />
      <path d="M44 22H31q-1 14 14 17M76 22h13q1 14-14 17" {...none} stroke={Y} strokeWidth={5} />
      <path d="M42 12h36v16a18 18 0 0 1-36 0Z" fill={Y} {...ln} />
      <path d="M49 17v10a11 11 0 0 0 4 8.500" fill="none" stroke={C} strokeWidth="2.4" strokeLinecap="round" opacity={0.8} />
      <path d="M56 45h8v9h-8Z" fill={Y} {...ln} />
      <rect x="44" y="54" width="32" height="7" rx="2" fill={C} {...ln} />
      <rect x="37" y="61" width="46" height="8" rx="2" fill={C} {...ln} />
      <Spark x={98} y={26} s={6} fill={C} />
      <Spark x={20} y={40} s={4.5} />
    </>
  ),
  /* Board corner with a die and two tokens. */
  "ludo-yatra": (
    <>
      <Ground rx={36} />
      <g transform="rotate(-6 46 40)">
        <rect x="18" y="14" width="56" height="54" rx="6" fill={C} {...ln} />
        <rect x="23" y="19" width="20" height="19" rx="3" fill={R} {...thin} />
        <rect x="49" y="19" width="20" height="19" rx="3" fill={G} {...thin} />
        <rect x="23" y="44" width="20" height="19" rx="3" fill={B} {...thin} />
        <rect x="49" y="44" width="20" height="19" rx="3" fill={Y} {...thin} />
        <circle cx="33" cy="28.5" r="4" fill={C} {...thin} />
        <circle cx="59" cy="53.5" r="4" fill={C} {...thin} />
      </g>
      <g transform="rotate(12 94 50)">
        <rect x="80" y="36" width="28" height="28" rx="7" fill={C} {...ln} />
        <circle cx="87.5" cy="43.5" r="2.3" fill={I} />
        <circle cx="94" cy="50" r="2.3" fill={I} />
        <circle cx="100.5" cy="56.5" r="2.3" fill={I} />
        <circle cx="100.5" cy="43.5" r="2.3" fill={I} />
        <circle cx="87.5" cy="56.5" r="2.3" fill={I} />
      </g>
    </>
  ),
  /* Stopwatch and a lightning bolt. */
  "jaldi-bolo": (
    <>
      <Ground cx={52} rx={28} />
      <rect x="47" y="8" width="10" height="8" rx="2" fill={C} {...ln} />
      <path d="M73 21l5-5" {...none} strokeWidth={3} />
      <circle cx="52" cy="42" r="26" fill={C} {...ln} />
      <circle cx="52" cy="42" r="19.5" fill="#efe6d6" {...thin} />
      <path d="M52 42V27" {...none} strokeWidth={2.6} />
      <path d="M52 42l9 6" stroke={R} strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="52" cy="42" r="2.6" fill={I} />
      <path d="M98 14 84 42h10l-6 24 20-32H97l7-20Z" fill={Y} {...ln} />
    </>
  ),
  /* A fanned hand of colour cards. */
  puno: (
    <>
      <Ground rx={36} />
      {[
        [-20, G, ""],
        [-2, Y, "7"],
        [17, R, "+2"],
      ].map(([rot, fill, t], i) => (
        <g key={i} transform={`rotate(${rot} 60 86)`}>
          <rect x="43" y="12" width="34" height="50" rx="6" fill={C} {...ln} />
          <rect x="47" y="16" width="26" height="42" rx="4" fill={fill as string} />
          <ellipse cx="60" cy="37" rx="9" ry="13" fill={C} transform="rotate(24 60 37)" />
          <text x="60" y="42" textAnchor="middle" fontSize="13" fontWeight="800" fill={I}>
            {t}
          </text>
        </g>
      ))}
    </>
  ),
  /* A bottle mid-spin. */
  "spin-bottle": (
    <>
      <ellipse cx="60" cy="42" rx="44" ry="30" fill="none" stroke={C} strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity={0.7} />
      <ellipse cx="62" cy="47" rx="30" ry="6" fill={I} opacity={0.16} transform="rotate(-24 62 47)" />
      <g transform="rotate(-24 60 40)">
        <path d="M20 31h30q6 0 12 3.500t12 3.500h14a2.500 2.500 0 0 1 0 5H74q-6 0-12 3.500T50 50H20a6 6 0 0 1-6-6v-7a6 6 0 0 1 6-6Z" fill="#8fd3a8" {...ln} />
        <rect x="24" y="33.5" width="20" height="14" rx="2" fill={C} {...thin} />
        <path d="M29 38.500h10M29 43h6" {...none} strokeWidth={1.4} opacity={0.45} />
        <path d="M52 35.500q6 .5 11 3.500" fill="none" stroke={C} strokeWidth="2" strokeLinecap="round" opacity={0.9} />
      </g>
      <path d="M96 58q9-8 7-21" {...none} strokeWidth={2.4} stroke={C} />
      <path d="M99 36.500l4.200.5.800 4.500" {...none} strokeWidth={2.4} stroke={C} />
      <path d="M22 22q-8 9-5 21" {...none} strokeWidth={2.4} stroke={C} opacity={0.6} />
    </>
  ),
};

const FALLBACK = (
  <>
    <Ground rx={28} />
    <rect x="38" y="14" width="44" height="54" rx="7" fill={C} transform="rotate(-6 60 41)" {...ln} />
    <Spark x={60} y={41} s={12} />
  </>
);

export function GameArt({ id, className = "" }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden focusable="false" style={{ fontFamily: "var(--font-display)" }}>
      {ART[id] ?? FALLBACK}
    </svg>
  );
}
