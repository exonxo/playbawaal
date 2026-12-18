/**
 * Motion for the paper theme. Durations are in seconds (motion's unit).
 *
 * THE MOTION LANGUAGE — four named motions; everything on screen should use one of them:
 *   enter      content arriving (screens, cards, list rows, sheets)
 *   settle     a thing landing where it belongs (selection, a chip joining, a press releasing)
 *   celebrate  a win or success (winner card, correct answer, prize claimed)
 *   exit       content leaving (always quicker than it came)
 * Each has `initial / animate / exit` targets, a `transition`, and a `reduced` variant that
 * only fades. Use `motionFor(name, reduce)` to spread onto a motion element. The same four
 * exist in CSS as `.m-enter`, `.m-settle`, `.m-celebrate`, `.m-exit` (see globals.css);
 * only transform and opacity ever animate.
 */
export const ease = {
  /** Default: quick start, soft landing. */
  out: [0.2, 0, 0, 1] as const,
  /** Exits: accelerate away. */
  in: [0.4, 0, 1, 1] as const,
  /** Count-ups and long reveals. */
  expo: [0.16, 1, 0.3, 1] as const,
};

export const dur = {
  pressDown: 0.09,
  pressUp: 0.16,
  select: 0.22,
  sheetOpen: 0.42,
  sheetClose: 0.26,
  screen: 0.32,
  screenExit: 0.18,
  reveal: 0.7,
  count: 1,
  stagger: 0.04,
  staggerMax: 0.3,
  celebrate: 0.5,
  /** Reduced-motion fades. */
  fade: 0.15,
};

const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: dur.fade, ease: "linear" } } as const;

export const motions = {
  /** Content arriving: fade up 12px, quick start and soft landing. Screens, cards, rows, messages. */
  enter: {
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -8 },
    transition: { duration: dur.screen, ease: ease.out },
    reduced: fade,
  },
  /** A thing landing in its place: short spring with a hint of bounce. Selections, joining chips, toggles. */
  settle: {
    initial: { opacity: 0, scale: 0.9 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.96 },
    transition: { type: "spring", visualDuration: dur.select, bounce: 0.15 },
    reduced: fade,
  },
  /** A win or success: bigger spring that overshoots once. Winner cards, prizes, correct answers. Use sparingly. */
  celebrate: {
    initial: { opacity: 0, scale: 0.8, rotate: -3 },
    animate: { opacity: 1, scale: 1, rotate: 0 },
    exit: { opacity: 0, scale: 0.96 },
    transition: { type: "spring", visualDuration: dur.celebrate, bounce: 0.25 },
    reduced: fade,
  },
  /** Content leaving: fade and lift 8px, accelerating away; always faster than enter. */
  exit: {
    initial: { opacity: 1, y: 0 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -8 },
    transition: { duration: dur.screenExit, ease: ease.in },
    reduced: fade,
  },
} as const;

export type MotionName = keyof typeof motions;

/**
 * Props for a motion element: `<motion.div {...motionFor("enter", reduce)} />`.
 * Pass `useReducedMotion()` as `reduce` to get the fade-only variant. Leaving uses the `exit` motion's timing.
 */
export function motionFor(name: MotionName, reduce?: boolean | null) {
  const m = motions[name];
  if (reduce) return { initial: m.reduced.initial, animate: { ...m.reduced.animate, transition: m.reduced.transition }, exit: { ...m.reduced.exit, transition: m.reduced.transition } };
  return { initial: m.initial, animate: { ...m.animate, transition: m.transition }, exit: { ...m.exit, transition: motions.exit.transition } };
}

export const spring = {
  /** = motions.settle */
  select: motions.settle.transition,
  sheet: { type: "spring", visualDuration: dur.sheetOpen, bounce: 0.1 } as const,
  /** = motions.celebrate */
  settle: motions.celebrate.transition,
};

/** Delay for item i in a staggered list, capped so long lists don't drag. */
export function staggerDelay(i: number, base = 0): number {
  return base + Math.min(i * dur.stagger, dur.staggerMax);
}

/** Screen-level enter/exit (= motions.enter in, motions.exit out). */
export const screenIn = {
  initial: motions.enter.initial,
  animate: { ...motions.enter.animate, transition: motions.enter.transition },
  exit: { ...motions.exit.exit, transition: motions.exit.transition },
};
