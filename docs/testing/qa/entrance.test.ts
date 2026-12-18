// Hero entrances in the lobby: who gets one, the queue, and which style every screen picks.
// Pure rules only (no browser). Run from the repo root:
//   npx -y tsx docs/testing/qa/entrance.test.ts
import assert from "node:assert/strict";
import { clampStyle, detectJoins, drainMs, enqueue, entranceMs, graphemes, holdDeadline, nameUnits, newTracker, paletteFor, pickStyle, placeTvCard, simulateRush, styleIndex, taglineFor, tvCardSize, QUEUE_CAP, type Rect, TAGLINES, type EntranceItem, type Join, type JoinPlayer, type JoinTracker } from "../../../src/components/entrance/logic";
import { AVATAR_MOTIONS, BACKDROPS, ENTRANCE_STYLES, NAME_FX, PALETTES } from "../../../src/components/entrance/styles";
import { BOTS, isBot } from "../../../src/lib/testBots";
import type { Sfx } from "../../../src/lib/sfx";

let passed = 0;
const results: string[] = [];
function check(id: string, name: string, fn: () => void) {
  try {
    fn();
    passed++;
    results.push(`PASS ${id} ${name}`);
  } catch (e) {
    results.push(`FAIL ${id} ${name}\n     ${(e as Error).message.split("\n")[0]}`);
  }
}

const P = (id: string, name = id): JoinPlayer & { connected: boolean } => ({ id, name, avatar: "cat", connected: true });
const ids = (joins: Join[]) => joins.map((j) => j.player.id);
/** Feeds a series of player lists to one screen and returns what played after each. */
function screen(opts: Omit<Parameters<typeof detectJoins>[2], "lobby">) {
  let tracker: JoinTracker = newTracker();
  return (players: JoinPlayer[] | null, lobby = true) => {
    const r = detectJoins(tracker, players, { ...opts, lobby });
    tracker = r.tracker;
    return r.joins;
  };
}
let seed = 12345;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
const randomId = () => Array.from({ length: 12 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rnd() * 36)]).join("");

