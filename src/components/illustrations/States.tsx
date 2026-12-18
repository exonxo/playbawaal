import type { ReactNode } from "react";

/**
 * Illustrated empty / waiting states. Inline SVG on a 160×120 canvas, original drawings,
 * decorative (aria-hidden): always pair one with a text heading.
 * Colours come from theme variables (--ink, --paper, --turmeric, --vermilion, --leaf),
 * so they follow light and dark themes. `size` is the rendered width in px (height = ¾).
 */
type Props = { size?: number; className?: string };

const INK = "var(--ink)";
const PAPER = "var(--paper)";
const Y = "var(--turmeric)";
const R = "var(--vermilion)";
const G = "var(--leaf)";
const SOFT = "var(--bg-2)";
const DISPLAY = { fontFamily: "var(--font-display)" };

const ln = { stroke: INK, strokeWidth: 2.2, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const thin = { ...ln, strokeWidth: 1.6 };
const open = { ...ln, fill: "none" };

function Frame({ size = 160, className = "", children }: Props & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 160 120" width={size} height={size * 0.75} className={`shrink-0 ${className}`} aria-hidden focusable="false">
      {children}
    </svg>
  );
}

function Ground({ cx = 80, rx = 46 }: { cx?: number; rx?: number }) {
  return <ellipse cx={cx} cy={108} rx={rx} ry={5} fill={INK} opacity={0.12} />;
}

function Spark({ x, y, s = 6, fill = Y }: { x: number; y: number; s?: number; fill?: string }) {
  const k = s * 0.28;
  return <path d={`M${x} ${y - s} L${x + k} ${y - k} L${x + s} ${y} L${x + k} ${y + k} L${x} ${y + s} L${x - k} ${y + k} L${x - s} ${y} L${x - k} ${y - k} Z`} fill={fill} {...thin} />;
}

/** A simple round friend: head and shoulders in one colour. */
function Friend({ x, y, fill }: { x: number; y: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-15 30v-6a15 15 0 0 1 30 0v6Z" fill={fill} {...ln} />
      <circle cx="0" cy="-2" r="11" fill={PAPER} {...ln} />
      <circle cx="-4" cy="-3" r="1.5" fill={INK} />
      <circle cx="4" cy="-3" r="1.5" fill={INK} />
      <path d="M-4 2.500q4 3.500 8 0" {...open} strokeWidth={1.6} />
    </g>
  );
}

/** Searching for the host's room: a phone with a magnifier, signal rings going out. */
export function FindingParty(p: Props) {
  return (
    <Frame {...p}>
      <Ground />
      <path d="M92 40q14 20 0 40" {...open} opacity={0.9} />
      <path d="M104 30q22 30 0 60" {...open} opacity={0.55} />
      <path d="M116 20q30 40 0 80" {...open} opacity={0.25} />
      <rect x="44" y="22" width="40" height="78" rx="9" fill={PAPER} {...ln} />
      <rect x="50" y="32" width="28" height="48" rx="4" fill={Y} {...thin} />
      <circle cx="64" cy="90" r="3" fill={INK} />
      <circle cx="63" cy="52" r="8" fill={PAPER} {...thin} />
      <path d="M69 58l6 6" {...open} strokeWidth={3} />
      <Spark x={26} y={34} s={6} fill={PAPER} />
      <Spark x={138} y={100} s={5} />
    </Frame>
  );
}

/** Host is choosing a game: a hand of cards with one being picked. */
export function WaitingForHost(p: Props) {
  return (
    <Frame {...p}>
      <Ground />
      {[
        [-22, SOFT],
        [-4, PAPER],
        [20, SOFT],
      ].map(([rot, fill], i) => (
        <g key={i} transform={`rotate(${rot} 80 130)`}>
          <rect x="60" y="38" width="40" height="58" rx="7" fill={fill as string} {...ln} />
          <path d="M70 52h20M70 60h12" {...open} strokeWidth={1.6} opacity={0.3} />
        </g>
      ))}
      <g transform="rotate(4 80 40)">
        <rect x="60" y="10" width="40" height="58" rx="7" fill={Y} {...ln} />
        <text x="80" y="50" textAnchor="middle" fontSize="30" fontWeight="800" fill="#1e1a17" style={DISPLAY}>
          ?
        </text>
      </g>
      <circle cx="126" cy="30" r="3" fill={INK} opacity={0.75} />
      <circle cx="137" cy="30" r="3" fill={INK} opacity={0.45} />
      <circle cx="148" cy="30" r="3" fill={INK} opacity={0.2} />
      <Spark x={26} y={46} s={6} fill={PAPER} />
    </Frame>
  );
}

/** Nothing scored yet: an empty podium with a star still to be won. */
export function NoScoresYet(p: Props) {
  return (
    <Frame {...p}>
      <Ground rx={56} />
      <rect x="26" y="74" width="36" height="32" rx="4" fill={SOFT} {...ln} />
      <rect x="62" y="54" width="36" height="52" rx="4" fill={Y} {...ln} />
      <rect x="98" y="84" width="36" height="22" rx="4" fill={SOFT} {...ln} />
      <text x="80" y="86" textAnchor="middle" fontSize="20" fontWeight="800" fill="#1e1a17" style={DISPLAY}>1</text>
      <text x="44" y="97" textAnchor="middle" fontSize="15" fontWeight="800" fill={INK} opacity={0.6} style={DISPLAY}>2</text>
      <text x="116" y="101" textAnchor="middle" fontSize="13" fontWeight="800" fill={INK} opacity={0.6} style={DISPLAY}>3</text>
      <circle cx="80" cy="30" r="14" fill="none" {...ln} strokeDasharray="3 6" opacity={0.55} />
      <Spark x={80} y={30} s={7} />
      <Spark x={30} y={50} s={4.5} fill={PAPER} />
      <Spark x={130} y={58} s={5} fill={PAPER} />
    </Frame>
  );
}

