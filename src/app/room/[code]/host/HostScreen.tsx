"use client";
import { setRoomPlayers } from "@/lib/suggest/roomPlayers";
import { Check, ChevronDown, CircleStop, Home, Info, MonitorSmartphone, Play, QrCode, Share2, Tv, X } from "lucide-react";
import QRCode from "qrcode";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { PartyEnded } from "@/components/PartyEnded";
import { GameArt } from "@/components/illustrations/GameArt";
import { GameStage } from "@/components/GameStage";
import { GameTable, GameTile, TILE_LIGHT } from "@/components/paper/GameTile";
import { gameLook } from "@/components/paper/gameLook";
import { BusyPaperButton, CassetteCue, GamesSkeleton, isMusicGameLoader, ShuffleDeal } from "@/components/loaders";
import { PaperButton, PaperSheet, Sticker } from "@/components/paper/Paper";
import { ProfileFields } from "@/components/ProfileForm";
import { TestBanner } from "@/components/ProfileMenu";
import { GameOverBar } from "@/components/GameOverBar";
import { isGameOver } from "@/lib/gameOver";
import { ResultsCard } from "@/components/ResultsCard";
import { RoomShell, iconButtonClass } from "@/components/RoomShell";
import { GAMES, getGameInfo } from "@/games/catalog";
import { getGameModule } from "@/games/modules";
import { playSfx } from "@/lib/sfx";
import { hostedRoomEnded, loadHostIdentity, useHostRoom } from "@/lib/useHostRoom";
import { useNow } from "@/lib/useNow";
import { loadIdentity, saveIdentity, type Identity } from "@/lib/usePlayerRoom";
import { useWakeLock } from "@/lib/wakeLock";
import { isBot } from "@/lib/testBots";
import { useOnChange } from "@/lib/roomAudio";
import { EntranceOverlay } from "@/components/entrance";

/** Games that need people to see/hear each other — remote players need a video call. */
const NEEDS_CALL = new Set(["charades", "antakshari", "sound-guru", "raja-mantri", "chor-kaun", "odd-word-out", "spin-bottle"]);
/** Redesigned games first, then the rest. */
const ORDER = ["chor-kaun", "housie", "emoji-picture", "charades", "antakshari", "draw-guess", "kaun-banega-champion", "raja-mantri", "odd-word-out", "ludo-yatra", "sound-guru", "jaldi-bolo", "puno", "spin-bottle"];

function useInvite(code: string) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  useEffect(() => {
    const u = `${window.location.origin}/join?code=${code}`;
    setUrl(u);
    QRCode.toDataURL(u, { margin: 1, width: 360, color: { dark: "#1e1a17", light: "#fffdf8" } }).then(setQr).catch(() => {});
  }, [code]);
  return { url, qr };
}

/** A short message that slides in at the bottom and leaves by itself. */
function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="rise-in pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4" role="status">
      <div className="cut rounded-cut bg-ink px-4 py-2.5 text-p-body font-semibold text-bg">{text}</div>
    </div>
  );
}

export function HostScreen({
  code,
  defaultName,
  ownerAuthId,
  accountEmail,
}: {
  code: string;
  defaultName: string;
  ownerAuthId: string | null;
  accountEmail: string | null;
}) {
  const [me, setMe] = useState<Identity | null>(null);
  const [draft, setDraft] = useState<Identity | null>(null);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (hostedRoomEnded(code)) {
      setEnded(true);
      return;
    }
    // This device already hosts this room (a closed tab, or a second tab): take the same seat back
    // instead of joining as a new player.
    const seat = loadHostIdentity(code);
    if (seat) {
      setMe(seat);
      return;
    }
    const id = loadIdentity();
    if (id.name) setMe(id);
    else setDraft({ ...id, name: defaultName });
  }, [code, defaultName]);

  if (ended) return <PartyEnded asHost />;
  if (!me) {
    return (
      <main className="min-h-dvh">
        <form
          className="mx-auto max-w-md space-y-7 px-4 py-8 sm:max-w-lg md:max-w-2xl md:px-8"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft?.name.trim()) return;
            const id = { ...draft, name: draft.name.trim() };
            saveIdentity(id);
            setMe(id);
          }}
        >
          <div>
            <p className="text-p-note font-bold uppercase tracking-[0.2em] text-turmeric-ink">Room {code}</p>
            <h1 className="mt-1 text-p-show font-extrabold">You’re the host!</h1>
            <p className="mt-2 text-p-body text-muted">You play too. Pick a name and a sticker.</p>
          </div>
          <ProfileFields me={draft} onChange={setDraft} />
          <PaperButton type="submit" size="lg" className="w-full" disabled={!draft?.name.trim()}>
            Open the lobby
          </PaperButton>
        </form>
      </main>
    );
  }
  return <HostRoom code={code} me={me} ownerAuthId={ownerAuthId} accountEmail={accountEmail} />;
}

