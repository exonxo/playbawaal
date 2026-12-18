/**
 * Avatar art: one little character per avatar id, drawn in code as inline SVG (no image files).
 * Every drawing sits in a 100×100 box on top of the player's colour disc.
 * Style: soft shapes, a darker base with a lighter top layer (2-tone), a thin dark outline.
 * Small sizes drop the fine details and get thicker lines and bigger eyes so they still read.
 */
import type { ReactNode } from "react";

/** Outline colour (stays dark in every theme, the disc behind is always a bright colour). */
const O = "#2b1d14";
const PINK = "#ff7a9c";

/** How the character feels. "idle" is the everyday face; the others are for reacting to what happens in a game. */
export type AvatarMood = "idle" | "happy" | "nervous" | "sad" | "win";
export const AVATAR_MOODS: readonly AvatarMood[] = ["idle", "happy", "nervous", "sad", "win"];

interface Ctx {
  /** Small size: skip details. */
  s: boolean;
  mood: AvatarMood;
  /** Outline width in drawing units. */
  sw: number;
}

const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;

/** A filled shape: darker base, lighter copy nudged up-left, outline on top. */
function Shape({ d, fill, shade, sw, cx = 50, cy = 50, k = 0.9 }: { d: string; fill: string; shade: string; sw: number; cx?: number; cy?: number; k?: number }) {
  return (
    <>
      <path d={d} fill={shade} />
      <path d={d} fill={fill} transform={`translate(${cx - 1.5} ${cy - 2.5}) scale(${k}) translate(${-cx} ${-cy})`} />
      <path d={d} fill="none" stroke={O} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" />
    </>
  );
}

/** Flat outlined piece (ears, fins, beaks). */
function Part({ d, fill, sw }: { d: string; fill: string; sw: number }) {
  return <path d={d} fill={fill} stroke={O} strokeWidth={sw} strokeLinejoin="round" strokeLinecap="round" />;
}

type EyeKind = "dot" | "happy" | "sleepy" | "wink";

/** Eyes share the class `av-eyes` so a parent can make them blink with CSS. */
function Eyes({ c, x1, x2, y, r = 4.2, kind = "dot", color = O }: { c: Ctx; x1: number; x2: number; y: number; r?: number; kind?: EyeKind; color?: string }) {
  const rr = c.s ? r * 1.35 : r;
  const arc = (x: number, up: boolean) => (
    <path
      d={`M${x - rr} ${y + (up ? rr * 0.4 : -rr * 0.3)}q${rr} ${up ? -rr * 1.5 : rr * 1.5} ${rr * 2} 0`}
      fill="none"
      stroke={color}
      strokeWidth={c.s ? c.sw : c.sw * 0.95}
      strokeLinecap="round"
    />
  );
  const dot = (x: number) => (
    <>
      <ellipse cx={x} cy={y} rx={rr} ry={rr * 1.15} fill={color} />
      {!c.s && <circle cx={x - rr * 0.3} cy={y - rr * 0.4} r={rr * 0.34} fill="#fff" />}
    </>
  );
  if (c.mood === "happy") return <g className="av-eyes">{arc(x1, true)}{arc(x2, true)}</g>;
  if (c.mood === "win") {
    // Starry eyes.
    const star = (x: number) => (
      <>
        <path d={starPath(x, y, rr * 1.9, rr * 0.85)} fill={color} stroke={color} strokeWidth={c.sw * 0.4} strokeLinejoin="round" />
        {!c.s && <circle cx={x - rr * 0.3} cy={y - rr * 0.3} r={rr * 0.34} fill={color === "#fff" ? O : "#fff"} />}
      </>
    );
    return <g className="av-eyes">{star(x1)}{star(x2)}</g>;
  }
  if (c.mood === "nervous") {
    // Wide eyes with small pupils, and a sweat drop by the forehead.
    const wide = (x: number) => (
      <>
        <circle cx={x} cy={y} r={rr * 1.35} fill="#fff" stroke={O} strokeWidth={c.sw * 0.55} />
        <circle cx={x} cy={y + rr * 0.15} r={rr * 0.5} fill={O} />
      </>
    );
    const dx = x2 + rr * 3.2;
    const dy = y - rr * 3.4;
    return (
      <>
        <g className="av-eyes">{wide(x1)}{wide(x2)}</g>
        {!c.s && <path d={`M${dx} ${dy}q5 7.5 0 10q-5 -2.5 0 -10Z`} fill="#8fd6ff" stroke={O} strokeWidth={c.sw * 0.55} strokeLinejoin="round" />}
      </>
    );
  }
  if (c.mood === "sad") {
    // Droopy brows, smaller eyes, one tear.
    const brow = (x: number, dir: 1 | -1) => (
      <path d={`M${x - dir * rr * 1.3} ${y - rr * 1.5}L${x + dir * rr * 1.1} ${y - rr * 2.5}`} fill="none" stroke={color} strokeWidth={c.s ? c.sw * 0.8 : c.sw * 0.9} strokeLinecap="round" />
    );
    const small = (x: number) => <ellipse cx={x} cy={y + rr * 0.2} rx={rr * 0.85} ry={rr * 0.95} fill={color} />;
    return (
      <>
        <g className="av-eyes">{small(x1)}{small(x2)}</g>
        {brow(x1, 1)}
        {brow(x2, -1)}
        {!c.s && <path d={`M${x2 + rr * 0.6} ${y + rr * 1.7}q4 6 0 8q-4 -2 0 -8Z`} fill="#8fd6ff" stroke={O} strokeWidth={c.sw * 0.5} strokeLinejoin="round" />}
      </>
    );
  }
  return (
    <g className="av-eyes">
      {kind === "happy" ? arc(x1, true) : kind === "sleepy" ? arc(x1, false) : dot(x1)}
      {kind === "happy" ? arc(x2, true) : kind === "sleepy" ? arc(x2, false) : kind === "wink" ? arc(x2, true) : dot(x2)}
    </g>
  );
}