/** The party is over: bunting above a closed door with a smiling tag on it. */
export function PartyEnded(p: Props) {
  return (
    <Frame {...p}>
      <Ground rx={50} />
      <path d="M8 12q72 30 144 0" {...open} strokeWidth={1.8} />
      {[
        [26, 19, R],
        [52, 25.5, Y],
        [80, 27.5, G],
        [108, 25.5, Y],
        [134, 19, R],
      ].map(([x, y, c], i) => (
        <path key={i} d={`M${(x as number) - 6} ${y}h12l-6 12Z`} fill={c as string} {...thin} />
      ))}
      <rect x="54" y="46" width="52" height="60" rx="5" fill={PAPER} {...ln} />
      <rect x="61" y="53" width="38" height="20" rx="3" fill={SOFT} {...thin} />
      <rect x="61" y="79" width="38" height="20" rx="3" fill={SOFT} {...thin} />
      <circle cx="99" cy="76" r="2.6" fill={INK} />
      <g transform="rotate(-8 80 66)">
        <rect x="64" y="56" width="32" height="18" rx="4" fill={Y} {...ln} />
        <circle cx="74" cy="63" r="1.5" fill="#1e1a17" />
        <circle cx="86" cy="63" r="1.5" fill="#1e1a17" />
        <path d="M74 67q6 4.500 12 0" fill="none" stroke="#1e1a17" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d="M122 100q6-10 14-6-2 9-14 6Z" fill={G} {...thin} />
      <path d="M38 102q-7-9-14-4 3 8 14 4Z" fill={R} {...thin} />
    </Frame>
  );
}

/** Wrong or expired code: a ticket stub with the code struck out. */
export function HostNotFound(p: Props) {
  return (
    <Frame {...p}>
      <Ground />
      <g transform="rotate(-6 80 62)">
        <path d="M30 36h100v16a8 8 0 0 0 0 16v16H30V68a8 8 0 0 0 0-16Z" fill={PAPER} {...ln} />
        <path d="M100 38v44" {...open} strokeWidth={1.6} strokeDasharray="2 5" />
        {[42, 56, 70, 84].map((x) => (
          <rect key={x} x={x} y={50} width="10" height="18" rx="3" fill={SOFT} {...thin} />
        ))}
        <path d="M40 66 96 52" stroke={R} strokeWidth="3.2" strokeLinecap="round" />
        <text x="115" y="68" textAnchor="middle" fontSize="22" fontWeight="800" fill={R} style={DISPLAY}>?</text>
      </g>
      <circle cx="130" cy="24" r="11" fill={Y} {...ln} />
      <path d="M130 18v7" fill="none" stroke="#1e1a17" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="130" cy="29.5" r="1.7" fill="#1e1a17" />
      <Spark x={26} y={30} s={5} fill={PAPER} />
    </Frame>
  );
}

/** Empty lobby: one friend, two dashed seats waiting, and an invite on its way. */
export function EmptyLobby(p: Props) {
  return (
    <Frame {...p}>
      <Ground rx={58} />
      <Friend x={40} y={76} fill={Y} />
      {[82, 122].map((x) => (
        <g key={x} opacity={0.6}>
          <circle cx={x} cy={74} r="11" fill="none" {...thin} strokeDasharray="3 5" />
          <path d={`M${x - 15} 106v-6a15 15 0 0 1 30 0v6Z`} fill="none" {...thin} strokeDasharray="3 5" />
          <path d={`M${x - 4} 74h8M${x} 70v8`} {...open} strokeWidth={2} />
        </g>
      ))}
      <g transform="rotate(8 112 28)">
        <rect x="92" y="12" width="40" height="28" rx="4" fill={PAPER} {...ln} />
        <path d="M93 14 112 29l19-15" {...open} />
        <circle cx="112" cy="29" r="4.5" fill={R} {...thin} />
      </g>
      <path d="M56 50q12-20 30-22" {...open} strokeWidth={1.8} strokeDasharray="2 6" />
      <Spark x={22} y={32} s={5} fill={PAPER} />
    </Frame>
  );
}

/** A small stage with a marquee and curtains, for the TV lobby. */
export function TvStage(p: Props) {
  return (
    <Frame {...p}>
      <Ground rx={64} />
      <rect x="14" y="94" width="132" height="12" rx="4" fill={SOFT} {...ln} />
      <path d="M22 22h116v72H22Z" fill={PAPER} {...ln} />
      <path d="M22 22h30q2 44-16 72H22Z" fill={R} {...ln} />
      <path d="M138 22h-30q-2 44 16 72h14Z" fill={R} {...ln} />
      <path d="M32 24q2 40-8 68M128 24q-2 40 8 68" {...open} strokeWidth={1.4} opacity={0.35} />
      <path d="M16 10h128a4 4 0 0 1 4 4v10H12V14a4 4 0 0 1 4-4Z" fill={Y} {...ln} />
      {[26, 44, 62, 80, 98, 116, 134].map((x, i) => (
        <circle key={x} cx={x} cy={17} r="3" fill={i % 2 ? PAPER : R} {...thin} />
      ))}
      <ellipse cx="80" cy="89" rx="26" ry="4.5" fill={Y} opacity={0.55} />
      <Spark x={80} y={58} s={13} />
      <Spark x={60} y={40} s={4.5} fill={PAPER} />
      <Spark x={102} y={76} s={4} fill={PAPER} />
    </Frame>
  );
}
