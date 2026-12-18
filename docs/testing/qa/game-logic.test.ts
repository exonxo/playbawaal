// Game logic and room engine: one named check per bug found in the logic sweep, plus the
// sweeps that came back clean (bots finish every game, nothing secret in the public view,
// junk actions are ignored, long games don't run dry). No browser, no network, no database.
// Run from the repo root:
//   npx -y tsx docs/testing/qa/game-logic.test.ts
import assert from "node:assert/strict";
import { CHARADES } from "../../../src/content/charades";
import { DRAW_WORDS } from "../../../src/content/draw-guess";
import { callFor } from "../../../src/content/housieCalls";
import { KBC_QUESTIONS } from "../../../src/content/kbc";
import { SOUNDS } from "../../../src/content/sound-guru";
import { GAMES } from "../../../src/games/catalog";
import { makeTicket } from "../../../src/games/housie";
import { startsWithLetter } from "../../../src/games/jaldi-bolo/shared";
import { pickQuestion } from "../../../src/games/kaun-banega-champion/questions";
import { kbcStandings } from "../../../src/games/kaun-banega-champion/standings";
import { PLAYABLE_IDS } from "../../../src/games/playable";
import { ENDS_ON_ITS_OWN, isGameOver } from "../../../src/lib/gameOver";
import { sharedPlaces, summarizeGame } from "../../../src/lib/results";
import { HOST_ID } from "../../../src/lib/types";
import { answerMatches, normalize } from "../../../src/lib/util";
import { Sim, deepFreeze, mkPlayers, play } from "./game-sim";

let passed = 0;
let failed = 0;
const results: string[] = [];
function check(id: string, name: string, fn: () => void) {
  try {
    fn();
    passed++;
    results.push(`PASS ${id} ${name}`);
  } catch (e) {
    failed++;
    results.push(`FAIL ${id} ${name}\n     ${(e as Error).message.split("\n")[0]}`);
  }
}

/** Runs `fn` until it returns true (random set-ups), at most `tries` times. */
function until<T>(tries: number, fn: () => T | null | undefined | false): T {
  for (let i = 0; i < tries; i++) {
    const r = fn();
    if (r) return r;
  }
  throw new Error("could not set up the scenario");
}

/* ============================== bugs found and fixed ============================== */

check("CK-1", "Chor Kaun: when most non-Chor players agree on the Chor, the Chor is caught even if the overall vote is tied", () => {
  const sim = new Sim("chor-kaun", mkPlayers(5));
  const chor = sim.s.chorId as string;
  const others = (sim.s.participants as string[]).filter((id) => id !== chor);
  // The Chor and one player vote for an innocent player, then three players vote for the Chor.
  sim.act(chor, "vote", others[0]);
  sim.act(others[1], "vote", others[0]);
  sim.act(others[0], "vote", chor);
  sim.act(others[2], "vote", chor);
  assert.equal(sim.s.phase, "playing", "2 of 4 is not yet a majority");
  // Make it a tie overall (2 v 2 counting the Chor's own vote) while 3 of 4 non-Chor agree: use a 4-player room instead.
  const four = new Sim("chor-kaun", mkPlayers(4));
  const c = four.s.chorId as string;
  const o = (four.s.participants as string[]).filter((id) => id !== c);
  four.act(c, "vote", o[0]);
  four.act(o[2], "vote", o[0]);
  four.act(o[0], "vote", c);
  four.act(o[1], "vote", c);
  assert.equal(four.s.phase, "reveal", "2 of 3 non-Chor players agree: voting closes");
  assert.equal(four.s.result.accused, c);
  assert.equal(four.s.result.caught, true, "the Chor must not escape on the tie made by their own vote");
  for (const id of o) assert.equal(four.s.scores[id], 1);
  assert.equal(four.s.scores[c], 0);
});

check("CK-2", "Chor Kaun: the word grid keeps its order between updates (it used to reshuffle on every broadcast)", () => {
  const sim = new Sim("chor-kaun", mkPlayers(4));
  const first = sim.pub.wordChoices as string[];
  assert.ok(first.length >= 20);
  for (let i = 0; i < 5; i++) assert.deepEqual(sim.pub.wordChoices, first);
  sim.act("me", "vote", "p2");
  assert.deepEqual(sim.pub.wordChoices, first, "a vote must not move the words");
  assert.deepEqual([...first].sort(), [...new Set(first)].sort(), "every word once");
});

check("HS-1", "Housie: a number that hasn't been called can't be marked (the reducer enforces it, not just the phone)", () => {
  const sim = new Sim("housie", mkPlayers(3), { autoCall: 0, autoMark: false });
  const ticket = sim.priv("p2").ticket as number[][];
  const nums = ticket.flat().filter(Boolean);
  assert.equal(sim.act("p2", "mark", nums[0]), false, "nothing called yet");
  assert.equal(sim.act("p2", "mark", 0), false, "a blank square is not a number");
  for (const junk of [null, "", [], true, -1, 1.5, NaN, 91, "__proto__", {}]) assert.equal(sim.act("p2", "mark", junk), false, `junk ${String(junk)}`);
  while (!(sim.s.called as number[]).some((n) => nums.includes(n))) sim.host("next");
  const called = (sim.s.called as number[]).find((n) => nums.includes(n))!;
  assert.equal(sim.act("p2", "mark", called), true);
  assert.deepEqual(sim.priv("p2").marks, [called]);
  assert.equal(sim.act("p2", "mark", called), true, "tapping again un-marks");
  assert.deepEqual(sim.priv("p2").marks, []);
});

check("JB-1", "Jaldi Bolo: an answer that starts with A / An / The still counts for that letter", () => {
  assert.ok(startsWithLetter("A Wednesday", "A"));
  assert.ok(startsWithLetter("A. R. Rahman", "A"));
  assert.ok(startsWithLetter("The Kashmir Files", "T"));
  assert.ok(startsWithLetter("An Evening in Paris", "A"));
  assert.ok(startsWithLetter("The Lion King", "L"), "the title without its article still counts too");
  assert.ok(!startsWithLetter("The Lion King", "K"));
  assert.ok(!startsWithLetter("  ", "A") && !startsWithLetter("…", "A"));
  // In the game: 10 points for it.
  const sim = new Sim("jaldi-bolo", mkPlayers(2), { seconds: 60, rounds: 1 });
  const letter = sim.pub.letter as string;
  sim.act("me", "answers", ["", "", "", "", letter === "T" ? "The Train" : `A ${letter}ardi`.replace(/^A (?=A)/, "A ")]);
  sim.act("p2", "answers", ["", "", "", "", `The ${letter}aaz`]);
  sim.host("stop");
  assert.equal(sim.pub.points.p2[4], 10, "“The …” counts under the next word's letter");
});

check("UT-1", "Draw & Guess / Sound Guru: a different real word from the deck is not accepted as a typo (Rain ≠ Train, Monkey ≠ Donkey)", () => {
  const draw = (word: string, guess: string) => {
    const sim = until(200, () => {
      const x = new Sim("draw-guess", mkPlayers(3));
      return x.pub.drawerId !== "p2" ? x : null;
    });
    sim.s = deepFreeze({ ...sim.s, phase: "drawing", word, deadline: sim.now + 60_000 });
    sim.act("p2", "guess", guess);
    return (sim.s.correct as string[]).includes("p2");
  };
  assert.equal(draw("Train", "Rain"), false);
  assert.equal(draw("Chair|Kursi", "Chai"), false);
  assert.equal(draw("Sitar", "Star"), false);
  assert.equal(draw("Carrot|Gajar", "Parrot"), false);
  assert.equal(draw("Train", "Trian"), false, "two letters off a 5-letter word was never accepted");
  assert.equal(draw("Train", "Traain"), true, "a real typo still counts");
  assert.equal(draw("Elephant|Haathi", "elephnt"), true);
  assert.equal(draw("Chair|Kursi", "kursi"), true);
  const sound = (name: string, guess: string) => {
    const sim = until(200, () => {
      const x = new Sim("sound-guru", mkPlayers(3));
      return x.pub.makerId !== "p2" ? x : null;
    });
    sim.s = deepFreeze({ ...sim.s, phase: "making", prompt: SOUNDS.find((p) => p.sound === name)!, deadline: sim.now + 60_000 });
    sim.act("p2", "guess", guess);
    return (sim.s.correct as string[]).includes("p2");
  };
  assert.equal(sound("Donkey", "Monkey"), false);
  assert.equal(sound("Clock", "cock"), false);
  assert.equal(sound("Cricket stadium crowd", "crow"), false);
  assert.equal(sound("Donkey", "donky"), true);
  assert.equal(sound("Donkey", "gadha"), true);
  // No word in either deck is accepted for another word any more.
  const flat = [...DRAW_WORDS.kids, ...DRAW_WORDS.family, ...DRAW_WORDS.adults];
  const forms = new Set(flat.flatMap((w) => w.split("|")).map(normalize));
  for (const a of flat) for (const b of flat) if (a !== b) assert.ok(!answerMatches(b.split("|")[0], a.split("|"), forms) || a.split("|").map(normalize).includes(normalize(b.split("|")[0])), `${b} for ${a}`);
});