/** The mouth for every mood except "idle" (each character keeps its own idle mouth). */
function MoodMouth({ c, x, y, w }: { c: Ctx; x: number; y: number; w: number }) {
  const line = c.s ? c.sw * 0.9 : c.sw * 0.85;
  if (c.mood === "sad") return <path d={`M${x - w} ${y + w * 0.55}q${w} ${-w * 0.95} ${w * 2} 0`} fill="none" stroke={O} strokeWidth={line} strokeLinecap="round" />;
  if (c.mood === "nervous") {
    const h = w / 2;
    return <path d={`M${x - w} ${y + 2}q${h / 2} ${-h} ${h} 0t${h} 0t${h} 0t${h} 0`} fill="none" stroke={O} strokeWidth={line} strokeLinecap="round" strokeLinejoin="round" />;
  }
  const k = c.mood === "win" ? 1.2 : 1;
  const ww = w * k;
  const hh = w * (c.mood === "win" ? 1.45 : 1.05);
  return (
    <>
      <path d={`M${x - ww} ${y - 1}h${ww * 2}q0 ${hh} ${-ww} ${hh}q${-ww} 0 ${-ww} ${-hh}Z`} fill="#5a1f24" stroke={O} strokeWidth={c.sw * 0.7} strokeLinejoin="round" />
      {!c.s && <ellipse cx={x} cy={y - 1 + hh * 0.76} rx={ww * 0.5} ry={hh * 0.24} fill={PINK} />}
    </>
  );
}

function Cheeks({ c, x1, x2, y, r = 4.5 }: { c: Ctx; x1: number; x2: number; y: number; r?: number }) {
  if (c.s) return null;
  return (
    <g fill={PINK} opacity={0.55}>
      <ellipse cx={x1} cy={y} rx={r} ry={r * 0.7} />
      <ellipse cx={x2} cy={y} rx={r} ry={r * 0.7} />
    </g>
  );
}

/** Curved smile centred on x. */
function Smile({ c, x, y, w = 8, d = 5 }: { c: Ctx; x: number; y: number; w?: number; d?: number }) {
  if (c.mood !== "idle") return <MoodMouth c={c} x={x} y={y} w={w} />;
  return <path d={`M${x - w} ${y}q${w} ${d * 2} ${w * 2} 0`} fill="none" stroke={O} strokeWidth={c.s ? c.sw * 0.9 : c.sw * 0.85} strokeLinecap="round" />;
}

