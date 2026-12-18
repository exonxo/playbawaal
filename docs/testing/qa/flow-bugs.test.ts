// Flow bugs from the screen sweep: the pure parts, checked without a browser (the screen flows are in
// screen-sweep.mjs). Run from the repo root:
//   npx -y tsx docs/testing/qa/flow-bugs.test.ts
import assert from "node:assert/strict";
import { ordinal, placeOf, sharedPlaces, sortByScore, summarizeGame } from "../../../src/lib/results";
import { hostedRoomEnded, loadHostIdentity } from "../../../src/lib/useHostRoom";
import { isRoomCode } from "../../../src/lib/useRoomLookup";
import { mkPlayers } from "./game-sim";
import { callLine } from "../../../src/games/housie/helpers";
import { canVibrate } from "../../../src/lib/roomAudio";
import { endSentence, sameLabel } from "../../../src/lib/util";
import { SOUNDS } from "../../../src/content/sound-guru";

// A tiny localStorage for the host-seat helpers (they only run in a browser and read it when called).
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  get length() {
    return mem.size;
  },
  key: (i: number) => [...mem.keys()][i] ?? null,
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
} as Storage;


let passed = 0;
let failed = 0;
function check(id: string, name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`PASS ${id} ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${id} ${name}\n     ${(e as Error).message.split("\n")[0]}`);
  }
}

const DAY = 24 * 60 * 60 * 1000;
const saveRoom = (code: string, data: Record<string, unknown>) => localStorage.setItem("bacchaparty-host-" + code, JSON.stringify(data));

check("FB-1", "host seat: the device hosting a room gets its own seat back; nothing else does", () => {
  mem.clear();
  assert.equal(loadHostIdentity("ABCD"), null, "no saved room: no seat");
  const me = { id: "host123", name: "Chintu", avatar: "tiger" };
  saveRoom("ABCD", { phase: "lobby", players: [{ ...me, connected: true }], hostMe: me, savedAt: Date.now() });
  assert.deepEqual(loadHostIdentity("ABCD"), me, "same room on this device: same seat");
  assert.equal(loadHostIdentity("WXYZ"), null, "another room: no seat");
  saveRoom("OLDD", { phase: "lobby", hostMe: me, savedAt: Date.now() - DAY - 1000 });
  assert.equal(loadHostIdentity("OLDD"), null, "expires with the room (a day)");
  saveRoom("ENDD", { phase: "closed", hostMe: null, savedAt: Date.now() });
  assert.equal(loadHostIdentity("ENDD"), null, "ended party: the seat is gone");
  assert.equal(hostedRoomEnded("ENDD"), true, "and the host page can say it ended");
  assert.equal(hostedRoomEnded("ABCD"), false);
  saveRoom("JUNK", { phase: "lobby", hostMe: { id: 5, name: "", avatar: null }, savedAt: Date.now() });
  assert.equal(loadHostIdentity("JUNK"), null, "a damaged record is ignored");
  localStorage.setItem("bacchaparty-host-BADJ", "{not json");
  assert.equal(loadHostIdentity("BADJ"), null);
  // No signing keys are part of the seat: holding the room's keys (never sent anywhere) is still what makes a host.
  assert.deepEqual(Object.keys(loadHostIdentity("ABCD")!).sort(), ["avatar", "id", "name"]);
});

check("FB-5", "Puno results: the number shown is cards left, labelled, on the lobby card and phones", () => {
  const players = mkPlayers(3);
  const r = summarizeGame("puno", { phase: "over", ranking: ["p2", "me", "p3"], counts: { p2: 0, me: 2, p3: 4 } }, players, 1)!;
  assert.equal(r.unit, "cards left");
  assert.deepEqual(r.rows.map((x) => [x.name, x.place, x.score]), [["P2", 1, 0], ["Host", 2, 2], ["P3", 3, 4]]);
  // Points games have no unit.
  assert.equal(summarizeGame("emoji-picture", { scores: { me: 3 } }, players, 1)!.unit, undefined);
});

check("FB-9", "ties: shared places everywhere, and one tie order (score, then name) on every screen", () => {
  assert.deepEqual(sharedPlaces([9, 5, 5, 2]), [1, 2, 2, 4]);
  assert.deepEqual(sharedPlaces([7, 7, 7]), [1, 1, 1]);
  const rows = [
    { name: "Zoya", score: 5 },
    { name: "Amit", score: 5 },
    { name: "Bunty", score: 9 },
    { name: "Chintu", score: 2 },
  ];
  // Whatever order the scores arrive in, the result is the same.
  for (const start of [rows, [...rows].reverse(), [rows[2], rows[0], rows[3], rows[1]]]) {
    assert.deepEqual(sortByScore(start, (r) => r.score, (r) => r.name).map((r) => r.name), ["Bunty", "Amit", "Zoya", "Chintu"]);
  }
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st"]);
  const ranked = [
    { p: { id: "a" }, s: 9 },
    { p: { id: "b" }, s: 5 },
    { p: { id: "c" }, s: 5 },
    { p: { id: "d" }, s: 2 },
  ];
  assert.deepEqual(["a", "b", "c", "d", "x"].map((id) => placeOf(ranked, id)), [1, 2, 2, 4, 0]);
  // The lobby card: tied for first share 1st and stand in name order, the next is 3rd.
  const players = [
    { id: "z", name: "Zoya", avatar: "cat", connected: true },
    { id: "a", name: "Amit", avatar: "dog", connected: true },
    { id: "c", name: "Chintu", avatar: "owl", connected: true },
  ];
  const card = summarizeGame("emoji-picture", { scores: { z: 4, c: 1, a: 4 } }, players, 1)!;
  assert.deepEqual(card.rows.map((r) => [r.name, r.place]), [["Amit", 1], ["Zoya", 1], ["Chintu", 3]]);
});

check("FB-13", "room codes: only four letters count; anything else is rejected at once", () => {
  for (const ok of ["ABCD", "ZZZZ"]) assert.equal(isRoomCode(ok), true, ok);
  for (const bad of ["ZZ", "ABCDE", "ABC1", "abcd", "", "AB CD", "ÄBCD"]) assert.equal(isRoomCode(bad), false, JSON.stringify(bad));
});

check("FB-16", "cosmetics: no doubled call, song slip, punctuation; no buzz before the first tap", () => {
  assert.equal(callLine(47, "Number 47"), "Number 47", "a number with no rhyme is said once");
  assert.equal(callLine(47, null), "Number 47");
  assert.equal(callLine(11, "Legs eleven"), "Number 11. Legs eleven");
  assert.equal(sameLabel("Dil To Pagal Hai", " dil to pagal hai "), true, "a title song shows its name once");
  assert.equal(sameLabel("Tujhe Dekha To", "Dilwale Dulhania Le Jayenge"), false);
  assert.equal(endSentence("The sound was Cricket commentary — SIX!"), "The sound was Cricket commentary — SIX!");
  assert.equal(endSentence("The sound was a pressure cooker"), "The sound was a pressure cooker.");
  for (const s of SOUNDS) assert.doesNotMatch(endSentence(`The sound was ${s.sound}`), /[.!?…]\.$/, s.sound);
  const nav = globalThis.navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
  Object.defineProperty(nav, "userActivation", { value: { hasBeenActive: false }, configurable: true });
  assert.equal(canVibrate(), false, "before the first tap: no vibrate call (the browser would log a warning)");
  Object.defineProperty(nav, "userActivation", { value: { hasBeenActive: true }, configurable: true });
  assert.equal(canVibrate(), true);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