check("PU-1", "Puno: someone who joins mid-game is dealt 7 cards (they used to sit down with an empty hand)", () => {
  const sim = new Sim("puno", mkPlayers(3));
  const before = sim.s.deck.length as number;
  sim.join("late");
  assert.equal(sim.priv("late").hand.length, 7);
  assert.equal(sim.pub.counts.late, 7);
  assert.equal(sim.s.deck.length, before - 7);
  const ids = [...Object.values(sim.s.hands as Record<string, { id: string }[]>).flat(), ...sim.s.deck, ...sim.s.discard].map((c: { id: string }) => c.id);
  assert.equal(new Set(ids).size, ids.length, "no card exists twice");
  assert.equal(ids.length, 110);
  sim.join("late");
  assert.equal(sim.priv("late").hand.length, 7, "joining again (a reconnect) deals nothing more");
});

check("PU-2", "Puno: a player whose phone is offline on their turn is played for after the turn timer (the game used to wait forever)", () => {
  const sim = new Sim("puno", mkPlayers(3));
  sim.run(4000);
  const turn = sim.pub.turnPlayerId as string;
  sim.setConnected(turn, false);
  sim.run(25_000);
  assert.notEqual(sim.pub.turnPlayerId, turn, "the turn moved on");
  // Everyone offline: the game still reaches its end on timers alone.
  const all = new Sim("puno", mkPlayers(3));
  all.setConnected("p2", false);
  all.setConnected("p3", false);
  let n = 0;
  while (all.pub.phase !== "over" && n++ < 4000) all.run(21_000);
  assert.equal(all.pub.phase, "over");
});

check("PU-3", "Puno: Ek Bacha can't be called early with a full hand, wears off when you draw, and does nothing after the game", () => {
  const sim = new Sim("puno", mkPlayers(3));
  sim.run(4000);
  // p3 holds 7 cards while another player's "catch me" window is open.
  sim.s = deepFreeze({ ...sim.s, ekBacha: { playerId: "p2", since: sim.now } });
  assert.equal(sim.act("p3", "ek-bacha"), false, "7 cards in hand: not allowed");
  assert.deepEqual(sim.s.ekBachaSaid, []);
  // Someone who said it and then draws must say it again next time.
  const turn = sim.pub.turnPlayerId as string;
  sim.s = deepFreeze({ ...sim.s, ekBacha: null, hands: { ...sim.s.hands, [turn]: sim.s.hands[turn].slice(0, 2) } });
  assert.equal(sim.act(turn, "ek-bacha"), true);
  assert.deepEqual(sim.s.ekBachaSaid, [turn]);
  sim.s = deepFreeze({ ...sim.s, stackTotal: 4 });
  sim.act(turn, "draw");
  assert.equal(sim.s.hands[turn].length, 6);
  assert.deepEqual(sim.s.ekBachaSaid, [], "drawing cards cancels the earlier call");
  // After the game, and from someone without cards, it does nothing.
  sim.s = deepFreeze({ ...sim.s, phase: "over", winner: "me", note: { kind: "win", text: "x", at: 1, playerId: "me" } });
  assert.equal(sim.act("p2", "ek-bacha"), false);
  const live = new Sim("puno", [...mkPlayers(3), { id: "watcher", name: "W", avatar: "cat", connected: true }].slice(0, 4));
  live.run(4000);
  live.s = deepFreeze({ ...live.s, hands: { ...live.s.hands, watcher: [] } });
  assert.equal(live.act("watcher", "ek-bacha"), false, "no cards: nothing to call");
});

check("PU-4", "Puno: a wild card needs one of the four real colours", () => {
  const sim = new Sim("puno", mkPlayers(2));
  sim.run(4000);
  const turn = sim.pub.turnPlayerId as string;
  const wild = { id: "wild-wild-rang-badal-x", color: "wild", kind: "wild", value: "rang-badal" };
  sim.s = deepFreeze({ ...sim.s, hands: { ...sim.s.hands, [turn]: [wild, ...sim.s.hands[turn]] } });
  for (const bad of ["pink", {}, 3, true, ["haldi"], "wild", "__proto__"]) assert.equal(sim.act(turn, "play", { cardId: wild.id, wildColor: bad }), false, `colour ${JSON.stringify(bad)}`);
  for (const bad of [{}, 3, null, ["x"]]) assert.equal(sim.act(turn, "play", { cardId: bad, wildColor: "haldi" }), false);
  assert.equal(sim.act(turn, "play", { cardId: wild.id, wildColor: "neel" }), true);
  assert.equal(sim.pub.wildColor, "neel");
});

check("PU-5", "Puno: when the timer plays someone's last card the table says they won, and a wild card can't jump in", () => {
  const sim = new Sim("puno", mkPlayers(2));
  sim.run(4000);
  const turn = sim.pub.turnPlayerId as string;
  const other = turn === "me" ? "p2" : "me";
  const top = sim.s.top as { color: string; kind: string; value: unknown };
  const last = { ...top, id: "last-card" };
  sim.s = deepFreeze({ ...sim.s, hands: { ...sim.s.hands, [turn]: [last] } });
  sim.run(21_000);
  assert.equal(sim.pub.phase, "over");
  assert.equal(sim.pub.winner, turn);
  assert.equal(sim.pub.note.kind, "win");
  const before = sim.s;
  sim.run(60_000);
  assert.equal(sim.s, before, "a finished game doesn't keep changing");
  // A wild on top, the same wild in the other player's hand: no jump-in.
  const j = new Sim("puno", mkPlayers(2));
  j.run(4000);
  const t = j.pub.turnPlayerId as string;
  const o = t === "me" ? "p2" : "me";
  const wildTop = { id: "w-top", color: "wild", kind: "wild", value: "rang-badal" };
  const wildMine = { id: "w-mine", color: "wild", kind: "wild", value: "rang-badal" };
  j.s = deepFreeze({ ...j.s, top: wildTop, discard: [...j.s.discard, wildTop], wildColor: "neel", hands: { ...j.s.hands, [o]: [wildMine, ...j.s.hands[o]] } });
  assert.deepEqual(j.priv(o).jumpable, []);
  assert.equal(j.act(o, "jump", { cardId: "w-mine", wildColor: "haldi" }), false);
  void other;
});

check("WR-1", "Chor Kaun / Odd Word Out: when the words run out and start over, the last round's word doesn't come straight back", () => {
  const chor = new Sim("chor-kaun", mkPlayers(3), { topic: "places", minutes: 1 });
  let last = "";
  for (let r = 0; r < 28 * 120; r++) {
    assert.notEqual(chor.s.majorityWord, last, `round ${r + 1}`);
    last = chor.s.majorityWord;
    chor.host("end");
    chor.host("next");
  }
  const odd = new Sim("odd-word-out", mkPlayers(4), { level: "kids", voteSeconds: 60 });
  last = "";
  for (let r = 0; r < 28 * 120; r++) {
    const key = [odd.s.majorityWord, odd.s.imposterWord].sort().join("/");
    assert.notEqual(key, last, `round ${r + 1}`);
    last = key;
    odd.host("startVote");
    odd.host("closeVote");
    odd.host("skipGuess");
    odd.host("next");
  }
});

check("WR-2", "Charades / Sound Guru: when the bowl is refilled, the film or sound that was just played isn't the first one out", () => {
  const ch = new Sim("charades", mkPlayers(4), { level: "kids" });
  let last = "";
  for (let i = 0; i < 45 * 150; i++) {
    const actor = ch.s.actorId as string;
    ch.act(actor, "start");
    assert.notEqual(ch.s.movie, last, `chit ${i + 1}`);
    last = ch.s.movie;
    // Every fourth chit is passed first: the passed film must not be handed straight back either.
    if (i % 4 === 0) {
      ch.act(actor, "pass");
      assert.notEqual(ch.s.movie, last, `pass on chit ${i + 1}`);
      assert.equal(new Set(ch.s.deck).size, ch.s.deck.length, `a film is in the bowl twice after the pass on chit ${i + 1}`);
      last = ch.s.movie;
    }
    ch.act(actor, "got");
  }
  const kidsSounds = SOUNDS.filter((p) => p.level === "kids").length;
  const sg = new Sim("sound-guru", mkPlayers(3), { level: "kids", roundsPerPlayer: kidsSounds * 50, seconds: 30 });
  last = "";
  for (let i = 0; i < kidsSounds * 140; i++) {
    assert.notEqual(sg.s.prompt.sound, last, `turn ${i + 1}`);
    last = sg.s.prompt.sound;
    sg.host(i % 2 ? "skipMaker" : "skip");
    if (i % 2 === 0) {
      assert.notEqual(sg.s.prompt.sound, last, `skipped sound ${i + 1}`);
      last = sg.s.prompt.sound;
      sg.host("skipMaker");
    }
  }
});