/** Open, laughing mouth with a tongue. */
function Grin({ c, x, y, w = 8 }: { c: Ctx; x: number; y: number; w?: number }) {
  if (c.mood !== "idle") return <MoodMouth c={c} x={x} y={y + 1} w={w} />;
  return (
    <>
      <path d={`M${x - w} ${y}h${w * 2}q0 ${w * 1.15} ${-w} ${w * 1.15}q${-w} 0 ${-w} ${-w * 1.15}Z`} fill="#5a1f24" stroke={O} strokeWidth={c.sw * 0.7} strokeLinejoin="round" />
      {!c.s && <ellipse cx={x} cy={y + w * 0.85} rx={w * 0.5} ry={w * 0.3} fill={PINK} />}
    </>
  );
}

/** Cat-style "w" mouth. */
function WMouth({ c, x, y, w = 5 }: { c: Ctx; x: number; y: number; w?: number }) {
  if (c.mood !== "idle") return <MoodMouth c={c} x={x} y={y} w={w * 1.5} />;
  return <path d={`M${x - w * 2} ${y}q${w} ${w * 1.3} ${w * 2} 0q${w} ${w * 1.3} ${w * 2} 0`} fill="none" stroke={O} strokeWidth={c.sw * 0.8} strokeLinecap="round" strokeLinejoin="round" />;
}

/** Soft white shine, big sizes only. */
function Shine({ c, x, y, rx = 6, ry = 3.5, rot = -30 }: { c: Ctx; x: number; y: number; rx?: number; ry?: number; rot?: number }) {
  if (c.s) return null;
  return <ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#fff" opacity={0.6} transform={`rotate(${rot} ${x} ${y})`} />;
}

function starPath(cx: number, cy: number, R: number, r: number, n = 5): string {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const rad = i % 2 ? r : R;
    d += `${i ? "L" : "M"}${(cx + Math.cos(a) * rad).toFixed(1)} ${(cy + Math.sin(a) * rad).toFixed(1)}`;
  }
  return d + "Z";
}

