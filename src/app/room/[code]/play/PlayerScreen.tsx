"use client";
import { DoorOpen, X } from "lucide-react";
import { PartyEnded } from "@/components/PartyEnded";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { GameStage } from "@/components/GameStage";
import { GameOverBar } from "@/components/GameOverBar";
import { isGameOver } from "@/lib/gameOver";
import { REMATCH_ACTION } from "@/lib/room";
import { ResultsCard } from "@/components/ResultsCard";
import { paperButtonClass } from "@/components/paper/classes";
import { BusyPaperButton } from "@/components/loaders";
import { PaperButton, PaperSheet, Sticker } from "@/components/paper/Paper";
import { RoomShell, iconButtonClass } from "@/components/RoomShell";
import { getGameInfo } from "@/games/catalog";
import { getGameModule } from "@/games/modules";
import { playSfx } from "@/lib/sfx";
import { useOnChange } from "@/lib/roomAudio";
import { EntranceOverlay } from "@/components/entrance";
import { useNow } from "@/lib/useNow";
import { isRoomCode, useRoomLookup } from "@/lib/useRoomLookup";
import { RoomNotFound } from "@/components/RoomNotFound";
import { Logo } from "@/components/Header";
import { loadIdentity, saveIdentity, usePlayerRoom, type Identity } from "@/lib/usePlayerRoom";

const noop = () => {};

/** How long a phone keeps looking for a host that never answers before it stops and says so. */
const GIVE_UP_MS = 60_000;

export function PlayerScreen({ code }: { code: string }) {
  // A malformed code (wrong length, digits) can never be a party: say so at once.
  if (!isRoomCode(code)) {
    return (
      <main className="min-h-dvh px-4 py-4">
        <Logo />
        <RoomNotFound code={code} />
      </main>
    );
  }
  return <PlayerRoom code={code} />;
}

