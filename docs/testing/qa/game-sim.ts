// Shared scripted harness for the game reducers (no browser). Used by game-logic.test.ts.
import { getGameModule } from "../../../src/games/modules";
import { botActions } from "../../../src/lib/testBots";
import { HOST_ID, type GameModule, type Player } from "../../../src/lib/types";

export const mkPlayers = (n: number, bots = 0): Player[] => {
  const out: Player[] = [];
  for (let i = 0; i < n - bots; i++) out.push({ id: i === 0 ? "me" : `p${i + 1}`, name: i === 0 ? "Host" : `P${i + 1}`, avatar: "cat", connected: true });
  for (let i = 1; i <= bots; i++) out.push({ id: `bot-${i}`, name: `Bot${i}`, avatar: "dog", connected: true });
  return out;
};

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o as object)) deepFreeze(v);
  }
  return o;
}

export class Sim {
  mod: GameModule;
  players: Player[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  s: any;
  now = 1_000_000;
  freeze = true;
  constructor(public gameId: string, players: Player[], options?: unknown) {
    this.mod = getGameModule(gameId)!;
    this.players = players;
    this.s = this.mod.init({ players: players.filter((p) => p.connected), options: options ?? this.mod.defaultOptions, now: this.now });
    if (this.freeze) deepFreeze(this.s);
  }
  get ctx() {
    return { players: this.players, now: this.now };
  }
  act(playerId: string, type: string, payload?: unknown) {
    const next = this.mod.reduce(this.s, { playerId, type, payload }, this.ctx);
    const changed = next !== this.s;
    this.s = next;
    if (this.freeze) deepFreeze(this.s);
    return changed;
  }
  host(type: string, payload?: unknown) {
    return this.act(HOST_ID, type, payload);
  }
  tick(ms = 500) {
    this.now += ms;
    if (this.mod.tick) this.s = this.mod.tick(this.s, this.ctx);
    if (this.freeze) deepFreeze(this.s);
  }
  /** Advance in half-second ticks. */
  run(ms: number) {
    for (let t = 0; t < ms; t += 500) this.tick(500);
  }
  get pub() {
    return this.mod.publicView(this.s);
  }
  priv(id: string) {
    return this.mod.privateView?.(this.s, id);
  }
  setConnected(id: string, connected: boolean) {
    if (!this.players.some((p) => p.id === id)) return;
    this.players = this.players.map((p) => (p.id === id ? { ...p, connected } : p));
    if (connected && this.mod.onPlayerJoin) this.s = this.mod.onPlayerJoin(this.s, this.players.find((p) => p.id === id)!);
  }
  remove(id: string) {
    this.players = this.players.filter((p) => p.id !== id);
  }
  join(id: string) {
    const p: Player = { id, name: id.toUpperCase(), avatar: "bird", connected: true };
    this.players = [...this.players, p];
    if (this.mod.onPlayerJoin) this.s = this.mod.onPlayerJoin(this.s, p);
    if (this.freeze) deepFreeze(this.s);
  }
  bots() {
    const bots = this.players.filter((p) => p.id.startsWith("bot-") && p.connected).map((p) => p.id);
    const realNow = Date.now;
    Date.now = () => this.now;
    try {
      for (const a of botActions(this.gameId, this.s, this.pub, bots)) this.act(a.playerId, a.type, a.payload);
    } finally {
      Date.now = realNow;
    }
  }
}

const online = (sim: Sim, id: string | null | undefined) => !!sim.players.find((p) => p.id === id)?.connected;

/**
 * What the person holding the host phone would press, plus the host's own moves as a player ("me").
 * Keeps every game moving the way a real host would; never does anything a phone can't do.
 */
export function hostDrive(sim: Sim) {
  const s = sim.s;
  const v = sim.pub;
  const me = "me";
  switch (sim.gameId) {
    case "charades":
      if (s.actorId === me) sim.act(me, s.phase === "ready" ? "start" : "got");
      else if (!s.actorId) sim.host("nextTurn");
      break;
    case "antakshari": {
      const myTeam = s.teams[0].includes(me) ? 0 : 1;
      if (s.phase === "singing" && s.turn === myTeam) sim.act(me, "sang");
      else if (s.phase === "judging" && s.turn !== myTeam) sim.act(me, "vote", "valid");
      else if (s.phase === "challenged") sim.host("accept");
      else if (s.phase === "next-letter" && s.turn === myTeam) sim.act(me, "letter", "K");
      break;
    }
    case "sound-guru":
      if (v.makerId === me && v.phase === "ready") sim.act(me, "start");
      break;
    case "chor-kaun":
      if (v.phase === "reveal") sim.host("next");
      break;
    case "raja-mantri":
      if (v.phase === "pick" && !(me in s.taken)) {
        const free = [0, 1, 2, 3].filter((i) => !Object.values(s.taken).includes(i));
        sim.act(me, "pick", free[0]);
      } else if (v.phase === "raja" && s.roles[me] === "raja") sim.act(me, "raja");
      else if (v.phase === "mantri" && s.roles[me] === "mantri") sim.act(me, "guess", v.suspects[0]);
      else if (v.phase === "result") sim.host("next");
      else if (v.phase === "raja" && !online(sim, v.seats.find((id: string) => s.roles[id] === "raja"))) sim.host("announce");
      else if (v.phase === "mantri" && !online(sim, v.mantriId)) {
        if (!sim.host("reseat")) sim.host("redeal");
      }
      break;
    case "ludo-yatra":
      if (s.phase !== "over" && s.seats[s.turn]?.playerId === me) sim.act(me, s.phase === "roll" ? "roll" : "move", s.movable[0]);
      break;
    case "odd-word-out":
      if (v.phase === "clues") {
        if (v.speaker < v.order.length - 1) sim.host("nextSpeaker");
        else sim.host("startVote");
      } else if (v.phase === "vote" && !v.voted.includes(me) && v.participants.includes(me)) sim.act(me, "vote", v.participants.find((p: string) => p !== me));
      else if (v.phase === "imposter-guess" && s.imposterId === me) sim.act(me, "guess", "pata nahi");
      else if (v.phase === "reveal") sim.host("next");
      break;
    case "kaun-banega-champion":
      if (v.phase === "pick") {
        const next = sim.players.find((p) => p.connected && !v.played.includes(p.id));
        if (next) sim.host("hotseat", next.id);
        else sim.host("final");
      } else if (v.phase === "level" && v.hotSeat === me) sim.act(me, "level", "family");
      else if (v.phase === "question" && v.hotSeat === me) sim.act(me, "answer", s.rung < 3 ? s.question.answer : (s.question.answer + 1) % 4);
      else if (v.phase === "locked") sim.host("reveal");
      else if (v.phase === "reveal") {
        if (!sim.host("next")) sim.host("finish");
      } else if (v.phase === "over") sim.host("nextSeat");
      break;
    case "jaldi-bolo":
      if (v.phase === "answering" && !s.done[me]) sim.act(me, "done");
      else if (v.phase === "review") sim.host("next");
      break;
    case "spin-bottle":
      if (v.phase === "ready" && (!v.holder || v.holder === me || !online(sim, v.holder))) sim.act(v.holder === me ? me : HOST_ID, "spin");
      else if (v.phase === "choose" && (v.target === me || !online(sim, v.target))) sim.act(v.target === me ? me : HOST_ID, "pick", "truth");
      else if (v.phase === "card" && (v.target === me || !online(sim, v.target))) sim.act(v.target === me ? me : HOST_ID, "done");
      break;
  }
}

/** Runs host + bots for up to `steps` bot ticks (0.9 s each). Stops when `until` says so. Returns steps used. */
export function play(sim: Sim, steps: number, until: (sim: Sim) => boolean, each?: (sim: Sim) => void): number {
  for (let i = 0; i < steps; i++) {
    if (until(sim)) return i;
    sim.bots();
    hostDrive(sim);
    sim.tick(450);
    sim.tick(450);
    each?.(sim);
  }
  return until(sim) ? steps : -1;
}