const ART: Record<string, (c: Ctx) => ReactNode> = {
  cat: (c) => (
    <>
      <Part d="M23 47L23 16L47 31Z" fill="#fff1d8" sw={c.sw} />
      <Part d="M77 47L77 16L53 31Z" fill="#f2a24a" sw={c.sw} />
      {!c.s && <path d="M28 37L28 24L39 31ZM72 37L72 24L61 31Z" fill={PINK} />}
      <Shape d={ell(50, 56, 30, 25)} fill="#fff8ea" shade="#ecd9b8" sw={c.sw} cy={56} />
      {!c.s && <path d="M58 33q10 0 17 9q-3 3-8 1q-6-3-9-10Z" fill="#f2a24a" />}
      <Eyes c={c} x1={38} x2={62} y={54} />
      <path d="M47 61h6l-3 3.6Z" fill={PINK} stroke={O} strokeWidth={c.sw * 0.5} strokeLinejoin="round" />
      <WMouth c={c} x={50} y={65.5} w={c.s ? 5 : 4} />
      {!c.s && <path d="M25 58l-9-2M25 63l-9 2M75 58l9-2M75 63l9 2" stroke={O} strokeWidth={1.6} strokeLinecap="round" />}
      <Cheeks c={c} x1={31} x2={69} y={63} />
    </>
  ),
  dog: (c) => (
    <>
      <Shape d={ell(50, 53, 27, 27)} fill="#f3c486" shade="#d69f5c" sw={c.sw} cy={53} />
      {!c.s && <ellipse cx={62} cy={46} rx={10} ry={11} fill="#b9773a" />}
      <Part d="M27 33Q9 34 13 60Q17 72 29 60Q33 46 27 33Z" fill="#8f562a" sw={c.sw} />
      <Part d="M73 33Q91 34 87 60Q83 72 71 60Q67 46 73 33Z" fill="#8f562a" sw={c.sw} />
      <ellipse cx={50} cy={64} rx={15} ry={12} fill="#fff6e6" />
      <Eyes c={c} x1={39} x2={62} y={47} />
      <ellipse cx={50} cy={58} rx={5.5} ry={4} fill={O} />
      {c.mood === "idle" ? (
        <>
          <path d="M41 65q9 6 18 0" fill="none" stroke={O} strokeWidth={c.sw * 0.8} strokeLinecap="round" />
          <path d="M46 67.5q4 13 8 0Z" fill={PINK} stroke={O} strokeWidth={c.sw * 0.6} strokeLinejoin="round" />
        </>
      ) : (
        <MoodMouth c={c} x={50} y={66} w={6.5} />
      )}
      <Shine c={c} x={38} y={33} />
    </>
  ),
  bird: (c) => (
    <>
      <Part d="M44 29Q40 13 50 19Q53 10 59 20Q60 26 54 30Z" fill="#ff8a1f" sw={c.sw} />
      <Part d="M24 52Q10 60 22 72Q28 66 28 58Z" fill="#f2a81c" sw={c.sw} />
      <Part d="M76 52Q90 60 78 72Q72 66 72 58Z" fill="#f2a81c" sw={c.sw} />
      <Shape d={ell(50, 55, 28, 28)} fill="#ffe066" shade="#f5bb2b" sw={c.sw} cy={55} />
      <Eyes c={c} x1={38} x2={62} y={48} r={4.6} />
      {c.mood === "happy" || c.mood === "win" ? (
        <>
          <path d="M42 60Q50 80 58 60Z" fill="#5a1f24" stroke={O} strokeWidth={c.sw * 0.8} strokeLinejoin="round" />
          <Part d="M41 60L50 54L59 60Z" fill="#ff8a1f" sw={c.sw * 0.8} />
        </>
      ) : (
        <Part d={c.mood === "sad" ? "M42 61L50 55L58 61L50 66Z" : c.mood === "nervous" ? "M43 59L50 56L57 59L50 63Z" : "M41 59L50 54L59 59L50 68Z"} fill="#ff8a1f" sw={c.sw * 0.8} />
      )}
      {!c.s && c.mood === "idle" && <path d="M42 59.5h16" stroke={O} strokeWidth={1.6} strokeLinecap="round" />}
      <Cheeks c={c} x1={30} x2={70} y={58} />
      <Shine c={c} x={36} y={35} />
    </>
  ),
  fish: (c) => (
    <>
      <Part d="M66 52L90 32Q84 52 90 72Z" fill="#2f66d6" sw={c.sw} />
      <Part d="M36 34Q46 16 58 34Z" fill="#2f66d6" sw={c.sw} />
      <Shape d={ell(43, 53, 29, 22)} fill="#6aa6ff" shade="#3f78e6" sw={c.sw} cx={43} cy={53} />
      {!c.s && <path d="M58 40q6 13 0 26M65 44q4 9 0 18" fill="none" stroke="#2f66d6" strokeWidth={2} strokeLinecap="round" />}
      {!c.s && <path d="M40 60q6 8 14 2" fill="none" stroke={O} strokeWidth={1.8} strokeLinecap="round" />}
      <Eyes c={c} x1={24} x2={40} y={48} r={4.4} />
      <Smile c={c} x={31} y={59} w={5} d={3} />
      <Cheeks c={c} x1={18} x2={46} y={57} r={3.5} />
      {!c.s && (
        <g fill="#fff" opacity={0.85} stroke={O} strokeWidth={1.2}>
          <circle cx={78} cy={22} r={3.5} />
          <circle cx={70} cy={14} r={2.2} />
        </g>
      )}
      <Shine c={c} x={32} y={37} />
    </>
  ),
  rabbit: (c) => (
    <>
      <g transform="rotate(-9 38 44)">
        <Part d={ell(38, 25, 8.5, 20)} fill="#ffffff" sw={c.sw} />
        {!c.s && <ellipse cx={38} cy={27} rx={3.6} ry={13} fill={PINK} />}
      </g>
      <g transform="rotate(14 62 44)">
        <Part d={ell(62, 25, 8.5, 20)} fill="#ffffff" sw={c.sw} />
        {!c.s && <ellipse cx={62} cy={27} rx={3.6} ry={13} fill={PINK} />}
      </g>
      <Shape d={ell(50, 60, 27, 22)} fill="#ffffff" shade="#d9e2f2" sw={c.sw} cy={60} />
      <Eyes c={c} x1={39} x2={61} y={57} />
      <ellipse cx={50} cy={63} rx={3} ry={2.2} fill={PINK} stroke={O} strokeWidth={c.sw * 0.45} />
      {c.mood === "idle" ? (
        <>
          <path d="M44 67q6 4 12 0" fill="none" stroke={O} strokeWidth={c.sw * 0.8} strokeLinecap="round" />
          {!c.s && <path d="M46.5 68.5h7v6.5h-7ZM50 69v6" fill="#fff" stroke={O} strokeWidth={1.5} strokeLinejoin="round" />}
        </>
      ) : (
        <MoodMouth c={c} x={50} y={68.5} w={5.5} />
      )}
      <Cheeks c={c} x1={31} x2={69} y={65} />
    </>
  ),
  squirrel: (c) => (
    <>
      <Shape d="M62 82Q94 76 88 44Q84 22 66 28Q56 34 64 46Q74 58 58 72Z" fill="#d9772a" shade="#a9541a" sw={c.sw} cx={74} cy={54} k={0.82} />
      <Part d="M25 42L25 23L39 33Z" fill="#f4a157" sw={c.sw} />
      <Part d="M61 42L60 23L47 33Z" fill="#f4a157" sw={c.sw} />
      <Shape d={ell(43, 56, 25, 22)} fill="#f7ad66" shade="#de8338" sw={c.sw} cx={43} cy={56} />
      <ellipse cx={43} cy={64} rx={14} ry={10} fill="#fff1dc" />
      <Eyes c={c} x1={33} x2={53} y={52} />
      <ellipse cx={43} cy={60} rx={3} ry={2.2} fill={O} />
      {c.mood === "idle" ? (
        <>
          <path d="M38 65q5 4 10 0" fill="none" stroke={O} strokeWidth={c.sw * 0.8} strokeLinecap="round" />
          {!c.s && <path d="M40.5 67h5v5h-5Z" fill="#fff" stroke={O} strokeWidth={1.4} strokeLinejoin="round" />}
        </>
      ) : (
        <MoodMouth c={c} x={43} y={65.5} w={5} />
      )}
      <Cheeks c={c} x1={26} x2={60} y={62} r={3.6} />
    </>
  ),
  turtle: (c) => (
    <>
      <Part d={ell(22, 66, 8, 6)} fill="#cfe86e" sw={c.sw} />
      <Part d={ell(78, 66, 8, 6)} fill="#cfe86e" sw={c.sw} />
      <Shape d="M17 62Q17 22 50 21Q83 22 83 62Q50 70 17 62Z" fill="#c98845" shade="#9c5f26" sw={c.sw} cy={44} />
      {!c.s && <path d="M50 22v14M36 40l14-4l14 4M36 40l-10 12M64 40l10 12M36 40l4 16M64 40l-4 16" fill="none" stroke="#7a4517" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
      <Shape d={ell(50, 66, 20, 17)} fill="#e6f58c" shade="#bcd656" sw={c.sw} cy={66} />
      <Eyes c={c} x1={42} x2={58} y={63} r={3.8} kind="happy" />
      <Smile c={c} x={50} y={70} w={6} d={3.5} />
      <Cheeks c={c} x1={36} x2={64} y={70} r={3.4} />
      <Shine c={c} x={34} y={32} rx={7} />
    </>
  ),
  snail: (c) => (
    <>
      <Shape d={ell(60, 46, 25, 25)} fill="#b08cff" shade="#7c4fe0" sw={c.sw} cx={60} cy={46} />
      {c.s ? (
        <circle cx={60} cy={46} r={10} fill="none" stroke={O} strokeWidth={c.sw * 0.7} />
      ) : (
        <path d="M60 48a5 5 0 1 1 5-6a11 11 0 1 1-14-5a17 17 0 0 1 25 5" fill="none" stroke="#4d2aa8" strokeWidth={2.6} strokeLinecap="round" />
      )}
      <path d="M21 60L17 40M31 60L33 40" stroke={O} strokeWidth={c.sw} strokeLinecap="round" />
      <Shape d="M12 80Q10 60 24 57Q37 56 37 70L82 70Q92 72 87 80Z" fill="#fff0cf" shade="#e8cf9c" sw={c.sw} cx={48} cy={70} k={0.86} />
      <g stroke={O} strokeWidth={c.sw * 0.7} fill="#fff">
        <circle cx={17} cy={38} r={c.s ? 7 : 6} />
        <circle cx={33} cy={38} r={c.s ? 7 : 6} />
      </g>
      <Eyes c={c} x1={18} x2={34} y={38.5} r={c.s ? 2.4 : 2.8} />
      <Smile c={c} x={24} y={68} w={5} d={3} />
      <Cheeks c={c} x1={16} x2={33} y={72} r={3} />
      <Shine c={c} x={50} y={30} />
    </>
  ),
  panda: (c) => (
    <>
      <Part d={ell(26, 30, 11, 11)} fill="#2b2523" sw={c.sw} />
      <Part d={ell(74, 30, 11, 11)} fill="#2b2523" sw={c.sw} />
      <Shape d={ell(50, 56, 30, 26)} fill="#ffffff" shade="#d8dee8" sw={c.sw} cy={56} />
      <ellipse cx={37} cy={54} rx={9} ry={11} fill="#2b2523" transform="rotate(20 37 54)" />
      <ellipse cx={63} cy={54} rx={9} ry={11} fill="#2b2523" transform="rotate(-20 63 54)" />
      <Eyes c={c} x1={38} x2={62} y={53} r={c.s ? 3 : 3.4} color="#fff" />
      <ellipse cx={50} cy={64} rx={4} ry={2.8} fill={O} />
      <WMouth c={c} x={50} y={68} w={c.s ? 4 : 3.2} />
      <Cheeks c={c} x1={27} x2={73} y={67} r={4} />
    </>
  ),
  rocket: (c) => (
    <>
      <Part d="M38 66Q42 88 50 92Q58 88 62 66Z" fill="#ff8a1f" sw={c.sw} />
      {!c.s && <path d="M44 68Q46 80 50 83Q54 80 56 68Z" fill="#ffe066" />}
      <Part d="M30 48L13 72L31 66Z" fill="#5b5bf0" sw={c.sw} />
      <Part d="M70 48L87 72L69 66Z" fill="#5b5bf0" sw={c.sw} />
      <Shape d="M50 7Q78 30 72 68L28 68Q22 30 50 7Z" fill="#ffffff" shade="#d4dbec" sw={c.sw} cy={42} />
      <path d="M50 7Q62 17 67 30L33 30Q38 17 50 7Z" fill="#ff4d5e" stroke={O} strokeWidth={c.sw} strokeLinejoin="round" />
      <Eyes c={c} x1={41} x2={59} y={45} />
      <Grin c={c} x={50} y={53} w={c.s ? 7 : 6} />
      <Cheeks c={c} x1={34} x2={66} y={54} r={3.6} />
      <Shine c={c} x={41} y={17} rx={4} ry={2.4} rot={-45} />
    </>
  ),
  flower: (c) => (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        const x = +(50 + Math.cos(a) * 24).toFixed(1);
        const y = +(50 + Math.sin(a) * 24).toFixed(1);
        return <Shape key={i} d={ell(x, y, 14, 14)} fill="#ff7fb6" shade="#e2458a" sw={c.sw} cx={x} cy={y} />;
      })}
      <Shape d={ell(50, 50, 20, 20)} fill="#ffe066" shade="#f5bb2b" sw={c.sw} />
      <Eyes c={c} x1={42.5} x2={57.5} y={47} r={3.6} />
      <Smile c={c} x={50} y={54} w={6} d={3.6} />
      <Cheeks c={c} x1={37} x2={63} y={54} r={3.2} />
    </>
  ),
  sun: (c) => (
    <>
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <path key={i} d="M43 23L50 7L57 23Z" fill="#ff8a1f" stroke={O} strokeWidth={c.sw} strokeLinejoin="round" transform={`rotate(${i * 45} 50 50)`} />
      ))}
      <Shape d={ell(50, 50, 26, 26)} fill="#ffe066" shade="#f7b82e" sw={c.sw} />
      <Eyes c={c} x1={41} x2={59} y={46} kind="wink" />
      <Grin c={c} x={50} y={54} w={c.s ? 8 : 7} />
      <Cheeks c={c} x1={33} x2={67} y={55} r={4} />
      <Shine c={c} x={38} y={34} />
    </>
  ),
  moon: (c) => (
    <>
      <Shape d="M61.4 18.8A34 34 0 1 0 81 58A22 22 0 0 1 61.4 18.8Z" fill="#fff4b8" shade="#e6cc6a" sw={c.sw} cx={36} cy={52} k={0.88} />
      {!c.s && (
        <g fill="#e6cc6a">
          <circle cx={40} cy={30} r={3.5} />
          <circle cx={52} cy={74} r={4} />
          <circle cx={62} cy={66} r={2.2} />
        </g>
      )}
      <Eyes c={c} x1={27} x2={43} y={50} r={3.8} kind="sleepy" />
      {c.mood === "idle" ? (
        <ellipse cx={35} cy={61} rx={c.s ? 3.4 : 2.8} ry={c.s ? 3.8 : 3.2} fill="#5a1f24" stroke={O} strokeWidth={c.sw * 0.5} />
      ) : (
        <MoodMouth c={c} x={35} y={59} w={5} />
      )}
      <Cheeks c={c} x1={21} x2={48} y={58} r={3.4} />
      {!c.s && <path d={starPath(73, 36, 9, 4)} fill="#ffe066" stroke={O} strokeWidth={1.8} strokeLinejoin="round" />}
      {!c.s && c.mood === "idle" && <path d="M62 8h7l-7 8h7" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}
    </>
  ),
  star: (c) => (
    <>
      <Shape d={starPath(50, 52, 40, 21)} fill="#ffe066" shade="#f5b42a" sw={c.sw * 1.1} cy={52} k={0.86} />
      <Eyes c={c} x1={42.5} x2={57.5} y={49} r={3.8} />
      <Grin c={c} x={50} y={56} w={c.s ? 6.5 : 5.5} />
      <Cheeks c={c} x1={35} x2={65} y={57} r={3.4} />
      <Shine c={c} x={47} y={24} rx={3} ry={5} rot={10} />
    </>
  ),
  flame: (c) => (
    <>
      <Shape d="M50 8Q58 26 71 38Q83 52 77 69Q70 88 50 90Q30 88 23 69Q18 52 32 40Q35 50 42 46Q40 26 50 8Z" fill="#ff7a2a" shade="#e2440f" sw={c.sw} cy={56} k={0.88} />
      <path d="M50 42Q66 55 64 70Q61 84 50 85Q39 84 36 70Q34 55 50 42Z" fill="#ffe066" />
      <Eyes c={c} x1={43.5} x2={56.5} y={64} r={3.6} />
      <Smile c={c} x={50} y={71} w={6} d={4} />
      <Cheeks c={c} x1={38} x2={62} y={71} r={3} />
      <Shine c={c} x={34} y={56} rx={3} ry={5} rot={20} />
    </>
  ),
  gem: (c) => (
    <>
      <Shape d="M30 20L70 20L88 42L50 88L12 42Z" fill="#8fb6ff" shade="#4a78e6" sw={c.sw} cy={50} k={0.86} />
      {!c.s && <path d="M12 42L88 42M30 20L38 42L50 88M70 20L62 42L50 88M50 20L38 42M50 20L62 42" fill="none" stroke="#2f55c0" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" opacity={0.75} />}
      {!c.s && <path d="M30 20L50 20L38 42L12 42Z" fill="#fff" opacity={0.35} />}
      <Eyes c={c} x1={41} x2={59} y={53} />
      <Smile c={c} x={50} y={61} w={6} d={4} />
      <Cheeks c={c} x1={33} x2={67} y={60} r={3.4} />
      {!c.s && <path d={starPath(80, 20, 8, 2.6, 4)} fill="#fff" stroke={O} strokeWidth={1.4} strokeLinejoin="round" />}
    </>
  ),
  feather: (c) => (
    <>
      <path d="M40 70L20 92" stroke={O} strokeWidth={c.sw * 1.4} strokeLinecap="round" />
      <Shape d="M74 9Q92 40 66 68Q52 82 32 80Q26 60 38 40Q50 20 74 9Z" fill="#5fe0d0" shade="#14a596" sw={c.sw} cx={56} cy={48} k={0.86} />
      {!c.s && <path d="M70 16Q56 48 36 76M60 34l12-2M52 48l16 0M45 60l14 4M58 34l-8-8M50 48l-9-7" fill="none" stroke="#0b7a6f" strokeWidth={1.8} strokeLinecap="round" opacity={0.8} />}
      {!c.s && <path d="M74 9Q84 26 80 42Q70 30 62 16Q68 12 74 9Z" fill="#fff" opacity={0.45} />}
      <Eyes c={c} x1={48} x2={63} y={48} r={3.8} />
      <Smile c={c} x={55} y={56} w={5} d={3.4} />
      <Cheeks c={c} x1={42} x2={69} y={55} r={3} />
    </>
  ),
  origami: (c) => (
    <>
      <Shape d="M50 10L76 54L24 54Z" fill="#ffffff" shade="#e3dccd" sw={c.sw} cy={40} k={0.84} />
      {!c.s && <path d="M50 12L50 54" stroke="#b9ae98" strokeWidth={1.8} strokeLinecap="round" />}
      {!c.s && <path d="M50 10L76 54L50 54Z" fill="#000" opacity={0.07} />}
      <Shape d="M9 54L91 54L73 82L27 82Z" fill="#ff6b6b" shade="#d83c3c" sw={c.sw} cy={68} k={0.86} />
      {!c.s && <path d="M35 54L50 82L65 54" fill="none" stroke="#b02a2a" strokeWidth={1.8} strokeLinejoin="round" opacity={0.6} />}
      <Eyes c={c} x1={41} x2={59} y={64} r={3.8} />
      <Smile c={c} x={50} y={70} w={6} d={3.6} />
      <Cheeks c={c} x1={33} x2={67} y={71} r={3.2} />
    </>
  ),
};

