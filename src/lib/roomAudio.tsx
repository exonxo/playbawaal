"use client";
import { createContext, useCallback, useContext, useEffect, useRef } from "react";
import { playSfx, vibrate, type Sfx } from "./sfx";

interface RoomAudio {
  /** Everyone is in one room (sounds for shared events play only on the host/TV). */
  together: boolean;
  /** This device is the host phone or the TV. */
  isStage: boolean;
  /** A TV is showing the room; in one room it, not the host phone, plays shared sounds. */
  tvOn?: boolean;
  /** This device is the TV. */
  isTv?: boolean;
}

/** A named sound, or any other sound to play (e.g. an avatar's signature). */
export type Cue = Sfx | (() => void);
const play = (c: Cue) => (typeof c === "function" ? c() : playSfx(c));

const Ctx = createContext<RoomAudio>({ together: true, isStage: false });

export const RoomAudioProvider = Ctx.Provider;

/**
 * shared(): events everyone experiences (new number, reveal). In one room only the
 * host phone / TV plays them, so six phones don't all ding at once.
 * mine(): feedback just for this player (your answer was right, your turn).
 */
/** True once the page has had a tap or key press (vibration is only allowed after one). */
export function canVibrate(): boolean {
  if (typeof navigator === "undefined") return false;
  return (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
}

export function useSfx() {
  const { together, isStage, tvOn = false, isTv = false } = useContext(Ctx);
  // In one room exactly one device plays shared sounds: the TV if there is one, else the host phone.
  const playsShared = !together || (isStage && (isTv || !tvOn));
  const shared = useCallback(
    (s: Cue) => {
      if (playsShared) play(s);
    },
    [playsShared],
  );
  const mine = useCallback((s: Cue, buzz?: number | number[]) => {
    play(s);
    // Browsers refuse to vibrate before the first tap and log a warning; skip the buzz until then.
    if (buzz && canVibrate()) vibrate(buzz);
  }, []);
  return { shared, mine, together, isStage, playsShared };
}

/** Runs `fn` when `value` changes after the first render. */
export function useOnChange<T>(value: T, fn: (next: T, prev: T) => void) {
  const prev = useRef(value);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  useEffect(() => {
    if (!Object.is(prev.current, value)) {
      const p = prev.current;
      prev.current = value;
      fnRef.current(value, p);
    }
  }, [value]);
}