check("KB-1", "KBC: a made-up level name is ignored instead of crashing the reducer", () => {
  const sim = new Sim("kaun-banega-champion", mkPlayers(3));
  sim.host("hotseat", "p2");
  for (const bad of ["__proto__", "constructor", "toString", "hasOwnProperty", "", null, 3, {}, ["kids"]]) {
    assert.doesNotThrow(() => sim.act("p2", "level", bad), `level ${String(bad)}`);
    assert.equal(sim.s.phase, "level");
  }
  assert.equal(sim.act("p2", "level", "kids"), true);
  assert.equal(sim.s.phase, "question");
});

check("KB-2", "KBC / Raja Mantri / Ludo: an empty or fractional answer is not read as option A", () => {
  const sim = new Sim("kaun-banega-champion", mkPlayers(3));
  sim.host("hotseat", "p2");
  sim.act("p2", "level", "kids");
  for (const bad of [null, "", [], false, 1.5, "1", -0.5, 4, NaN, {}]) {
    assert.equal(sim.act("p2", "answer", bad), false, `hot seat ${JSON.stringify(bad)}`);
    assert.equal(sim.act("p3", "audience", bad), false, `audience ${JSON.stringify(bad)}`);
  }
  assert.equal(sim.act("p3", "audience", 2), true);
  assert.equal(sim.act("p2", "answer", 0), true);
  const raja = new Sim("raja-mantri", mkPlayers(4));
  for (const bad of [null, "", [], false, "0", 1.5]) assert.equal(raja.act("p2", "pick", bad), false, `chit ${JSON.stringify(bad)}`);
  assert.equal(raja.act("p2", "pick", 0), true);
  const ludo = new Sim("ludo-yatra", mkPlayers(2));
  ludo.s = deepFreeze({ ...ludo.s, phase: "move", dice: 6, movable: [0, 1], tokens: { ...ludo.s.tokens, red: [3, 9, -1, -1] } });
  for (const bad of [null, "", [], false, "0"]) assert.equal(ludo.act("me", "move", bad), false, `piece ${JSON.stringify(bad)}`);
  assert.equal(ludo.act("me", "move", 1), true);
});

check("KB-3", "KBC: once every question has been seen, questions rotate instead of repeating straight away", () => {
  for (const level of ["kids", "family", "adults"] as const) {
    const bank = KBC_QUESTIONS[level];
    const perStep = (step: number) => bank.filter((q) => q.step === step).length;
    for (const step of [1, 5, 10]) {
      // Everything already seen (a host who has played a lot, or a long game with many hot seats).
      const used = bank.map((q) => q.q);
      const n = perStep(step);
      for (let round = 0; round < 6; round++) {
        const seen = new Set<string>();
        for (let i = 0; i < n; i++) {
          const q = pickQuestion(level, step, used);
          assert.equal(bank.find((b) => b.q === q.q)!.step, step);
          assert.ok(!seen.has(q.q), `${level} step ${step}: “${q.q}” came twice within ${n} questions`);
          seen.add(q.q);
          used.push(q.q);
        }
      }
    }
  }
  // In a game: 3 hot seats in a row, all on the first question, with a full "seen" list.
  const seenAll = KBC_QUESTIONS.family.map((q) => q.q);
  for (let rep = 0; rep < 30; rep++) {
    const sim = new Sim("kaun-banega-champion", mkPlayers(3), { seen: seenAll });
    const asked: string[] = [];
    for (const p of ["me", "p2", "p3"]) {
      sim.host("hotseat", p);
      sim.act(p, "level", "family");
      asked.push(sim.pub.question.q);
      sim.host("skip");
    }
    assert.equal(new Set(asked).size, 3, `first questions repeated: ${asked.join(" | ")}`);
  }
});

check("KB-4", "KBC content: no question has a second arguably-correct option, no duplicates, four distinct options", () => {
  const all = [...KBC_QUESTIONS.kids, ...KBC_QUESTIONS.family, ...KBC_QUESTIONS.adults];
  assert.equal(new Set(all.map((q) => normalize(q.q))).size, all.length);
  for (const q of all) {
    assert.equal(new Set([q.a, ...q.w].map(normalize)).size, 4, q.q);
    assert.ok(q.step >= 1 && q.step <= 10 && Number.isInteger(q.step), q.q);
  }
  // K2 is the highest peak in India by the official map, Kangchenjunga by the usual quiz answer: K2 can't be a "wrong" option.
  const peak = all.find((q) => /highest mountain peak in India/i.test(q.q))!;
  assert.equal(peak.a, "Kangchenjunga");
  assert.ok(!peak.w.includes("K2"));
  for (const level of ["kids", "family", "adults"] as const) for (let step = 1; step <= 10; step++) assert.ok(KBC_QUESTIONS[level].some((q) => q.step === step), `${level} has a step ${step} question`);
});

check("RS-1", "Results: tied scores share a place, and the same helper is there for the in-game scoreboards", () => {
  const players = mkPlayers(5);
  const r = summarizeGame("emoji-picture", { phase: "over", scores: { me: 9, p2: 5, p3: 5, p4: 2, p5: 2 } }, players, 1)!;
  assert.deepEqual(r.rows.map((x) => x.place), [1, 2, 2, 4, 4]);
  assert.deepEqual(sharedPlaces([9, 5, 5, 2, 2]), [1, 2, 2, 4, 4]);
  assert.deepEqual(sharedPlaces([3, 3, 3]), [1, 1, 1]);
  assert.deepEqual(sharedPlaces([0]), [1]);
  assert.deepEqual(sharedPlaces([]), []);
  assert.deepEqual(sharedPlaces([5, 9, 2, 9]), [3, 1, 4, 1], "any order in, a place per score out");
});

check("CH-1", "Charades content: no film is in a level's list twice", () => {
  for (const level of ["kids", "family", "adults"] as const) assert.equal(new Set(CHARADES[level].map(normalize)).size, CHARADES[level].length, level);
});

check("LU-1", "Ludo: when nobody who is still playing is left in the room, the game ends with a finishing order (finished first, then by progress)", () => {
  const sim = new Sim("ludo-yatra", mkPlayers(3));
  // The host has all four pieces home; p2 is further along than p3.
  sim.s = deepFreeze({ ...sim.s, finished: ["me"], turn: 1, phase: "roll", tokens: { red: [56, 56, 56, 56], green: [10, -1, -1, -1], yellow: [30, 20, -1, -1] } });
  sim.remove("p2");
  sim.run(2000);
  assert.equal(sim.s.phase, "roll", "p3 is still in the room: play goes on");
  sim.remove("p3");
  sim.run(2000);
  assert.equal(sim.s.phase, "over");
  assert.deepEqual(sim.s.finished, ["me", "p3", "p2"]);
  assert.equal(isGameOver("ludo-yatra", sim.pub), true, "so End records the scorecard");
  const card = summarizeGame("ludo-yatra", sim.pub, sim.players, 1)!;
  assert.deepEqual(card.rows.map((r) => [r.name, r.place]), [["Host", 1]]);
  // Offline is not "left": the game waits for them.
  const off = new Sim("ludo-yatra", mkPlayers(3));
  off.s = deepFreeze({ ...off.s, finished: ["me"], turn: 1, phase: "roll", tokens: { red: [56, 56, 56, 56], green: [10, -1, -1, -1], yellow: [30, 20, -1, -1] } });
  off.setConnected("p2", false);
  off.setConnected("p3", false);
  off.run(60_000);
  assert.equal(off.s.phase, "roll");
});