/** Avatar ids that have their own drawing. */
export const AVATAR_ART_IDS: readonly string[] = Object.keys(ART);

/** Used when an avatar id is unknown (old saved data, bad input). */
export const FALLBACK_AVATAR = "star";

export function hasAvatarArt(id: string | undefined): boolean {
  return !!id && Object.prototype.hasOwnProperty.call(ART, id);
}

/** Fun, family-safe names shown in the picker (and usable anywhere as a label). English first, a few with a desi touch. */
export const AVATAR_NAMES: Record<string, string> = {
  cat: "Captain Whiskers",
  dog: "Sheru",
  bird: "Chirpy",
  fish: "Bubbles",
  rabbit: "Hopscotch",
  squirrel: "Nutty",
  turtle: "Shelly",
  snail: "Zoomer",
  panda: "Laddoo",
  rocket: "Rocket Rani",
  flower: "Daisy",
  sun: "Sunny",
  moon: "Chanda Mama",
  star: "Twinkle",
  flame: "Sparky",
  gem: "Jewel",
  feather: "Tickles",
  origami: "Sailor",
};

export function avatarName(id: string | undefined): string {
  return AVATAR_NAMES[hasAvatarArt(id) ? (id as string) : FALLBACK_AVATAR];
}

/**
 * The character only (transparent background): put it on a disc of the player's colour.
 * `size` is the rendered size in px; below 36px the drawing is simplified.
 * `mood` changes the face (and adds a sweat drop, a tear or sparkles at bigger sizes); it defaults to "idle".
 */