/* ---------------- Who joined ---------------- */
check("JOIN-1", "players already here when the screen loads get no entrance", () => {
  const tv = screen({});
  assert.deepEqual(tv([P("host"), P("a"), P("b")]), []);
});
check("JOIN-2", "a player who arrives afterwards gets exactly one", () => {
  const tv = screen({});
  tv([P("host")]);
  assert.deepEqual(ids(tv([P("host"), P("a")])), ["a"]);
  assert.deepEqual(tv([P("host"), P("a")]), []);
});
check("JOIN-3", "several arriving in one update all play, in list order", () => {
  const tv = screen({});
  tv([P("host")]);
  assert.deepEqual(ids(tv([P("host"), P("a"), P("b"), P("c")])), ["a", "b", "c"]);
});
check("JOIN-4", "a reconnect (same id seen before) never replays", () => {
  const tv = screen({});
  tv([P("host")]);
  tv([P("host"), P("a")]);
  assert.deepEqual(tv([P("host"), { ...P("a"), connected: false }]), []);
  assert.deepEqual(tv([P("host"), P("a")]), []);
  // Even if they left the list completely and came back.
  tv([P("host")]);
  assert.deepEqual(tv([P("host"), P("a")]), []);
});
check("JOIN-5", "test bots never play, and use the app's own bot ids", () => {
  const host = screen({ selfId: "host", skipSelf: true });
  host([P("host")]);
  assert.deepEqual(host([P("host"), ...BOTS.map((b) => ({ ...b }))]), []);
  assert.ok(BOTS.every((b) => isBot(b.id)));
  assert.deepEqual(ids(host([P("host"), ...BOTS.map((b) => ({ ...b })), P("real")])), ["real"]);
});
check("JOIN-6", "the joining player's own phone shows a 'you're in' entrance on its first list", () => {
  const phone = screen({ selfId: "me" });
  const joins = phone([P("host"), P("a"), P("me")]);
  assert.deepEqual(ids(joins), ["me"]);
  assert.equal(joins[0].self, true);
});
check("JOIN-7", "own entrance also plays if the first list arrives before the phone is in it", () => {
  const phone = screen({ selfId: "me" });
  assert.deepEqual(phone([P("host")]), []);
  const joins = phone([P("host"), P("me")]);
  assert.deepEqual(joins.map((j) => [j.player.id, j.self]), [["me", true]]);
});
check("JOIN-8", "a refreshed phone (already welcomed) replays nothing", () => {
  const phone = screen({ selfId: "me", selfWelcomed: true });
  assert.deepEqual(phone([P("host"), P("a"), P("me")]), []);
  const late = screen({ selfId: "me", selfWelcomed: true });
  late([P("host")]);
  assert.deepEqual(late([P("host"), P("me")]), []);
});
check("JOIN-9", "the host's own phone never plays the host", () => {
  const host = screen({ selfId: "host", skipSelf: true });
  assert.deepEqual(host([]), []);
  assert.deepEqual(host([P("host")]), []);
  assert.deepEqual(ids(host([P("host"), P("a")])), ["a"]);
});
check("JOIN-10", "an empty or missing list does not count as the first look (host restoring a room)", () => {
  const host = screen({ selfId: "host", skipSelf: true });
  host(null);
  host([]);
  assert.deepEqual(host([P("host"), P("a"), P("b")]), []);
});
check("JOIN-11", "nothing plays mid-game, and a mid-game joiner gets no late entrance back in the lobby", () => {
  const tv = screen({});
  tv([P("host"), P("a")]);
  assert.deepEqual(tv([P("host"), P("a"), P("late")], false), []);
  assert.deepEqual(tv([P("host"), P("a"), P("late")], true), []);
  assert.deepEqual(ids(tv([P("host"), P("a"), P("late"), P("new")], true)), ["new"]);
});
check("JOIN-12", "a phone that joins mid-game gets no own entrance, then or later", () => {
  const phone = screen({ selfId: "me" });
  assert.deepEqual(phone([P("host"), P("me")], false), []);
  assert.deepEqual(phone([P("host"), P("me")], true), []);
});
check("JOIN-13", "other players on a phone are marked as not-self", () => {
  const phone = screen({ selfId: "me", selfWelcomed: true });
  phone([P("host"), P("me")]);
  assert.deepEqual(phone([P("host"), P("me"), P("x")]).map((j) => j.self), [false]);
});
check("JOIN-14", "detection does not change the tracker it was given", () => {
  const t0 = newTracker();
  const r = detectJoins(t0, [P("a")], { lobby: true });
  assert.equal(t0.primed, false);
  assert.equal(t0.seen.size, 0);
  assert.equal(r.tracker.seen.has("a"), true);
});