check("LU-2", "Ludo: a seat whose player is offline or has left is skipped straight away, not after a 10 second wait every round", () => {
  const sim = new Sim("ludo-yatra", mkPlayers(4));
  sim.setConnected("p2", false);
  sim.remove("p3");
  // me (seat 0) rolls a number with no move: the turn goes straight to p4 (seat 3).
  for (let i = 0; i < 40; i++) {
    const turn = sim.s.seats[sim.s.turn].playerId as string;
    assert.ok(turn === "me" || turn === "p4", `turn went to ${turn}, who isn't here`);
    sim.act(turn, sim.s.phase === "roll" ? "roll" : "move", sim.s.movable[0]);
  }
  // Back online: p2 gets turns again.
  sim.setConnected("p2", true);
  const seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const turn = sim.s.seats[sim.s.turn].playerId as string;
    seen.add(turn);
    sim.act(turn, sim.s.phase === "roll" ? "roll" : "move", sim.s.movable[0]);
  }
  assert.ok(seen.has("p2"));
  // Going offline during your own turn still gets the short wait before the skip.
  const me = new Sim("ludo-yatra", mkPlayers(2));
  me.setConnected("me", false);
  me.run(3000);
  assert.equal(me.s.seats[me.s.turn].playerId, "me");
  me.run(9000);
  assert.equal(me.s.seats[me.s.turn].playerId, "p2");
});

check("HS-3", "Housie: Full House ends the game (no more numbers), and after the 90th number there are 15 seconds to claim before it ends", () => {
  const sim = new Sim("housie", mkPlayers(2), { autoCall: 0, autoMark: false });
  const mine = (sim.priv("p2").ticket as number[][]).flat().filter(Boolean);
  while (!mine.every((n) => (sim.s.called as number[]).includes(n))) sim.host("next");
  const calledAtWin = sim.s.called.length as number;
  assert.equal(sim.act("p2", "claim", "full"), true);
  assert.equal(sim.pub.done, true);
  if (calledAtWin < 90) assert.equal(sim.host("next"), false, "no numbers after Full House");
  assert.equal(sim.s.called.length, calledAtWin);
  const auto = new Sim("housie", mkPlayers(2), { autoCall: 6, autoMark: false });
  auto.s = deepFreeze({ ...auto.s, winners: { full: { playerId: "me", name: "Host" } } });
  auto.run(60_000);
  assert.equal(auto.s.called.length, 0, "auto-call stops too");
  // 90 numbers called, nobody has claimed: still open for 15 seconds.
  const late = new Sim("housie", mkPlayers(2), { autoCall: 0, autoMark: false });
  for (let i = 0; i < 90; i++) late.host("next");
  assert.equal(late.pub.done, false, "not over the instant the 90th number is called");
  late.run(10_000);
  assert.equal(late.pub.done, false);
  assert.equal(late.act("p2", "claim", "top"), true);
  assert.equal(late.pub.winners.top.playerId, "p2");
  late.run(6_000);
  assert.equal(late.pub.done, true, "over once the claim window closes");
  // A game saved by older code with all 90 called gets the same window instead of never ending.
  const old = new Sim("housie", mkPlayers(2), { autoCall: 0, autoMark: false });
  for (let i = 0; i < 90; i++) old.host("next");
  const { claimUntil: _c, over: _o, ...legacy } = old.s;
  void _c;
  void _o;
  old.s = deepFreeze(legacy);
  assert.equal(old.pub.done, false);
  old.run(16_000);
  assert.equal(old.pub.done, true);
});

check("KB-5", "KBC: the audience can only answer before the hot seat locks, so nobody copies the locked answer for the bonus point", () => {
  const sim = new Sim("kaun-banega-champion", mkPlayers(4));
  sim.host("hotseat", "p2");
  sim.act("p2", "level", "kids");
  const right = sim.s.question.answer as number;
  assert.equal(sim.act("p3", "audience", right), true, "before the lock: counted");
  sim.act("p2", "answer", right);
  assert.equal(sim.s.phase, "locked");
  assert.equal(sim.pub.hotAnswer, right, "the locked answer is public now");
  assert.equal(sim.act("p4", "audience", right), false, "after the lock: too late");
  assert.equal(sim.act("me", "audience", right), false);
  sim.host("reveal");
  assert.deepEqual(sim.pub.bonus, { p3: 1 });
  assert.deepEqual(sim.pub.answered, ["p3"]);
});

check("KB-6", "KBC: a hot seat whose phone drops during the reveal is skipped automatically, keeping what they won", () => {
  // Right answer on question 3, then the phone closes during the reveal: Level 3 is banked.
  const sim = new Sim("kaun-banega-champion", mkPlayers(4));
  sim.host("hotseat", "p2");
  sim.act("p2", "level", "kids");
  for (let rung = 0; rung < 3; rung++) {
    sim.act("p2", "answer", sim.s.question.answer);
    sim.host("reveal");
    if (rung < 2) sim.host("next");
  }
  assert.equal(sim.s.phase, "reveal");
  sim.setConnected("p2", false);
  sim.run(5_000);
  assert.equal(sim.s.phase, "reveal", "a short drop waits");
  sim.run(6_000);
  assert.equal(sim.s.phase, "pick", "skipped after the promised 10 seconds");
  assert.equal(sim.pub.best.p2, 3, "the cleared level is kept");
  assert.ok(sim.pub.played.includes("p2"));
  // Wrong answer past the safe level: the safe level is banked.
  const two = new Sim("kaun-banega-champion", mkPlayers(3));
  two.host("hotseat", "p3");
  two.act("p3", "level", "kids");
  for (let rung = 0; rung < 6; rung++) {
    const q = two.s.question;
    two.act("p3", "answer", rung < 5 ? q.answer : (q.answer + 1) % 4);
    two.host("reveal");
    if (rung < 5) two.host("next");
  }
  two.remove("p3"); // left the room: no wait
  two.tick();
  assert.equal(two.s.phase, "pick");
  assert.equal(two.pub.best.p3, 5);
  // Back within the wait: nothing happens.
  const back = new Sim("kaun-banega-champion", mkPlayers(3));
  back.host("hotseat", "p2");
  back.act("p2", "level", "kids");
  back.act("p2", "answer", back.s.question.answer);
  back.host("reveal");
  back.setConnected("p2", false);
  back.run(4_000);
  back.setConnected("p2", true);
  back.run(10_000);
  assert.equal(back.s.phase, "reveal");
  assert.equal(back.s.hotAwaySince, null);
});

check("KB-7", "KBC: the Champion is decided by hot-seat level only; audience points are a separate Best audience", () => {
  const players = mkPlayers(4);
  const sim = new Sim("kaun-banega-champion", players);
  // p2 takes the hot seat and reaches Level 2; p3 and p4 only play from the audience and get every answer right.
  sim.host("hotseat", "p2");
  sim.act("p2", "level", "kids");
  for (let rung = 0; rung < 3; rung++) {
    const q = sim.s.question;
    sim.act("p3", "audience", q.answer);
    sim.act("p4", "audience", q.answer);
    sim.act("p2", "answer", rung < 2 ? q.answer : (q.answer + 1) % 4);
    sim.host("reveal");
    if (rung < 2) sim.host("next");
    else sim.host("finish");
  }
  assert.equal(sim.s.phase, "over");
  assert.equal(sim.pub.best.p2, 0, "wrong before the safe level: Level 0");
  assert.equal(sim.pub.bonus.p3, 3);
  sim.host("final");
  assert.equal(sim.s.phase, "final");
  // Audience points never count towards the board's score.
  assert.equal(sim.pub.scores.p3, 0);
  assert.equal(sim.pub.scores.p2, 0);
  const k = kbcStandings(sim.pub, players);
  assert.deepEqual(k.seat.map((r) => r.p.id), ["p2"], "only hot-seat players are ranked for Champion");
  assert.equal(k.champions.length, 0, "nobody got past Level 0: no Champion, even with 3 audience points");
  assert.deepEqual(k.bestAudience?.players.map((p) => p.id), ["p3", "p4"]);
  assert.equal(k.bestAudience?.points, 3);
  const card = summarizeGame("kaun-banega-champion", sim.pub, players, 1)!;
  assert.deepEqual(card.rows.map((r) => r.name), ["P2"], "audience-only players are not on the Champion card");
  assert.equal(card.headline, "No champion this time");
  assert.equal(card.unit, "level");
  assert.match(card.note ?? "", /Best audience: P3, P4 · \+3/);

  // With a real hot-seat level, that player is Champion even when an audience player has more points.
  const pub = { ...sim.pub, best: { me: 0, p2: 2, p3: 0, p4: 0 }, bonus: { p3: 7 }, played: ["p2", "me"] };
  const k2 = kbcStandings(pub, players);
  assert.deepEqual(k2.champions.map((r) => r.p.id), ["p2"]);
  assert.deepEqual(k2.seat.map((r) => [r.p.id, r.place]), [["p2", 1], ["me", 2]]);
  const card2 = summarizeGame("kaun-banega-champion", pub, players, 1)!;
  assert.deepEqual(card2.rows.map((r) => [r.name, r.score, r.place]), [["P2", 2, 1], ["Host", 0, 2]]);
  assert.equal(card2.headline, undefined, "the usual 'P2 wins!' headline");
  // A tie at the top shares the crown; ties stand in name order.
  const k3 = kbcStandings({ best: { p4: 5, p2: 5, me: 1 }, bonus: {}, played: ["p4", "p2", "me"] }, players);
  assert.deepEqual(k3.champions.map((r) => r.p.name), ["P2", "P4"]);
  assert.deepEqual(k3.seat.map((r) => r.place), [1, 1, 3]);
});

