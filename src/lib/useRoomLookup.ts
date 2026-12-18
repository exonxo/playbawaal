"use client";
import { useCallback, useEffect, useState } from "react";

/** Room codes are four letters. Anything else is rejected at once instead of being searched for. */
export function isRoomCode(code: string): boolean {
  return /^[A-Z]{4}$/.test(code);
}

/**
 * What the server knows about a room code: "ok" (exists, or demo mode where it can't tell),
 * "ended" (the host ended the party), "missing" (no such room), or null while asking / unknown.
 * `recheck` asks again (used when a phone has been searching for a while).
 */
export function useRoomLookup(code: string | null) {
  const [state, setState] = useState<"ok" | "ended" | "missing" | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!code) return;
    let off = false;
    fetch(`/api/rooms/${code}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { exists?: boolean; ended?: boolean } | null) => {
        if (off || !d) return;
        setState(d.ended ? "ended" : d.exists ? "ok" : "missing");
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [code, n]);
  const recheck = useCallback(() => setN((x) => x + 1), []);
  return { lookup: state, recheck };
}