function PlayerRoom({ code }: { code: string }) {
  const router = useRouter();
  const [me, setMe] = useState<Identity | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const { lookup, recheck } = useRoomLookup(code);
  // Searching for a host that never answers stops after a while (and can be restarted).
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const id = loadIdentity();
    if (!id.name) router.replace(`/join?code=${code}`);
    else setMe(id);
  }, [code, router]);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    void getBrowserSupabase()
      ?.auth.getUser()
      .then(({ data }) => setAccountEmail(data.user?.email ?? null));
  }, []);
  const onIdentityChange = useCallback((next: Identity) => {
    saveIdentity(next);
    setMe(next);
  }, []);

  const stopped = gaveUp || lookup === "ended" || lookup === "missing";
  const { room, priv, offset, status, send, leave, self, kicked, mismatch, lastRoomAt } = usePlayerRoom(code, stopped ? null : me);
  useEffect(() => {
    if (room || stopped) return;
    // Ask the server again part-way (the party may have ended meanwhile), then stop.
    const again = setTimeout(recheck, 15_000);
    const t = setTimeout(() => setGaveUp(true), GIVE_UP_MS);
    return () => {
      clearTimeout(again);
      clearTimeout(t);
    };
  }, [room, stopped, recheck]);
  const now = useNow(offset, 250);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Joined while a game was already running: show a short welcome once.
  const [lateJoin, setLateJoin] = useState(false);
  const sawRoom = useRef(false);
  useEffect(() => {
    if (!room || sawRoom.current) return;
    sawRoom.current = true;
    if (room.phase !== "playing" || !me) return;
    // Only someone who wasn't in the game when it started joined late: a seated player who
    // refreshes or reopens the page is on the start roster.
    const roster = room.roster ?? [];
    if (!roster.length || roster.includes(me.id)) return;
    // Show the welcome once per game on this tab.
    const key = `bawaal-late-${code}-${room.gameId ?? ""}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    setLateJoin(true);
  }, [room, code, me]);
  // The welcome hides itself after a few seconds.
  useEffect(() => {
    if (!lateJoin) return;
    const t = setTimeout(() => setLateJoin(false), 7000);
    return () => clearTimeout(t);
  }, [lateJoin]);
  useOnChange(room?.phase, (next) => {
    if (next === "playing") playSfx("whoosh");
    else setLateJoin(false);
  });

  if (!me) return null;
  const info = room?.gameId ? getGameInfo(room.gameId) : null;
  const mod = room?.gameId ? getGameModule(room.gameId) : null;
  const player = self ?? { id: me.id, name: me.name, avatar: me.avatar, connected: true };
  const away = !!room && lastRoomAt > 0 && Date.now() - lastRoomAt > 12000;
  const host = room?.players.find((p) => p.id === room.hostPlayerId);

  if (room?.phase === "closed" || (!room && lookup === "ended")) {
    return <PartyEnded />;
  }
  if (!room && lookup === "missing") {
    return (
      <main className="min-h-dvh px-4 py-8">
        <RoomNotFound code={code} />
      </main>
    );
  }

  if (kicked) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-p-title font-extrabold">The host removed you from this room</h1>
        <p className="text-p-body text-muted">You can’t rejoin this party, but you can join or host another one.</p>
        <Link href="/" className={paperButtonClass("paper", "lg")}>
          Back to home
        </Link>
      </main>
    );
  }

  return (
    <RoomShell
      me={player}
      identity={me}
      onIdentityChange={onIdentityChange}
      accountEmail={accountEmail}
      code={code}
      status={status}
      title={room?.phase === "playing" ? info?.name : undefined}
      away={away}
      width={room?.phase === "playing" ? "cozy" : "wide"}
      fillViewport={room?.phase === "playing" && mod?.id === "puno"}
      right={
        <button
          aria-label="Leave party"
          onClick={() => setConfirmLeave(true)}
          className={iconButtonClass}
        >
          <DoorOpen className="h-5 w-5" />
        </button>
      }
    >
      {mismatch && (
        <div role="alert" className="cut mb-4 rounded-cut bg-card p-3">
          <div className="font-display text-p-body font-extrabold">The app was updated</div>
          <p className="text-p-body text-muted">The host and this phone are on different versions. Ask the host to refresh their page, then refresh yours.</p>
          <PaperButton className="mt-2" onClick={() => window.location.reload()}>
            Refresh
          </PaperButton>
        </div>
      )}
      <EntranceOverlay code={code} players={room?.players} phase={room?.phase} variant="phone" selfId={me.id} audio={{ together: room?.together ?? true, isStage: false, tvOn: !!room?.tvOn }} />
      {!room ? (
        gaveUp ? (
          <RoomNotFound
            code={code}
            title="Can’t find the host"
            action={
              <>
                <PaperButton size="lg" onClick={() => setGaveUp(false)}>
                  Try again
                </PaperButton>
                <Link href="/join" className={paperButtonClass("paper", "lg")}>
                  Enter a code
                </Link>
              </>
            }
          >
            We stopped looking for room <span className="font-bold tracking-[0.2em] text-ink">{code}</span>. The host may have closed their party page, or the code is wrong.
          </RoomNotFound>
        ) : (
          <FindingParty code={code} />
        )
      ) : room.phase === "lobby" || !mod || !room.view ? (
        <>
        <ResultsCard result={room.lastResult} />
        <div className="rise-in flex min-h-[50vh] flex-col items-center justify-center text-center lg:min-h-[60vh]">
          <span className="breathe inline-block">
            <Sticker id={player.avatar} size={96} tilt={-6} />
          </span>
          <h1 className="mt-6 text-p-show font-extrabold wrap-anywhere">You’re in, {player.name}!</h1>
          <p className="mt-2 text-p-lead text-muted">{host ? `${host.name} is picking a game…` : "The host is picking a game…"}</p>
          <h2 className="mb-3 mt-10 text-p-note font-bold uppercase tracking-[0.18em] text-muted">In the room · {room.players.filter((p) => p.connected).length}</h2>
          <ul className="flex flex-wrap justify-center gap-x-2 gap-y-3">
            {room.players.map((p) => (
              <li
                key={p.id}
                className={`land flex items-center gap-2 rounded-full border-[1.5px] bg-card py-1 pl-1 pr-3 text-p-body font-bold ${p.id === me.id ? "border-ink" : "border-line"} ${p.connected ? "" : "opacity-45"}`}
              >
                <Sticker id={p.avatar} size={30} /> {p.name}
                {p.id === me.id && <span className="text-p-note font-bold uppercase tracking-wider text-turmeric-ink">You</span>}
              </li>
            ))}
          </ul>
        </div>
        </>
      ) : (
        <>
          {lateJoin && info && (
            <div className="rise-in cut mb-4 flex items-start gap-3 rounded-cut bg-card p-3">
              <div className="min-w-0 flex-1">
                <div className="font-display text-p-body font-extrabold">You’re in! {info.name} has already started</div>
                <div className="text-p-body text-muted">
                  {FIXED_SEATS.has(info.id)
                    ? "All seats are taken this round. Watch along, and you can play next round."
                    : info.id === "puno"
                      ? "You’ve been dealt 7 cards. Play when it’s your turn."
                      : info.quickTip}
                </div>
              </div>
              <button aria-label="Dismiss" onClick={() => setLateJoin(false)} className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          <div className={mod?.id === "puno" ? "flex min-h-0 flex-1 flex-col" : undefined}>
            <GameStage
              mod={mod}
              view={room.view}
              priv={priv}
              me={player}
              players={room.players}
              send={send}
              now={now}
              isHost={false}
              hostAct={noop}
              together={room.together}
              tvOn={!!room.tvOn}
            />
          </div>
          {isGameOver(room.gameId, room.view) && (
            <GameOverBar players={room.players} meId={me.id} votes={room.rematch ?? []} onRematch={() => send(REMATCH_ACTION)} />
          )}
        </>
      )}

      <PaperSheet open={confirmLeave} onClose={() => setConfirmLeave(false)} title="Leave the party?">
        <p className="text-p-body text-muted">You’ll be taken out of room {code}. You can join again with the same code.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PaperButton tone="paper" size="lg" onClick={() => setConfirmLeave(false)}>
            Stay and play
          </PaperButton>
          <BusyPaperButton
            tone="vermilion"
            size="lg"
            loading={leaving}
            busyLabel="Leaving party…"
            onClick={() => {
              setLeaving(true);
              leave();
              setTimeout(() => router.push("/"), 250);
            }}
          >
            Leave party
          </BusyPaperButton>
        </div>
      </PaperSheet>
    </RoomShell>
  );
}

/** Games with a fixed number of seats: a late joiner watches this round. */
const FIXED_SEATS = new Set(["raja-mantri", "ludo-yatra"]);

/** Waiting for the host. After 15 seconds, says what might be wrong and offers a way back. */
function FindingParty({ code }: { code: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 15_000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center" aria-live="polite">
      <p className={`font-display text-p-title font-extrabold ${slow ? "" : "breathe"}`}>{slow ? "Can’t find the host" : "Looking for the party…"}</p>
      {slow ? (
        <>
          <p className="mt-2 max-w-sm text-p-body text-muted">
            Check the code <span className="font-bold tracking-[0.2em] text-ink">{code}</span> is right, and ask the host to keep their party page open. We&apos;ll keep trying for a minute.
          </p>
          <Link href="/join" className={`${paperButtonClass("turmeric")} mt-4`}>
            Enter the code again
          </Link>
        </>
      ) : (
        <p className="mt-2 text-p-body text-muted">Make sure the host has room {code} open.</p>
      )}
    </div>
  );
}