/* ============================== known reports, checked ============================== */

check("KR-1", "KBC: lifelines, answers, level and quit from anyone but the hot seat are ignored", () => {
  const sim = new Sim("kaun-banega-champion", mkPlayers(4));
  sim.host("hotseat", "p2");
  for (const who of ["me", "p3", "p4"]) assert.equal(sim.act(who, "level", "kids"), false);
  sim.act("p2", "level", "kids");
  for (const who of ["me", "p3", "p4", HOST_ID]) for (const t of ["fifty", "family", "quit", "answer"]) assert.equal(sim.act(who, t, 1), false, `${t} from ${who}`);
  assert.deepEqual(sim.pub.lifelines, { fifty: false, family: false });
  assert.equal(sim.act("p2", "audience", 1), false, "the hot seat can't also vote as audience");
  assert.equal(sim.act("p2", "fifty"), true);
  assert.equal(sim.act("p2", "fifty"), false, "each lifeline once");
  assert.equal(sim.pub.removed.length, 2);
  assert.ok(!sim.pub.removed.includes(sim.s.question.answer), "50:50 never removes the right answer");
});

/* ============================== sweeps ============================== */

const TYPES: Record<string, string[]> = {
  charades: ["start", "got", "pass", "skipActor", "nextTurn"],
  antakshari: ["accept", "reject", "letter", "newLetter", "hint", "toggleHints", "pause", "skipTurn", "sang", "giveup", "vote"],
  "sound-guru": ["start", "skip", "skipMaker", "reveal", "next", "guess"],
  "emoji-picture": ["reveal", "next", "answer"],
  "draw-guess": ["choose", "stroke", "fill", "undo", "redo", "clear", "reveal", "next", "skip", "guess"],
  "chor-kaun": ["topic", "end", "next", "vote", "guess"],
  "raja-mantri": ["next", "redeal", "assign", "announce", "reseat", "pick", "raja", "guess"],
  "odd-word-out": ["nextSpeaker", "anotherRound", "startVote", "closeVote", "skipGuess", "next", "vote", "guess"],
  "kaun-banega-champion": ["hotseat", "skip", "pause", "reveal", "next", "finish", "nextSeat", "final", "again", "level", "answer", "fifty", "family", "quit", "audience"],
  housie: ["next", "pause", "mark", "claim"],
  "ludo-yatra": ["skip", "roll", "move"],
  "jaldi-bolo": ["stop", "strike", "next", "answers", "done"],
  puno: ["play", "jump", "draw", "pass", "ek-bacha", "pakdo"],
  "spin-bottle": ["spin", "pick", "flip", "done", "pass", "skip", "report", "react", "social", "refill", "policy"],
};
const big = "x".repeat(5000);
const JUNK: unknown[] = [undefined, null, 0, -1, 1.5, NaN, Infinity, 1e9, "", big, "__proto__", "constructor", "toString", {}, [], [null], [big, {}, 3], true,
  { cardId: {}, wildColor: "pink" }, { cardId: "__proto__" }, { playerId: "__proto__", cat: 0 }, { playerId: "me", cat: 1.5 }, { who: {} }, { who: "__proto__" },
  { s: 0, p: "x" }, { s: 0, p: [1, 2, NaN, 4] }, { c: 99, x: -5, y: 1e9 }, { tone: "family", prompts: [null, 3, { kind: "dare", text: {} }] }, { tone: "family", off: [null, {}] },
  JSON.parse('{"__proto__":{"x":1}}')];

/** Every action type with every junk payload from the host, each player and a non-player: no throw, views still build. */
function fuzz(sim: Sim): number {
  let n = 0;
  const senders = [HOST_ID, ...sim.players.map((p) => p.id)];
  for (const type of [...TYPES[sim.gameId], "zzz", "__proto__"]) for (const payload of JUNK) for (const playerId of senders) {
    n++;
    const where = `${sim.gameId} ${type} ${String(JSON.stringify(payload)).slice(0, 40)} from ${playerId} in ${sim.s.phase}`;
    let next;
    try {
      next = sim.mod.reduce(sim.s, { playerId, type, payload }, sim.ctx);
    } catch (e) {
      throw new Error(`reduce threw: ${where}: ${(e as Error).message}`);
    }
    if ((type === "zzz" || type === "__proto__") && next !== sim.s) throw new Error(`unknown action changed the game: ${where}`);
    try {
      JSON.stringify(sim.mod.publicView(next));
      for (const p of sim.players) sim.mod.privateView?.(next, p.id);
      if (sim.mod.tick) {
        sim.mod.tick(next, { players: sim.players, now: sim.now + 1e8 });
        sim.mod.tick(next, { players: sim.players, now: sim.now - 1e8 });
        sim.mod.tick(next, { players: [], now: sim.now + 1e8 });
      }
    } catch (e) {
      throw new Error(`view/tick threw after: ${where}: ${(e as Error).message}`);
    }
  }
  return n;
}

/** What must not be readable in the public view (or another player's private view) right now. */
function leak(sim: Sim): string | null {
  const s = sim.s;
  const v = sim.pub;
  const json = JSON.stringify(v);
  const others = (id: string | null) => sim.players.filter((p) => p.id !== id).map((p) => p.id);
  switch (sim.gameId) {
    case "charades":
      if (s.phase === "acting" && s.movie) {
        if (v.lastResult?.movie !== s.movie && json.includes(JSON.stringify(s.movie))) return "the film is in the public view";
        for (const id of others(s.actorId)) if (sim.priv(id)) return "a non-actor got the film";
      }
      break;
    case "chor-kaun":
      if (s.phase === "playing") {
        if (v.reveal !== null || Object.keys(v.voteCounts).length) return "reveal or vote counts before the end";
        for (const id of others(s.chorId)) if (sim.priv(id)?.chor || (sim.priv(id) && sim.priv(id).word !== s.majorityWord)) return "wrong word or role";
        if (sim.priv(s.chorId)?.word !== s.chorWord) return "Chor got the wrong word";
      }
      break;
    case "draw-guess":
      if (s.phase === "choosing" || s.phase === "drawing") {
        if (v.answer !== null) return "answer before reveal";
        for (const id of others(v.drawerId)) if (sim.priv(id)) return "a guesser got the word";
        if (s.word && (v.feed as { text: string | null }[]).some((f) => f.text && answerMatches(f.text, s.word.split("|")))) return "a right guess is readable in the feed";
        if (s.phase === "choosing" && (v.mask || v.firstLetter)) return "mask before a word is chosen";
      }
      break;
    case "emoji-picture":
      if (s.phase === "question" && v.answer !== null) return "answer before reveal";
      break;
    case "sound-guru":
      if (s.phase === "ready" || s.phase === "making") {
        if (v.answer !== null || json.includes(JSON.stringify(s.prompt.sound))) return "the sound is in the public view";
        for (const id of others(v.makerId)) if (sim.priv(id)?.sound) return "a guesser got the sound";
      }
      break;
    case "kaun-banega-champion":
      if (s.phase === "question" || s.phase === "locked") {
        if (v.answer !== null || "answer" in v.question) return "answer before reveal";
        if (s.phase === "question" && v.hotAnswer !== null) return "hot answer before lock";
        for (const p of sim.players) if (p.id !== s.hotSeat && s.audience[p.id] === undefined && sim.priv(p.id).myAnswer !== null) return "someone else's audience answer";
      }
      break;
    case "housie":
      if ("tickets" in v || "marks" in v || "order" in v) return "tickets or the call order are public";
      for (const p of sim.players) if (sim.priv(p.id) && sim.priv(p.id).ticket !== s.tickets[p.id]) return "someone else's ticket";
      break;
    case "jaldi-bolo":
      if (s.phase === "answering" && Object.keys(v.answers).length) return "answers before review";
      break;
    case "odd-word-out":
      if (s.phase !== "reveal") {
        if (v.reveal !== null) return "reveal early";
        if (json.includes(JSON.stringify(s.majorityWord)) || json.includes(JSON.stringify(s.imposterWord))) return "a secret word is in the public view";
        if (s.phase !== "imposter-guess" && v.accused !== null) return "accused early";
        for (const id of s.participants as string[]) if (sim.priv(id).word !== (id === s.imposterId ? s.imposterWord : s.majorityWord)) return "wrong word";
      }
      break;
    case "raja-mantri":
      if (s.phase !== "result") {
        if (v.roles !== null) return "roles before the result";
        if ((s.phase === "pick" || s.phase === "raja") && (v.rajaId || v.mantriId || v.suspects.length)) return "raja/mantri early";
        if (json.includes('"chor"') || json.includes('"sipahi"')) return "a role name is in the public view";
        if (s.phase === "mantri" && JSON.stringify(v.suspects) !== JSON.stringify([...v.suspects].sort())) return "suspects not in a neutral order";
      }
      break;
    case "puno":
      if (s.phase === "playing") {
        const shown = new Set([v.top.id, ...v.discardUnder.map((c: { id: string }) => c.id), v.lastPlay?.card.id]);
        for (const [id, hand] of Object.entries(s.hands as Record<string, { id: string }[]>)) {
          for (const c of hand) if (!shown.has(c.id) && json.includes(c.id)) return `a card in ${id}'s hand is public`;
          if (sim.players.some((p) => p.id === id) && sim.priv(id).hand !== hand) return "wrong hand";
        }
        if (json.includes('"deck"')) return "deck is public";
      }
      break;
    case "spin-bottle":
      if (s.phase === "card" && !s.turn.flipped) {
        const other = s.turn.card[s.turn.side === 0 ? 1 : 0].text;
        if (JSON.stringify(v.card).includes(JSON.stringify(other)) || v.card.text !== s.turn.card[s.turn.side].text) return "the other side of the card is public";
        if ((v.log as { seq: number; text: string }[]).slice(-1)[0]?.text === other) return "the other side of the card is in the log";
      }
      if (json.includes('"noSocial"')) return "who switched off social dares is public";
      break;
  }
  return null;
}