/* ---------------- Queue ---------------- */
const J = (n: number, from = 0): Join[] => Array.from({ length: n }, (_, i) => ({ player: P(`p${from + i}`), self: false }));
check("Q-1", "joins queue in order", () => {
  const q = enqueue([], J(3));
  assert.deepEqual(q.map((i) => i.key), ["p-p0", "p-p1", "p-p2"]);
});
check("Q-2", `at most ${QUEUE_CAP} single entrances wait; the rest collapse into one +N card`, () => {
  const q = enqueue([], J(13));
  assert.equal(q.length, QUEUE_CAP + 1);
  assert.equal(q.filter((i) => i.kind === "player").length, QUEUE_CAP);
  const last = q[q.length - 1] as Extract<EntranceItem, { kind: "crowd" }>;
  assert.equal(last.kind, "crowd");
  assert.equal(last.count, 5);
});
check("Q-3", "later joins keep adding to the +N card instead of growing the queue", () => {
  let q = enqueue([], J(9));
  q = enqueue(q, J(4, 20));
  assert.equal(q.length, QUEUE_CAP + 1);
  assert.equal((q[q.length - 1] as { count: number }).count, 5);
});
check("Q-4", "once the line has drained below the cap, new joins get their own entrance again", () => {
  let q = enqueue([], J(8));
  q = q.slice(5);
  q = enqueue(q, J(2, 30));
  assert.equal(q.length, 5);
  assert.ok(q.every((i) => i.kind === "player"));
});
check("Q-5", "keys are unique so each entrance mounts once", () => {
  const q = enqueue(enqueue([], J(9)), J(3, 50));
  assert.equal(new Set(q.map((i) => i.key)).size, q.length);
});
check("Q-6", "enqueue does not change the queue it was given", () => {
  const q0 = enqueue([], J(2));
  enqueue(q0, J(20, 5));
  assert.equal(q0.length, 2);
});
check("Q-7", "each entrance lasts 1.6–2.2 s normally and shortens when more than 3 wait", () => {
  for (const n of [1, 2, 3]) assert.ok(entranceMs(n) >= 1600 && entranceMs(n) <= 2200);
  assert.ok(entranceMs(4) < entranceMs(3));
  assert.ok(entranceMs(7) <= entranceMs(4));
  assert.ok(entranceMs(9) >= 800, "still long enough to read a name");
});
check("Q-8", "a full queue (8 + the crowd card) drains in under 12 seconds", () => {
  assert.ok(drainMs(QUEUE_CAP + 1) < 12_000, String(drainMs(QUEUE_CAP + 1)));
  assert.ok(drainMs(5) < 5 * 1900);
});
check("Q-9", "a 15-player rush takes about 11 s at once, and stays close when they trickle in", () => {
  const atOnce = simulateRush(Array(15).fill(0));
  const spread3 = simulateRush(Array.from({ length: 15 }, (_, i) => i * 200));
  const spread5 = simulateRush(Array.from({ length: 15 }, (_, i) => i * 350));
  assert.ok(atOnce.totalMs >= 10_500 && atOnce.totalMs <= 11_800, String(atOnce.totalMs));
  assert.ok(spread3.totalMs <= 12_800, String(spread3.totalMs));
  // The last of these joins 4.9 s in, so the line can only drain after that.
  assert.ok(spread5.totalMs <= 15_000, String(spread5.totalMs));
  for (const r of [atOnce, spread3, spread5]) {
    assert.ok(Math.min(...r.holds) >= 800, "every card stays up long enough to read: " + r.holds.join(","));
  }
  console.log(`     rush: at once ${atOnce.totalMs} ms, over 3 s ${spread3.totalMs} ms, over 5 s ${spread5.totalMs} ms`);
});
check("Q-10", "the hold only ever shortens when more people join", () => {
  const d1 = holdDeadline(0, null, 1);
  assert.equal(d1, entranceMs(1));
  assert.equal(holdDeadline(0, d1, 9), entranceMs(9));
  assert.equal(holdDeadline(0, entranceMs(9), 1), entranceMs(9));
});

/* ---------------- TV placement ---------------- */
const inter = (a: Rect, b: Rect) => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
const box = (p: { left: number; top: number; width: number; height: number }): Rect => ({ left: p.left, top: p.top, right: p.left + p.width, bottom: p.top + p.height });
check("TV-1", "the TV card never covers the room code or QR (measured lobby boxes at 720p and 1080p)", () => {
  const cases: [{ width: number; height: number }, Rect[]][] = [
    [{ width: 1280, height: 720 }, [{ left: 40, top: 149, right: 620, bottom: 293 }, { left: 806, top: 140, right: 1094, bottom: 428 }]],
    [{ width: 1280, height: 720 }, [{ left: 40, top: 149, right: 620, bottom: 293 }, { left: 806, top: 420, right: 1094, bottom: 708 }]],
    [{ width: 1920, height: 1080 }, [{ left: 40, top: 167, right: 940, bottom: 311 }, { left: 1286, top: 124, right: 1574, bottom: 412 }]],
  ];
  for (const [view, avoid] of cases) {
    const p = placeTvCard(view, avoid);
    for (const r of avoid) assert.ok(!inter(box(p), r), JSON.stringify({ view, p, r }));
    assert.ok(p.left >= 0 && p.top >= 0 && p.left + p.width <= view.width && p.top + p.height <= view.height);
    assert.ok(p.k >= 1.2, "still big: k=" + p.k);
  }
});
check("TV-2", "with room to spare the card is full size and in the lower half", () => {
  const p = placeTvCard({ width: 1920, height: 1080 }, [{ left: 40, top: 167, right: 940, bottom: 311 }, { left: 1286, top: 124, right: 1574, bottom: 412 }]);
  assert.equal(p.k, 1.8);
  assert.deepEqual([p.width, p.height], [tvCardSize(1.8).width, tvCardSize(1.8).height]);
  assert.ok(p.top + p.height / 2 > 540);
});
check("TV-3", "nothing to avoid still gives a card on screen", () => {
  const p = placeTvCard({ width: 1280, height: 720 }, []);
  assert.ok(p.top + p.height <= 720 && p.left + p.width <= 1280);
});