export function AvatarArt({ id, size = 40, mood = "idle", className }: { id: string | undefined; size?: number; mood?: AvatarMood; className?: string }) {
  const key = hasAvatarArt(id) ? (id as string) : FALLBACK_AVATAR;
  const s = size < 36;
  const m: AvatarMood = AVATAR_MOODS.includes(mood) ? mood : "idle";
  const c: Ctx = { s, mood: m, sw: s ? 5 : size < 64 ? 3.6 : 2.7 };
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" className={className} data-avatar={key} data-mood={m === "idle" ? undefined : m} aria-hidden focusable="false" style={{ display: "block", overflow: "visible" }}>
      {/* Lit disc: a soft highlight on top, a soft shade at the bottom. */}
      {!s && (
        <>
          <path d="M3 62A50 50 0 0 0 97 62A50 46 0 0 1 3 62Z" fill="#000" opacity={0.1} />
          <path d="M8 36A46 46 0 0 1 92 36A50 40 0 0 0 8 36Z" fill="#fff" opacity={0.28} />
        </>
      )}
      {/* Sad characters droop a little, winners jump up. */}
      <g transform={`translate(50 ${m === "sad" && !s ? 53 : m === "win" && !s ? 48 : 50}) scale(0.86) translate(-50 -50)`}>{ART[key](c)}</g>
      {m === "win" && !s && (
        <g fill="#fff" stroke={O} strokeWidth={1.6} strokeLinejoin="round">
          <path d={starPath(13, 30, 7, 2.4, 4)} />
          <path d={starPath(88, 24, 6, 2, 4)} />
          <path d={starPath(84, 76, 4.5, 1.6, 4)} />
        </g>
      )}
    </svg>
  );
}