const LIMIT: Record<string, number> = { "sound-guru": 600, "emoji-picture": 900, "draw-guess": 900, "kaun-banega-champion": 600, housie: 1300, "ludo-yatra": 12000, "jaldi-bolo": 400, puno: 3000 };
const progressOf = (sim: Sim): number => {
  const v = sim.pub;
  return Number(v.round ?? v.turns ?? v.songsSung ?? v.n ?? 0);
};

for (const id of PLAYABLE_IDS) {
  check(`BOT-${id}`, `${id}: host + 3 bots play ${ENDS_ON_ITS_OWN.has(id) ? "a whole game to its end" : "40 rounds"} with no stall, no leak, no crash on junk actions`, () => {
    const sim = new Sim(id, mkPlayers(4, 3), id === "chor-kaun" ? { topic: "all", minutes: 1 } : undefined);
    const phases = new Set<string>();
    let fuzzed = 0;
    let step = 0;
    const each = (x: Sim) => {
      step++;
      const l = leak(x);
      if (l) throw new Error(`leak at step ${step} (${x.s.phase}): ${l}`);
      const ph = String(x.s.phase ?? "-");
      if (!phases.has(ph) || step % 151 === 0) {
        phases.add(ph);
        fuzzed += fuzz(x);
      }
    };
    if (ENDS_ON_ITS_OWN.has(id)) {
      const used = play(sim, LIMIT[id], (x) => isGameOver(id, x.pub), each);
      assert.ok(used >= 0, `not over after ${LIMIT[id]} bot ticks (phase ${sim.s.phase})`);
      fuzzed += fuzz(sim);
      const view = sim.pub;
      const result = summarizeGame(id, view, sim.players, 1);
      if (id !== "housie") assert.ok(result, "a finished game has a scorecard");
      if (result) {
        assert.equal(result.rows.length, id === "ludo-yatra" || id === "puno" ? 4 : result.rows.length);
        assert.deepEqual(result.rows.map((r) => r.place), [...result.rows.map((r) => r.place)].sort((a, b) => a - b));
        assert.equal(result.rows[0].place, 1);
        for (const r of result.rows) assert.ok(r.name && r.avatars.length === 1);
      }
      // A rematch starts clean.
      const again = new Sim(id, sim.players);
      assert.ok(!isGameOver(id, again.pub));
      const scores = again.pub.scores as Record<string, number> | undefined;
      if (scores) for (const n of Object.values(scores)) assert.equal(n, 0);
    } else {
      const used = play(sim, 4000, (x) => progressOf(x) >= 40, each);
      assert.ok(used >= 0, `stuck at ${progressOf(sim)} rounds (phase ${sim.s.phase})`);
    }
    assert.ok(fuzzed > 1000, "junk actions were tried");
  });
}

check("SZ-1", "every game starts and shows a view with its minimum and maximum players, and one below / above", () => {
  for (const id of PLAYABLE_IDS) {
    const info = GAMES.find((g) => g.id === id)!;
    for (const n of new Set([Math.max(1, info.minPlayers - 1), info.minPlayers, info.maxPlayers, info.maxPlayers + 1])) {
      const players = Array.from({ length: n }, (_, i) => ({ id: i === 0 ? "me" : `p${i + 1}`, name: `P${i + 1}`, avatar: "cat", connected: true }));
      const where = `${id} with ${n} players`;
      let sim: Sim;
      try {
        sim = new Sim(id, players);
        JSON.stringify(sim.pub);
        for (const p of players) sim.priv(p.id);
        sim.run(5000);
        sim.tick(1e7);
        sim.tick(-2e7);
        sim.tick(1e9);
        JSON.stringify(sim.pub);
      } catch (e) {
        throw new Error(`${where}: ${(e as Error).message}`);
      }
      if (n >= info.minPlayers && n <= info.maxPlayers) fuzz(sim);
    }
  }
});

check("LG-1", "long games: 200+ rounds without a crash, an empty deck, or scores that don't add up", () => {
  // Charades: 300 chits, every one a real film, score = chits guessed.
  {
    const sim = new Sim("charades", mkPlayers(4), { level: "kids" });
    let got = 0;
    const seenInCycle = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const actor = sim.s.actorId as string;
      sim.act(actor, "start");
      const movie = sim.priv(actor).movie as string;
      assert.ok(CHARADES.kids.includes(movie));
      if (seenInCycle.size === CHARADES.kids.length) seenInCycle.clear();
      assert.ok(!seenInCycle.has(movie), `“${movie}” came back before the bowl was empty (chit ${i})`);
      seenInCycle.add(movie);
      sim.act(actor, "got");
      got++;
    }
    assert.equal(sim.pub.scores.A + sim.pub.scores.B, got);
  }
  // Raja Mantri: every round hands out 1000 + 500 + 800.
  {
    const sim = new Sim("raja-mantri", mkPlayers(4));
    for (let r = 1; r <= 250; r++) {
      sim.host("assign");
      sim.host("announce");
      const mantri = sim.pub.mantriId as string;
      sim.act(mantri, "guess", sim.pub.suspects[r % 2]);
      assert.equal(sim.s.phase, "result");
      assert.equal(Object.values(sim.pub.scores as Record<string, number>).reduce((a, b) => a + b, 0), 2300 * r);
      sim.host("next");
    }
  }
  // Chor Kaun and Odd Word Out: 250 rounds, words never run out, a round never has the same word on both sides.
  {
    const sim = new Sim("chor-kaun", mkPlayers(4), { topic: "places", minutes: 1 });
    let last = "";
    for (let r = 0; r < 250; r++) {
      assert.notEqual(sim.s.majorityWord, sim.s.chorWord);
      assert.notEqual(sim.s.majorityWord, last, "the same word two rounds running");
      last = sim.s.majorityWord;
      sim.host("end");
      sim.host("next");
    }
    const odd = new Sim("odd-word-out", mkPlayers(4), { level: "kids", voteSeconds: 60 });
    const seen = new Set<string>();
    let lastPair = "";
    for (let r = 0; r < 250; r++) {
      assert.ok(odd.s.majorityWord && odd.s.imposterWord && odd.s.majorityWord !== odd.s.imposterWord);
      const key = [odd.s.majorityWord, odd.s.imposterWord].sort().join("/");
      assert.notEqual(key, lastPair, "the same pair two rounds running");
      lastPair = key;
      if (seen.size === 28) seen.clear();
      assert.ok(!seen.has(key), `pair ${key} repeated before all 28 kids pairs were used`);
      seen.add(key);
      const before = Object.values(odd.pub.scores as Record<string, number>).reduce((a, b) => a + b, 0);
      odd.host("startVote");
      odd.host("closeVote");
      if (odd.s.phase === "imposter-guess") odd.host("skipGuess");
      const after = Object.values(odd.pub.scores as Record<string, number>).reduce((a, b) => a + b, 0);
      assert.equal(after - before, 3, "3 points per round, to the Imposter or shared by the other three");
      odd.host("next");
    }
  }
  // Sound Guru / Draw & Guess: 20 turns each with the smallest deck.
  for (const id of ["sound-guru", "draw-guess"]) {
    const sim = new Sim(id, mkPlayers(4), { level: "kids", roundsPerPlayer: 60, seconds: 30 });
    for (let t = 0; t < 239; t++) {
      sim.host(id === "sound-guru" ? "skipMaker" : "skip");
      assert.notEqual(sim.s.phase, "over");
      if (id === "sound-guru") assert.ok(sim.s.prompt?.sound);
      else assert.equal(new Set(sim.s.choices).size, 3);
    }
    sim.host(id === "sound-guru" ? "skipMaker" : "skip");
    assert.equal(sim.s.phase, "over");
  }
  // KBC: 20 hot seats (200 questions from a bank of ~55): always a real question with the answer among the options.
  {
    const players = mkPlayers(20);
    const sim = new Sim("kaun-banega-champion", players);
    for (let seat = 0; seat < 20; seat++) {
      const hot = players[seat].id;
      sim.host("hotseat", hot);
      sim.act(hot, "level", "family");
      for (let rung = 0; rung < 10; rung++) {
        const q = sim.s.question;
        const src = KBC_QUESTIONS.family.find((x) => x.q === q.q)!;
        assert.equal(q.options[q.answer], src.a);
        assert.equal(new Set(q.options).size, 4);
        sim.act(hot, "answer", q.answer);
        sim.host("reveal");
        if (rung < 9) sim.host("next");
        else sim.host("finish");
      }
      assert.equal(sim.s.phase, "over");
      assert.equal(sim.pub.result.how, "champion");
      sim.host("nextSeat");
    }
    assert.equal(sim.s.phase, "final");
    assert.ok(Object.values(sim.pub.best as Record<string, number>).every((n) => n === 10));
    assert.equal(summarizeGame("kaun-banega-champion", sim.pub, players, 1)!.rows.every((r) => r.place === 1), true, "20 champions share first place");
  }
  // Antakshari: 300 songs, one point each.
  {
    const sim = new Sim("antakshari", mkPlayers(4), { hints: true, seconds: 30 });
    for (let i = 0; i < 300; i++) {
      const team = sim.s.teams[sim.s.turn] as string[];
      const judges = sim.s.teams[sim.s.turn === 0 ? 1 : 0] as string[];
      sim.act(team[0], "sang");
      for (const j of judges) sim.act(j, "vote", "valid");
      assert.equal(sim.s.phase, "next-letter");
      sim.act(team[0], "letter", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i % 26]);
      JSON.stringify(sim.pub);
    }
    assert.equal(sim.pub.scores[0] + sim.pub.scores[1], 300);
  }
});