/* ---------------- Styles ---------------- */
const SFX: Sfx[] = ["tick", "ding", "buzz", "fanfare", "whoosh", "pop", "reveal", "turn", "rustle", "thud", "shuffle", "deal"];
check("STY-1", "there are 24–30 styles", () => {
  assert.ok(ENTRANCE_STYLES.length >= 24 && ENTRANCE_STYLES.length <= 30, String(ENTRANCE_STYLES.length));
});
check("STY-2", "every style is complete and uses known parts and an existing sound", () => {
  for (const s of ENTRANCE_STYLES) {
    assert.match(s.id, /^[a-z0-9-]+$/);
    assert.ok(s.name.length > 2, s.id);
    assert.ok((AVATAR_MOTIONS as readonly string[]).includes(s.avatar), `${s.id} avatar`);
    assert.ok((NAME_FX as readonly string[]).includes(s.nameFx), `${s.id} name`);
    assert.ok((BACKDROPS as readonly string[]).includes(s.backdrop), `${s.id} backdrop`);
    assert.ok((PALETTES as readonly string[]).includes(s.palette), `${s.id} palette`);
    assert.ok(SFX.includes(s.sfx), `${s.id} sound`);
  }
});
check("STY-3", "ids and names are unique, and no two styles share the same avatar + name + backdrop", () => {
  assert.equal(new Set(ENTRANCE_STYLES.map((s) => s.id)).size, ENTRANCE_STYLES.length);
  assert.equal(new Set(ENTRANCE_STYLES.map((s) => s.name)).size, ENTRANCE_STYLES.length);
  assert.equal(new Set(ENTRANCE_STYLES.map((s) => `${s.avatar}/${s.nameFx}/${s.backdrop}`)).size, ENTRANCE_STYLES.length);
});
check("STY-4", "any two styles differ in at least two of avatar / name / backdrop", () => {
  for (const a of ENTRANCE_STYLES)
    for (const b of ENTRANCE_STYLES) {
      if (a === b) continue;
      const same = Number(a.avatar === b.avatar) + Number(a.nameFx === b.nameFx) + Number(a.backdrop === b.backdrop);
      assert.ok(same <= 1, `${a.id} vs ${b.id}`);
    }
});
check("STY-5", "every part is used by at least two styles", () => {
  for (const m of AVATAR_MOTIONS) assert.ok(ENTRANCE_STYLES.filter((s) => s.avatar === m).length >= 2, m);
  for (const m of NAME_FX) assert.ok(ENTRANCE_STYLES.filter((s) => s.nameFx === m).length >= 2, m);
  for (const m of BACKDROPS) assert.ok(ENTRANCE_STYLES.filter((s) => s.backdrop === m).length >= 2, m);
  for (const m of PALETTES) assert.ok(ENTRANCE_STYLES.filter((s) => s.palette === m).length >= 2, m);
});
check("STY-6", "the pick is the same on every screen (same inputs, any letter case of the code)", () => {
  for (let i = 0; i < 200; i++) {
    const id = randomId();
    assert.equal(styleIndex("ABCD", id), styleIndex("ABCD", id));
    assert.equal(styleIndex("abcd", id), styleIndex("ABCD", id));
    assert.equal(pickStyle("ABCD", id).id, ENTRANCE_STYLES[styleIndex("ABCD", id)].id);
    assert.equal(taglineFor("ABCD", id), taglineFor("abcd", id));
  }
});
check("STY-7", "over 1,000 random ids every style is reached and the spread is reasonably even", () => {
  const counts = new Array(ENTRANCE_STYLES.length).fill(0);
  for (let i = 0; i < 1000; i++) counts[styleIndex("QWER", randomId())]++;
  const expected = 1000 / ENTRANCE_STYLES.length;
  assert.ok(counts.filter((c) => c > 0).length >= 24);
  assert.ok(Math.min(...counts) >= expected * 0.5, `min ${Math.min(...counts)}`);
  assert.ok(Math.max(...counts) <= expected * 1.6, `max ${Math.max(...counts)}`);
});
check("STY-8", "the same player gets a different style in most other rooms, and neighbours differ", () => {
  let differ = 0;
  for (let i = 0; i < 300; i++) if (styleIndex("AAAA", `player${i}`) !== styleIndex("AAAB", `player${i}`)) differ++;
  assert.ok(differ > 250, String(differ));
  const eight = new Set(Array.from({ length: 8 }, (_, i) => styleIndex("PRTY", `guest-${i}`)));
  assert.ok(eight.size >= 5, `only ${eight.size} styles among 8 sequential ids`);
});
check("STY-9", "a forced style wins, and bad values are ignored", () => {
  assert.equal(pickStyle("ABCD", "x", 7).id, ENTRANCE_STYLES[7].id);
  assert.equal(clampStyle("12"), 12);
  for (const bad of [-1, 999, 1.5, "abc", "", null, undefined, NaN]) assert.equal(clampStyle(bad), null, String(bad));
  assert.equal(pickStyle("ABCD", "x", 999).id, pickStyle("ABCD", "x").id);
});
check("STY-10", "12+ taglines, all short and all reachable", () => {
  assert.ok(TAGLINES.length >= 12);
  assert.equal(new Set(TAGLINES).size, TAGLINES.length);
  for (const t of TAGLINES) assert.ok(t.length <= 24, t);
  const hit = new Set<string>();
  for (let i = 0; i < 1000; i++) hit.add(taglineFor("QWER", randomId()));
  assert.equal(hit.size, TAGLINES.length);
});
check("STY-11", "palettes: the partner colour is never the player's own, and is the same on every screen", () => {
  for (const kind of PALETTES)
    for (const c of ["#ffc93c", "#ff3d8b", "#2EE6C5", "#4da3ff", "#ff9a3c"]) {
      const p = paletteFor(kind, c, "ABCD:p1");
      assert.deepEqual(p, paletteFor(kind, c, "ABCD:p1"));
      const all = [p.bg, p.accent, p.accent2];
      assert.equal(all.filter((x) => x === c.toLowerCase()).length, 1, `${kind} ${c}`);
      assert.notEqual(p.bg, p.fg);
    }
});

/* ---------------- Names ---------------- */
check("NAME-1", "emoji and Hindi letters stay whole", () => {
  assert.deepEqual(graphemes("A👨‍👩‍👧B"), ["A", "👨‍👩‍👧", "B"]);
  assert.equal(graphemes("चिंटू").join(""), "चिंटू");
  assert.ok(graphemes("चिंटू").length <= 3);
});
check("NAME-2", "wide names count for more, short names have a floor", () => {
  assert.ok(nameUnits("WWWWWWWWWWWWWWWW") > nameUnits("iiiiiiiiiiiiiiii") - 0.001);
  assert.ok(nameUnits("😎😎😎😎") > nameUnits("abcd"));
  assert.equal(nameUnits("Al"), 4);
});

console.log(results.join("\n"));
console.log(`\n${passed}/${results.length} passed`);
if (passed !== results.length) process.exit(1);