const TEST_KEY = "bacchaparty-testmode";

/** Test mode, saved on this device. `loaded` is false until the saved value has been read. */
function useTestMode(): [boolean, (on: boolean) => void, boolean] {
  const [on, setOn] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      setOn(localStorage.getItem(TEST_KEY) === "1");
    } catch {}
    setLoaded(true);
  }, []);
  const set = useCallback((next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(TEST_KEY, next ? "1" : "0");
    } catch {}
  }, []);
  return [on, set, loaded];
}

function HostRoom({
  code,
  me: initialMe,
  ownerAuthId,
  accountEmail,
}: {
  code: string;
  me: Identity;
  ownerAuthId: string | null;
  accountEmail: string | null;
}) {
  const [me, setMe] = useState(initialMe);
  const [testMode, setTestMode, testModeLoaded] = useTestMode();
  const { state, status, role, view, myPriv, clockOffset, startGame, endGame, endParty, removePlayer, takeOver, act, sendAsMe, voteRematch, finishGame } = useHostRoom(
    code,
    me,
    ownerAuthId,
    // Until the saved setting is read, don't tell the room test mode is off: that would remove the bots and end a running game.
    testModeLoaded ? testMode : null,
  );
  const onIdentityChange = useCallback((next: Identity) => {
    saveIdentity(next);
    setMe(next);
  }, []);
  const now = useNow(clockOffset, 250);
  useWakeLock(true);
  const { url, qr } = useInvite(code);
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"qr" | "end" | "endParty" | null>(null);
  const [partyEnded, setPartyEnded] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [optionsByGame, setOptionsByGame] = useState<Record<string, unknown>>({});
  const [startingGameId, setStartingGameId] = useState<string | null>(null);
  // Games the owner has switched off (kill switches). Missing or failed = everything on.
  const [gamesOff, setGamesOff] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    fetch("/api/flags")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { games?: Record<string, boolean> } | null) => {
        if (!j?.games) return;
        setGamesOff(new Set(Object.entries(j.games).filter(([, on]) => on === false).map(([id]) => id)));
      })
      .catch(() => {});
  }, []);
  const [endingParty, setEndingParty] = useState(false);
  // Turning test mode off mid-game removes the bots and ends the game, so it asks first.
  const [confirmTestOff, setConfirmTestOff] = useState(false);
  const onTestMode = useCallback(
    (on: boolean) => {
      if (!on && state.phase === "playing" && state.players.some((p) => isBot(p.id))) setConfirmTestOff(true);
      else setTestMode(on);
    },
    [state.phase, state.players, setTestMode],
  );
  const [takeoverBusy, setTakeoverBusy] = useState(false);
  const online = state.players.filter((p) => p.connected);
  // Fresh content skips what anyone in the room has seen with this host (their device ids, no names).
  const onlineIds = online.map((p) => p.id).join(",");
  useEffect(() => setRoomPlayers(onlineIds ? onlineIds.split(",") : []), [onlineIds]);
  const mePlayer = state.players.find((p) => p.id === me.id) ?? { ...me, connected: true };

  useOnChange(online.length, (n, p) => {
    // The lobby entrance animation plays its own sound; this pop is only for joins mid-game.
    if (n > p && state.phase !== "lobby") playSfx("pop");
  });
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (state.phase === "closed") setPartyEnded(true);
  }, [state.phase]);
  useEffect(() => {
    if (role === "active") setTakeoverBusy(false);
  }, [role]);

  const hostEndParty = () => {
    setEndingParty(true);
    endParty();
    setSheet(null);
    setPartyEnded(true);
    setEndingParty(false);
  };

  useEffect(() => {
    if (!startingGameId) return;
    if (state.phase === "playing" && state.gameId === startingGameId) setStartingGameId(null);
  }, [state.phase, state.gameId, startingGameId]);

  const endPartyControls = (
    <button type="button" aria-label="End party for everyone" onClick={() => setSheet("endParty")} className="cut press flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-card px-0 text-p-note font-bold text-ink min-[440px]:px-3" title="End party">
      <CircleStop className="h-5 w-5 text-vermilion" strokeWidth={2.4} /> <span className="hidden min-[440px]:inline">End party</span>
    </button>
  );

  const playingMod = state.gameId ? getGameModule(state.gameId) : null;
  const playingInfo = state.gameId ? getGameInfo(state.gameId) : null;
  const tvHref = useMemo(() => `/room/${code}/tv`, [code]);
  const games = useMemo(() => ORDER.map((id) => GAMES.find((g) => g.id === id)!).filter(Boolean), []);

  if (partyEnded) {
    return <PartyEnded asHost />;
  }

  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      setToast(done);
    } catch {
      setToast(text);
    }
  }
  async function share() {
    const text = `Come play BAWAAL! Room code ${code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "BAWAAL", text, url });
        return;
      }
    } catch {
      return;
    }
    await copy(`${text}: ${url}`, "Invite copied — paste it in WhatsApp");
  }

  if (role !== "active") {
    return (
      <main className="flex min-h-dvh items-center justify-center px-6 text-center">
        {role === "checking" ? (
          <p className="breathe font-display text-p-title font-extrabold">Opening the room…</p>
        ) : (
          <div className="rise-in max-w-sm">
            <MonitorSmartphone className="mx-auto h-12 w-12" />
            <h1 className="mt-4 text-p-title font-extrabold">{role === "blocked" ? "This room is open on another device" : "Hosting moved to another device"}</h1>
            <p className="mt-2 text-p-body text-muted">
              Only one device can run the room at a time. If you take over here, the game restarts from the lobby unless this device was hosting it before.
            </p>
            <BusyPaperButton
              size="lg"
              className="mt-6 w-full"
              loading={takeoverBusy}
              busyLabel="Taking over…"
              onClick={() => {
                setTakeoverBusy(true);
                takeOver();
              }}
            >
              Host from this device
            </BusyPaperButton>
          </div>
        )}
      </main>
    );
  }

  const endGameSheet = (
    <PaperSheet open={sheet === "end"} onClose={() => setSheet(null)} title="End this game?">
      <p className="text-p-body text-muted">Everyone goes back to the lobby. A game stopped before its end doesn’t count; the last finished scorecard stays.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <PaperButton tone="paper" size="lg" onClick={() => setSheet(null)}>
          Keep playing
        </PaperButton>
        <PaperButton
          tone="vermilion"
          size="lg"
          onClick={() => {
            endGame();
            setSheet(null);
          }}
        >
          End game
        </PaperButton>
      </div>
    </PaperSheet>
  );

  const endPartySheet = (
    <PaperSheet open={sheet === "endParty"} onClose={() => setSheet(null)} title="End the party for everyone?">
      <p className="text-p-body text-muted">All players will leave this room. They cannot join with this code again.</p>
      {/* Two equal buttons side by side when both labels fit on one line; otherwise they stack full width
          (never wrapped text). 10rem is "Keep party going" plus its padding: side by side from ~375px, stacked on narrower phones. */}
      <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3">
        <PaperButton tone="paper" size="md" className="w-full whitespace-nowrap px-5 py-3" onClick={() => setSheet(null)}>
          Keep party going
        </PaperButton>
        <BusyPaperButton tone="vermilion" size="md" className="w-full whitespace-nowrap px-5 py-3" loading={endingParty} busyLabel="Ending party…" onClick={hostEndParty}>
          End party
        </BusyPaperButton>
      </div>
    </PaperSheet>
  );

  if (state.phase === "playing" && playingMod && view) {
    return (
      <RoomShell
        me={mePlayer}
        identity={me}
        onIdentityChange={onIdentityChange}
        accountEmail={accountEmail}
        code={code}
        status={status}
        title={playingInfo?.name}
        tvHref={tvHref}
        width="cozy"
        fillViewport={playingMod?.id === "puno"}
        testMode={testMode}
        onTestMode={onTestMode}
        right={
          <>
            <button onClick={() => setSheet("end")} aria-label="End this game, back to lobby" className="cut press flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-card px-0 text-p-note font-bold text-ink min-[440px]:px-3">
              <Home className="h-5 w-5" /> <span className="hidden min-[440px]:inline">Lobby</span>
            </button>
            {endPartyControls}
          </>
        }
      >
        <div className={playingMod?.id === "puno" ? "flex min-h-0 flex-1 flex-col" : undefined}>
          <TestBanner on={testMode} compact={playingMod?.id === "puno"} />
          <GameStage mod={playingMod} view={view} priv={myPriv} me={mePlayer} players={state.players} send={sendAsMe} now={now} isHost={true} hostAct={act} together={state.together} tvOn={!!state.tvOn} />
        </div>
        {isGameOver(state.gameId, view) && <GameOverBar players={state.players} meId={me.id} votes={state.rematch ?? []} onRematch={voteRematch} onLobby={finishGame} />}
        {endGameSheet}
        {endPartySheet}
        <PaperSheet open={confirmTestOff} onClose={() => setConfirmTestOff(false)} title="Turn off test mode?">
          <p className="text-p-body text-muted">The simulated players leave, so this game ends and everyone goes back to the lobby.</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <PaperButton tone="paper" size="lg" onClick={() => setConfirmTestOff(false)}>
              Keep playing
            </PaperButton>
            <PaperButton
              tone="vermilion"
              size="lg"
              onClick={() => {
                setConfirmTestOff(false);
                setTestMode(false);
              }}
            >
              Turn off
            </PaperButton>
          </div>
        </PaperSheet>
      </RoomShell>
    );
  }

  const info = selected ? getGameInfo(selected) : null;
  const mod = selected ? getGameModule(selected) : null;
  const look = selected ? gameLook(selected) : null;
  const options = selected ? (optionsByGame[selected] ?? mod?.defaultOptions) : undefined;
  // Players in the room whose phone has dropped off (locked, backgrounded, or a weak connection).
  const away = state.players.filter((p) => !p.connected && p.id !== me.id);
  const tooFew = info ? online.length < info.minPlayers : false;
  const tooMany = info ? online.length > info.maxPlayers : false;
  const ready = online.length >= 2;
  const removingPlayer = state.players.find((p) => p.id === removing);

  const invite = (
    <section aria-label="Invite" className={`cut relative rounded-soft bg-card ${ready ? "p-3" : "rotate-[-0.6deg] p-5 text-center"}`}>
      {ready ? (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-p-note font-bold uppercase tracking-[0.18em] text-muted">Room code</div>
            <div className="selectable font-display text-p-title font-extrabold tracking-[0.2em]">{code}</div>
          </div>
          <PaperButton onClick={share}>
            <Share2 className="h-4 w-4" /> Invite
          </PaperButton>
          <button aria-label="Show QR code" onClick={() => setSheet("qr")} className={iconButtonClass}>
            <QrCode className="h-5 w-5" />
          </button>
        </div>
      ) : (
        <>
          <div className="text-p-note font-bold uppercase tracking-[0.2em] text-turmeric-ink">You’re all invited</div>
          <div className="selectable mt-3 flex justify-center gap-2" aria-label={`Room code ${code.split("").join(" ")}`}>
            {code.split("").map((ch, i) => (
              <span key={i} className="cut font-display flex h-16 w-14 items-center justify-center rounded-cut bg-turmeric text-[2.5rem] font-extrabold" style={{ transform: `rotate(${[-3, 2, -1.5, 2.5][i]}deg)` }}>
                {ch}
              </span>
            ))}
          </div>
          <p className="mt-4 text-p-body text-muted">Share the invite, or tell everyone to open playbawaal.vercel.app and type this code.</p>
          {/* Same rule as the End-party sheet: two equal one-line buttons side by side when they fit,
              otherwise stacked full width. Never wrapped text. 9.5rem fits "Send invite" + icon + padding. */}
          <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-3">
            <PaperButton size="md" className="w-full whitespace-nowrap px-4 py-3" onClick={share}>
              <Share2 className="h-5 w-5 shrink-0" /> Send invite
            </PaperButton>
            <PaperButton size="md" tone="paper" className="w-full whitespace-nowrap px-4 py-3" onClick={() => setSheet("qr")}>
              <QrCode className="h-5 w-5 shrink-0" /> QR code
            </PaperButton>
          </div>
        </>
      )}
    </section>
  );

  return (
    <>
      <ShuffleDeal open={!!startingGameId && !isMusicGameLoader(startingGameId)} />
      <CassetteCue open={!!startingGameId && isMusicGameLoader(startingGameId)} gameId={startingGameId} />
    <RoomShell
      me={mePlayer}
      identity={me}
      onIdentityChange={onIdentityChange}
      accountEmail={accountEmail}
      code={code}
      status={status}
      title="Host"
      tvHref={tvHref}
      width="wide"
      testMode={testMode}
      onTestMode={setTestMode}
      right={endPartyControls}
    >
      <TestBanner on={testMode} />
      <EntranceOverlay code={code} players={state.players} phase={state.phase} variant="phone" selfId={me.id} skipSelf audio={{ together: state.together, isStage: true, tvOn: !!state.tvOn }} />
      <ResultsCard result={state.lastResult} />
      <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_1fr] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,24rem)_1fr] xl:gap-10 min-[1440px]:grid-cols-[minmax(0,26rem)_1fr]">
        <aside className="space-y-6 lg:sticky lg:top-28">
          {invite}
          <TvCard code={code} onCopy={(link) => void copy(link, "TV link copied — open it on the TV or laptop")} />

          <section>
            <h2 className="text-p-lead font-extrabold">
              {ready ? "Who’s here" : "Waiting for friends…"} <span className="text-muted">· {online.length}</span>
            </h2>
            <ul className="mt-3 flex flex-wrap gap-x-2 gap-y-3">
              {state.players.map((p) => (
                <li key={p.id} className={`land flex items-center gap-2 rounded-full border-[1.5px] border-line bg-card py-1 pl-1 ${p.id === me.id ? "pr-3" : "pr-0"} ${p.connected ? "" : "opacity-45"}`}>
                  <Sticker id={p.avatar} size={34} />
                  <span className="max-w-[8rem] truncate text-p-body font-bold sm:max-w-[10rem]">{p.name}</span>
                  {p.id === me.id ? (
                    <span className="text-p-note font-bold uppercase tracking-wider text-turmeric-ink">Host</span>
                  ) : (
                    <button aria-label={`Remove ${p.name}`} className="-my-1 flex h-11 w-10 items-center justify-center rounded-full text-muted hover:text-vermilion" onClick={() => setRemoving(p.id)}>
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>

        </aside>

        <section className="mt-8 lg:mt-0">
          <h2 className="text-p-title font-extrabold">What are we playing?</h2>
          <p className="mb-4 mt-1 text-p-body text-muted">Tap a game to see the rules and start.</p>
          {status === "connecting" ? (
            <GamesSkeleton count={12} />
          ) : (
            <GameTable>
              {games.map((g, i) => (
                <GameTile key={g.id} game={g} index={i} onSelect={() => setSelected(g.id)} disabled={!getGameModule(g.id) || gamesOff.has(g.id)} />
              ))}
            </GameTable>
          )}
        </section>
      </div>

      <PaperSheet
        open={!!info}
        onClose={() => setSelected(null)}
        title={info?.name ?? ""}
        footer={
          info && (
            <>
              <BusyPaperButton
                size="lg"
                className="w-full"
                disabled={!mod || tooFew || tooMany}
                loading={!!startingGameId}
                busyLabel="Starting game…"
                onClick={() => {
                  setStartingGameId(info.id);
                  startGame(info.id, options);
                  setSelected(null);
                  // Counts the start for the admin panel. Best effort: never blocks the game.
                  void fetch("/api/track", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ roomCode: code, game: info.id }),
                  }).catch(() => {});
                }}
              >
                <Play className="h-5 w-5" fill="currentColor" /> Start · {online.length} {online.length === 1 ? "player" : "players"}
              </BusyPaperButton>
              {(tooFew || tooMany || !mod) && (
                <p className="mt-2 text-center text-p-note font-semibold text-vermilion">
                  {!mod
                    ? "Coming soon"
                    : tooFew
                      ? away.length
                        ? `${online.length} online, ${away.map((p) => p.name).join(", ")} away — ask them to reopen the app (a locked phone drops off)`
                        : `Needs at least ${info.minPlayers} players`
                      : `Max ${info.maxPlayers} players`}
                </p>
              )}
            </>
          )
        }
      >
        {info && look && (
          <div>
            <div className="flex items-center gap-3">
              <div className="cut flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-cut" style={{ backgroundColor: look.color, backgroundImage: TILE_LIGHT, color: look.on }}>
                <GameArt id={info.id} className="h-full w-full p-0.5" />
              </div>
              <div className="text-p-body text-muted">
                Ages {info.ages} · {info.players} · {info.duration}
              </div>
            </div>
            <p className="mt-4 text-p-body">{info.description}</p>
            {!state.together && NEEDS_CALL.has(info.id) && (
              <p className="mt-3 flex gap-2 border-l-4 border-blue pl-3 text-p-body">
                <Info className="mt-1 h-4 w-4 shrink-0" /> Players in different places need a video call (WhatsApp, Meet) to see or hear each other for this game.
              </p>
            )}
            {mod && !mod.paper && (
              <p className="mt-3 flex gap-2 border-l-4 border-line pl-3 text-p-body text-muted">
                <Tv className="mt-1 h-4 w-4 shrink-0" /> This game still has its old look{mod.Phone ? "" : " and is easier with a big screen"}. A new version is on the way.
              </p>
            )}
            <details className="group mt-4 border-y-[1.5px] border-line py-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 font-display text-p-lead font-extrabold [&::-webkit-details-marker]:hidden">
                <span>
                  How to play <span className="font-sans text-p-note font-bold text-muted group-open:hidden">· {info.howToPlay.length} steps</span>
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint">
                  <ChevronDown className="h-5 w-5 transition-transform duration-200 group-open:rotate-180" />
                </span>
              </summary>
              <ol className="list-decimal space-y-1.5 pb-2 pl-5 text-p-body">
                {info.howToPlay.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
              <p className="pb-3 text-p-body text-muted">
                <b className="text-ink">Points:</b> {info.scoring}
              </p>
            </details>
            {mod?.OptionsForm && (
              <div className="mt-4">
                <div className="mb-2 font-display text-p-lead font-extrabold">Settings</div>
                <mod.OptionsForm value={options} onChange={(v) => setOptionsByGame((o) => ({ ...o, [info.id]: v }))} />
              </div>
            )}
          </div>
        )}
      </PaperSheet>

      <PaperSheet open={sheet === "qr"} onClose={() => setSheet(null)} title="Scan to join">
        {/* eslint-disable-next-line @next/next/no-img-element -- QR is a generated data URL */}
        {qr && <img src={qr} alt="QR code to join" className="cut mx-auto w-64 rounded-cut" />}
        <PaperButton tone="paper" className="mt-4 w-full" onClick={() => copy(url, "Link copied")}>
          {toast === "Link copied" ? <Check className="h-4 w-4" /> : null} Copy the link
        </PaperButton>
      </PaperSheet>

      <PaperSheet open={!!removingPlayer} onClose={() => setRemoving(null)} title={`Remove ${removingPlayer?.name ?? ""}?`}>
        <p className="text-p-body text-muted">They won’t be able to rejoin this room.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <PaperButton tone="paper" size="lg" onClick={() => setRemoving(null)}>
            Keep them
          </PaperButton>
          <PaperButton
            tone="vermilion"
            size="lg"
            onClick={() => {
              if (removing) removePlayer(removing);
              setRemoving(null);
            }}
          >
            Remove
          </PaperButton>
        </div>
      </PaperSheet>
      {endPartySheet}
      <Toast text={toast} />
    </RoomShell>
    </>
  );
}

/**
 * How to get the game on the big screen, said plainly: open this link on the TV or laptop (not on
 * this phone). The header's TV button is hidden on narrow phones, so this card is the main way.
 */
function TvCard({ code, onCopy }: { code: string; onCopy: (link: string) => void }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const link = `${origin}/room/${code}/tv`;
  const shown = link.replace(/^https?:\/\//, "");
  return (
    <section aria-label="Put it on the TV" className="cut mt-4 flex flex-wrap items-center gap-3 rounded-soft bg-card p-3">
      <Tv className="h-6 w-6 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="font-display text-p-body font-extrabold">Put it on the TV</div>
        <p className="text-p-note text-muted">
          On the TV or laptop, open{" "}
          {/* Line breaks only after a dot or slash, never inside a word. */}
          <span className="selectable font-bold text-ink">
            {(shown.match(/[^./]+[./]?|[./]/g) ?? []).map((part, i) => (
              <Fragment key={i}>
                {i > 0 && <wbr />}
                {part}
              </Fragment>
            ))}
          </span>
        </p>
      </div>
      <PaperButton tone="paper" className="whitespace-nowrap" onClick={() => onCopy(link)}>
        Copy link
      </PaperButton>
    </section>
  );
}