check("HS-2", "Housie: 500 tickets are valid, all 90 numbers have a call, prizes pay once and only for called numbers", () => {
  for (let i = 0; i < 500; i++) {
    const t = makeTicket();
    assert.equal(t.length, 3);
    const nums = t.flat().filter(Boolean);
    assert.equal(nums.length, 15);
    assert.equal(new Set(nums).size, 15);
    for (const row of t) assert.equal(row.filter(Boolean).length, 5);
    for (let c = 0; c < 9; c++) {
      const col = t.map((r) => r[c]).filter(Boolean);
      assert.ok(col.length >= 1 && col.length <= 3);
      assert.deepEqual(col, [...col].sort((a, b) => a - b));
      for (const n of col) assert.ok(n >= (c === 0 ? 1 : c * 10) && n <= (c === 8 ? 90 : c * 10 + 9));
    }
  }
  for (let n = 1; n <= 90; n++) assert.ok(callFor(n).trim().length > 3, `call for ${n}`);
  const sim = new Sim("housie", mkPlayers(3), { autoCall: 0, autoMark: false });
  assert.equal(sim.act("p2", "claim", "early5"), true, "a wrong claim is a bogey…");
  assert.equal(sim.pub.lastEvent.kind, "bogey");
  assert.deepEqual(sim.pub.winners, {});
  for (const junk of ["__proto__", "constructor", null, 3, {}, "FULL"]) assert.equal(sim.act("p2", "claim", junk), false);
  const paid: Record<string, number> = { me: 0, p2: 0, p3: 0 };
  const PTS: Record<string, number> = { early5: 10, top: 15, middle: 15, bottom: 15, full: 30 };
  for (let i = 0; i < 90 && !sim.pub.winners.full; i++) {
    sim.host("next");
    const called = new Set(sim.s.called as number[]);
    assert.equal(called.size, i + 1, "no number is called twice");
    for (const p of ["me", "p2", "p3"]) {
      const t = sim.priv(p).ticket as number[][];
      const rows = t.map((r) => r.filter(Boolean).every((n) => called.has(n)));
      const want: [string, boolean][] = [["early5", t.flat().filter((n) => n && called.has(n)).length >= 5], ["top", rows[0]], ["middle", rows[1]], ["bottom", rows[2]], ["full", rows.every(Boolean)]];
      for (const [prize, ok] of want) {
        if (sim.pub.winners[prize]) {
          assert.equal(sim.act(p, "claim", prize), false, "a prize is won once");
          continue;
        }
        sim.act(p, "claim", prize);
        assert.equal(!!sim.pub.winners[prize], ok, `${prize} for ${p} after ${i + 1} calls`);
        if (ok) paid[p] += PTS[prize];
      }
    }
  }
  assert.deepEqual(sim.pub.scores, paid);
  assert.equal(Object.values(paid).reduce((a, b) => a + b, 0), 85);
  assert.equal(sim.pub.done, true);
  assert.equal(sim.host("next"), false, "Full House ends the calling");
});

check("TM-1", "timers: every timed phase moves on by itself, and a clock that jumps backwards changes nothing", () => {
  const cases: [string, unknown, (s: Sim) => void, string, number, string][] = [
    ["emoji-picture", { level: "kids", count: 3, seconds: 20 }, () => {}, "question", 21_000, "reveal"],
    ["jaldi-bolo", { seconds: 30, rounds: 2 }, () => {}, "answering", 33_000, "review"],
    ["chor-kaun", { topic: "all", minutes: 2 }, () => {}, "playing", 121_000, "reveal"],
    ["raja-mantri", {}, () => {}, "pick", 26_000, "raja"],
    ["draw-guess", { level: "kids", roundsPerPlayer: 1, seconds: 30 }, () => {}, "choosing", 21_000, "drawing"],
    ["odd-word-out", { level: "kids", voteSeconds: 30 }, (s) => s.host("startVote"), "vote", 31_000, "reveal"],
    ["kaun-banega-champion", {}, (s) => (s.host("hotseat", "p2"), s.act("p2", "level", "kids")), "question", 31_000, "reveal"],
    ["sound-guru", { level: "kids", roundsPerPlayer: 1, seconds: 30 }, (s) => s.host("start"), "making", 31_000, "reveal"],
    ["antakshari", { hints: false, seconds: 30 }, () => {}, "singing", 31_000, "singing"],
  ];
  for (const [id, options, setup, from, ms, to] of cases) {
    const sim = new Sim(id, mkPlayers(4), options);
    setup(sim);
    assert.equal(sim.s.phase, from, id);
    const before = sim.s;
    sim.tick(-5_000_000);
    assert.equal(sim.s, before, `${id}: a clock in the past changes nothing`);
    sim.tick(5_000_000);
    sim.run(ms);
    assert.equal(sim.s.phase, to, `${id} after ${ms} ms`);
    if (id === "antakshari") assert.equal(sim.pub.scores[0] + sim.pub.scores[1], 1, "time up gives the other team the point");
    if (id === "kaun-banega-champion") assert.equal(sim.pub.timedOut, true);
  }
});

check("DC-1", "the player everyone is waiting for goes offline: each game moves on (or the host can move it on)", () => {
  // Charades actor, Sound Maker, drawer, KBC hot seat, Ludo turn: skipped after about 10 seconds.
  const charades = new Sim("charades", mkPlayers(4));
  const actor = charades.s.actorId as string;
  charades.setConnected(actor, false);
  charades.run(12_000);
  assert.ok(charades.s.actorId && charades.s.actorId !== actor);

  const sound = new Sim("sound-guru", mkPlayers(4));
  const maker = sound.pub.makerId as string;
  sound.setConnected(maker, false);
  sound.run(12_000);
  assert.notEqual(sound.pub.makerId, maker);

  const draw = new Sim("draw-guess", mkPlayers(4));
  const drawer = draw.pub.drawerId as string;
  draw.setConnected(drawer, false);
  draw.run(12_000);
  assert.notEqual(draw.pub.drawerId, drawer);

  const kbc = new Sim("kaun-banega-champion", mkPlayers(4));
  kbc.host("hotseat", "p2");
  kbc.act("p2", "level", "kids");
  kbc.setConnected("p2", false);
  kbc.run(12_000);
  assert.equal(kbc.s.phase, "pick");

  const ludo = new Sim("ludo-yatra", mkPlayers(3));
  ludo.setConnected("me", false);
  ludo.run(12_000);
  assert.notEqual(ludo.s.seats[ludo.s.turn].playerId, "me");

  // Chor / Imposter / voters gone: the timers still end the round.
  const chor = new Sim("chor-kaun", mkPlayers(4), { topic: "all", minutes: 1 });
  chor.setConnected(chor.s.chorId, false);
  chor.run(61_000);
  assert.equal(chor.s.phase, "reveal");

  const odd = new Sim("odd-word-out", mkPlayers(4), { level: "kids", voteSeconds: 30 });
  odd.host("startVote");
  const imp = odd.s.imposterId as string;
  for (const p of odd.s.participants as string[]) if (p !== imp) odd.act(p, "vote", imp);
  odd.setConnected(imp, false);
  odd.run(1000);
  assert.equal(odd.s.phase, "imposter-guess", "everyone still here has voted");
  odd.run(46_000);
  assert.equal(odd.s.phase, "reveal");

  // Jaldi Bolo: the round closes when everyone still connected is done.
  const jaldi = new Sim("jaldi-bolo", mkPlayers(3));
  jaldi.act("me", "done");
  jaldi.act("p2", "done");
  jaldi.setConnected("p3", false);
  jaldi.run(1000);
  assert.equal(jaldi.s.phase, "review");

  // Antakshari: the only judge leaves mid-vote, the song counts; a whole team offline loses the turn.
  const ant = new Sim("antakshari", mkPlayers(2));
  const singer = ant.s.teams[ant.s.turn][0] as string;
  const judge = ant.s.teams[ant.s.turn === 0 ? 1 : 0][0] as string;
  ant.act(singer, "sang");
  assert.equal(ant.s.phase, "judging");
  ant.setConnected(judge, false);
  ant.run(1000);
  assert.equal(ant.s.phase, "next-letter");

  // Raja Mantri: the Raja is gone, the host announces; a chit nobody picked is dealt by the timer.
  const raja = new Sim("raja-mantri", mkPlayers(4));
  raja.setConnected("p4", false);
  raja.run(26_000);
  assert.equal(raja.s.phase, "raja");
  assert.equal(raja.host("announce"), true);
  assert.equal(raja.s.phase, "mantri");

  // Emoji Picture: the round ends when everyone still connected has it.
  const emoji = new Sim("emoji-picture", mkPlayers(3), { level: "kids", count: 3, seconds: 45 });
  emoji.setConnected("p3", false);
  emoji.act("me", "answer", emoji.s.puzzles[0].answer);
  emoji.act("p2", "answer", emoji.s.puzzles[0].answer);
  assert.equal(emoji.s.phase, "reveal");
});

check("MJ-1", "joining mid-game: the newcomer is dealt in (or watches) and nothing breaks, in every game", () => {
  for (const id of PLAYABLE_IDS) {
    const sim = new Sim(id, mkPlayers(4, 3));
    let joined = 0;
    let step = 0;
    play(sim, 260, () => false, (x) => {
      if (++step % 60 === 20) {
        x.join(`late${++joined}`);
        JSON.stringify(x.pub);
        x.priv(`late${joined}`);
        const l = leak(x);
        if (l) throw new Error(`${id}: leak after a join: ${l}`);
      }
    });
    assert.equal(joined, 5, id);
    fuzz(sim);
  }
  // What a late joiner gets, game by game.
  const housie = new Sim("housie", mkPlayers(2));
  housie.join("late");
  assert.equal(housie.priv("late").ticket.flat().filter(Boolean).length, 15);
  const ch = new Sim("charades", mkPlayers(4));
  ch.join("late");
  assert.ok([...ch.pub.teams.A, ...ch.pub.teams.B].includes("late"), "charades team");
  const an = new Sim("antakshari", mkPlayers(3));
  an.join("late");
  assert.equal(an.pub.teams[0].length, 2);
  assert.equal(an.pub.teams[1].length, 2);
  const jb = new Sim("jaldi-bolo", mkPlayers(2));
  jb.join("late");
  assert.ok(jb.pub.participants.includes("late"), "jaldi participant");
  const sb = new Sim("spin-bottle", mkPlayers(3));
  sb.join("late");
  assert.ok(sb.s.bag.includes("late"), "spin bag");
});

check("RS-2", "results: zero scores, a player who left, teams and finishing orders all give a sensible scorecard", () => {
  const players = mkPlayers(4);
  assert.equal(summarizeGame("emoji-picture", { scores: { me: 0, p2: 0 } }, players, 1), null, "nobody scored: no card");
  const left = summarizeGame("emoji-picture", { scores: { me: 3, gone: 9, p2: 1 } }, players, 1)!;
  assert.deepEqual(left.rows.map((r) => [r.name, r.place]), [["Host", 1], ["P2", 2]]);
  const teams = summarizeGame("charades", { teams: { A: ["me", "p2"], B: ["p3", "gone"] }, scores: { A: 2, B: 2 } }, players, 1)!;
  assert.deepEqual(teams.rows.map((r) => r.place), [1, 1]);
  // Tied rows stand in name order (the one tie order every screen uses), so look the team up by name.
  assert.equal(teams.rows.find((r) => r.name === "Team Jalebi")!.avatars.length, 1);
  assert.deepEqual(teams.rows.map((r) => r.name), ["Team Jalebi", "Team Laddoo"]);
  const ant = summarizeGame("antakshari", { teams: [["me"], ["p2"]], scores: [1, 4] }, players, 1)!;
  assert.deepEqual(ant.rows.map((r) => [r.name, r.score, r.place]), [["Team Jalebi", 4, 1], ["Team Laddoo", 1, 2]]);
  const ludo = summarizeGame("ludo-yatra", { phase: "over", finished: ["p3", "gone", "me"] }, players, 1)!;
  assert.deepEqual(ludo.rows.map((r) => [r.name, r.place, r.score]), [["P3", 1, null], ["Host", 2, null]]);
  const puno = summarizeGame("puno", { phase: "over", ranking: ["p2", "me", "p3"], counts: { p2: 0, me: 3, p3: 5 } }, players, 1)!;
  assert.deepEqual(puno.rows.map((r) => [r.name, r.place, r.score]), [["P2", 1, 0], ["Host", 2, 3], ["P3", 3, 5]]);
  for (const junk of [null, undefined, 3, "x", [], {}, { scores: null }, { scores: "x" }, { teams: 3, scores: {} }, { ranking: [] }, { finished: [] }]) assert.equal(summarizeGame("puno", junk, players, 1), null);
  for (const id of PLAYABLE_IDS) for (const junk of [null, undefined, 3, "x", [], {}]) assert.equal(isGameOver(id, junk), false);
  assert.equal(isGameOver("kaun-banega-champion", { phase: "over" }), false, "one hot seat ending is not the game ending");
  assert.equal(isGameOver("kaun-banega-champion", { phase: "final" }), true);
});

check("UT-2", "answer matching: case, punctuation, accents, Hindi script, short answers and numbers", () => {
  assert.ok(answerMatches("  SHOLAY!! ", ["Sholay"]));
  assert.ok(answerMatches("sholey", ["Sholay"]));
  assert.ok(answerMatches("lion king", ["The Lion King"]));
  assert.ok(answerMatches("Spiderman", ["Spider-Man", "Spiderman"]));
  assert.ok(answerMatches("Café", ["Cafe"]));
  assert.ok(answerMatches("पानी", ["पानी"]) && !answerMatches("पानी", ["Paani"]));
  assert.ok(answerMatches("pk", ["PK"]) && !answerMatches("pg", ["PK"]), "short answers must be exact");
  assert.ok(answerMatches("83", ["83", "Eighty Three"]) && !answerMatches("84", ["83"]));
  assert.ok(answerMatches("3 idiots", ["3 Idiots"]));
  for (const empty of ["", "   ", "!!!", "🙂", "the", "A"]) assert.ok(!answerMatches(empty, ["Sholay", "The", ""]), JSON.stringify(empty));
  assert.ok(!answerMatches("x".repeat(5000), ["Sholay"]));
  assert.equal(normalize("  Mughal-e-Azam  "), "mughal e azam");
});

console.log(results.join("\n"));
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
