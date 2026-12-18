// Spin the Bottle moods after the merge: College Gang + Office Party became one "Adults (18+)" mood.
// Checks the three moods, the merged deck, old mood names everywhere a mood is read, the strictness
// settings, social-dare limits and an old saved game. No database, no AI. Run from the repo root:
//   npx -y tsx docs/testing/qa/moods.test.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BOTTLE_PROMPTS, BOTTLE_TONES, TONE_INFO, isBottleTone, normalizeTone, toneCategories } from "../../../src/content/spin-bottle";
import { breaksBottleRules, buildBottlePrompt, fallbackBottleBatch } from "../../../src/lib/suggest/bottle";
import { dropNearDuplicates } from "../../../src/lib/suggest/dedupe";
import { itemsFrom, normText, pickPlan } from "../../../src/lib/suggest/library";
import { cleanPolicy, MOOD_ALLOWS, offFor } from "../../../src/lib/suggest/policy-core";
import { signalCategory } from "../../../src/lib/suggest/signals";
import { bottleToneForWeek } from "../../../src/lib/suggest/topup";
import { initState, privateView, publicView, reduce, tick, SPIN_MS, type State } from "../../../src/games/spin-bottle/logic";
import { HOST_ID, type GameAction, type Player } from "../../../src/lib/types";

let passed = 0;
const results: string[] = [];
async function check(id: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed++;
    results.push(`PASS ${id} ${name}`);
  } catch (e) {
    results.push(`FAIL ${id} ${name}\n     ${(e as Error).message.split("\n")[0]}`);
  }
}

const players = ["a", "b", "c", "d"].map((id) => ({ id, name: id, avatar: "cat", connected: true }) as unknown as Player);
const act = (type: string, playerId: string, payload?: unknown) => ({ type, playerId, payload }) as GameAction;

/** Spins and picks until a card is on screen. */
function toCard(s: State, kind: "truth" | "dare", now: number): State {
  s = reduce(s, act("spin", HOST_ID), players, now);
  s = tick(s, now + SPIN_MS);
  return reduce(s, act("pick", s.turn.target!, kind), players, now + SPIN_MS);
}

/** A seeded Math.random, so the social-dare odds are the same every run. */
function seed(n: number) {
  let x = n >>> 0 || 1;
  Math.random = () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 2 ** 32;
  };
}

(async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;

  await check("MOOD-1", "three moods: kids, family, adults (18+)", () => {
    assert.deepEqual([...BOTTLE_TONES], ["kids", "family", "adults"]);
    assert.equal(TONE_INFO.adults.label, "Adults (18+)");
    assert.equal(TONE_INFO.adults.emoji, "🔥");
    assert.ok(TONE_INFO.adults.adult && !TONE_INFO.kids.adult && !TONE_INFO.family.adult);
    assert.deepEqual(MOOD_ALLOWS.adults, ["phone", "social", "dating", "picks", "physical", "roast"]);
  });

  await check("MOOD-2", "the adults deck: 90-110 prompts, every one passes the adults rules, no near-duplicates", () => {
    const deck = BOTTLE_PROMPTS.adults;
    assert.ok(deck.length >= 90 && deck.length <= 110, `${deck.length} prompts`);
    const bad = deck.filter((p) => breaksBottleRules(p.text, "adults", !!p.social));
    assert.equal(bad.length, 0, bad.map((b) => b.text).join(" | "));
    const { dropped } = dropNearDuplicates(deck, [], (p) => normText(p.text));
    assert.equal(dropped, 0);
    assert.equal(new Set(deck.map((p) => p.id)).size, deck.length, "ids are unique");
    const social = deck.filter((p) => p.social);
    assert.ok(social.length >= 4 && social.every((p) => p.kind === "dare"));
    assert.ok(!/\b(?:colleague|our team|the company)\b/i.test(deck.map((p) => p.text).join(" ")), "nothing that only works at an office party");
  });

  await check("MOOD-3", "adults rules: the always-banned stays banned; office-only bans are gone; no put-downs of a named person", () => {
    for (const t of [
      "Kiss the person on your left on the cheek",
      "Take two shots of anything you like right now",
      "Text your boss 'I quit' and show us",
      "Tell us your exact salary, no rounding",
      "Who is your crush in this room? Be honest now",
      "Post a story saying you love Mondays",
    ])
      assert.ok(breaksBottleRules(t, "adults"), t);
    assert.ok(breaksBottleRules("Post a story tagging @everyone in your contacts", "adults", true));
    // New for adults (kept from Office Party): no negative remarks about a named person.
    for (const t of [
      "Who here is the most annoying person to sit next to?",
      "Who in this room would be the worst flatmate, and why?",
      "Name someone you can't stand and say why.",
      "Roast someone in the room for 20 seconds.",
      "Tell {player} what's boring about them.",
    ])
      assert.ok(breaksBottleRules(t, "adults"), t);
    // Allowed now that the mood isn't an office party only.
    for (const t of ["What's the worst date you've ever been on?", "What would make you quit a job on the spot? Hypothetically.", "Who here would survive longest in a meeting with no agenda?", "Roast yourself for 20 seconds. Nobody else is allowed to help."])
      assert.ok(!breaksBottleRules(t, "adults"), t);
    assert.ok(breaksBottleRules("What's the worst date you've ever been on?", "family"), "family still has no dating");
    assert.ok(!breaksBottleRules("Post a story: I'm the funniest person here, for 1 hour", "college" as never, true), "old mood names get the adults rules");
  });

  await check("MOOD-4", "old mood names normalise to adults; isBottleTone stays strict", () => {
    assert.equal(normalizeTone("college"), "adults");
    assert.equal(normalizeTone("office"), "adults");
    for (const t of BOTTLE_TONES) assert.equal(normalizeTone(t), t);
    for (const v of ["", "College", "toString", "__proto__", "nonsense", null, undefined, 3, {}]) assert.equal(normalizeTone(v), null, String(v));
    assert.ok(!isBottleTone("college") && !isBottleTone("office") && isBottleTone("adults"));
  });

  await check("MOOD-5", "content library: adults picks old college/office rows too; new rows save as adults", () => {
    for (const tone of ["adults", "college", "office"]) assert.deepEqual(pickPlan("bottle-prompts", { tone }).categories, ["adults", "college", "office"], tone);
    assert.deepEqual(pickPlan("bottle-prompts", { tone: "kids" }).categories, ["kids"]);
    assert.deepEqual(toneCategories("family"), ["family"]);
    for (const tone of ["college", "office", "adults"]) {
      const items = itemsFrom("bottle-prompts", { truths: ["Truth one is here?"], dares: ["Dare one is here."], social: [] }, { tone });
      assert.ok(items.length === 2 && items.every((i) => i.category === "adults"), tone);
    }
  });

  await check("MOOD-6", "strictness: adults is the strictest of saved college/office/adults settings", () => {
    const p = cleanPolicy({ college: { phone: false, roast: true }, office: { social: false, roast: true }, kids: { physical: false } });
    assert.deepEqual(Object.keys(p), ["kids", "adults"], "old keys are folded in, not kept");
    assert.deepEqual(offFor(p, "adults"), ["phone", "social"]);
    // A switch off anywhere stays off, whatever order the JSON has.
    assert.deepEqual(offFor(cleanPolicy({ adults: { dating: true }, office: { dating: false } }), "adults"), ["dating"]);
    assert.deepEqual(offFor(cleanPolicy({ office: { dating: false }, adults: { dating: true } }), "adults"), ["dating"]);
    assert.deepEqual(offFor(cleanPolicy({ adults: { picks: false } }), "adults"), ["picks"]);
    assert.deepEqual(offFor(cleanPolicy({ college: "nope", office: [false] }), "adults"), []);
    // What the admin's Save writes back: only the three moods.
    assert.deepEqual(cleanPolicy({ college: { phone: false } }), { adults: { phone: false } });
    assert.deepEqual(offFor(p, "college" as never), offFor(p, "adults"), "an old mood passed straight in reads as adults");
  });

  await check("MOOD-7", "player signals, /api/policy and /api/signal map old moods to adults", async () => {
    assert.equal(signalCategory("bottle-prompts", "college"), "adults");
    assert.equal(signalCategory("bottle-prompts", "office"), "adults");
    assert.equal(signalCategory("bottle-prompts", "kids"), "kids");
    assert.equal(signalCategory("emoji-puzzle", "office"), "office", "other games keep their own categories");
    const { GET } = await import("../../../src/app/api/policy/route");
    for (const tone of ["college", "office", "adults"]) {
      const r = await GET(new Request(`http://x/api/policy?tone=${tone}`));
      assert.equal(r.status, 200, tone);
      const body = (await r.json()) as { tone: string; off: string[] };
      assert.equal(body.tone, "adults");
      assert.deepEqual(body.off, []);
    }
    assert.equal((await GET(new Request("http://x/api/policy?tone=bogus"))).status, 400);
    // The suggest and signal routes need a signed-in host; check they read moods through normalizeTone.
    for (const f of ["src/app/api/suggest/route.ts", "src/app/api/signal/route.ts"]) {
      const src = readFileSync(f, "utf8");
      assert.match(src, /normalizeTone\(/, f);
      assert.doesNotMatch(src, /isBottleTone\(/, f);
    }
  });

  await check("MOOD-8", "weekly top-up rotates through the three moods", () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(bottleToneForWeek), ["kids", "family", "adults", "kids", "family", "adults"]);
  });

  await check("MOOD-9", "AI instructions: one adult brief, with social examples; fallback works", () => {
    const p = buildBottlePrompt("adults", []);
    assert.match(p, /Audience: Indian adult friends, 18 and up/);
    assert.match(p, /negative remarks about a named person/);
    assert.match(p, /"social": \["2 social dares"\]/);
    const fb = fallbackBottleBatch("adults");
    assert.equal(fb.truths.length, 12);
    assert.equal(fb.social.length, 2);
  });

  await check("MOOD-10", "social dares over 500+ turns: at most one per game, never for opted-out players, never on the flip side", () => {
    seed(42);
    let socials = 0;
    let turns = 0;
    for (let g = 0; g < 40; g++) {
      let s = reduce(initState("adults", players), act("social", "b", false), players, 0);
      let perGame = 0;
      for (let i = 0; i < 15; i++, turns++) {
        const now = (i + 1) * 10_000;
        s = toCard(s, "dare", now);
        const [front, back] = s.turn.card!;
        assert.ok(!back.social, "flip side is never social");
        if (front.social) {
          perGame++;
          assert.notEqual(s.turn.target, "b", "opted-out player got a social dare");
        }
        s = reduce(s, act(i % 3 ? "done" : "pass", HOST_ID), players, now + 4000);
      }
      assert.ok(perGame <= 1, `game ${g}: ${perGame} social dares`);
      assert.ok(perGame === 0 || s.socialUsed);
      socials += perGame;
    }
    assert.ok(turns >= 500, `${turns} turns`);
    assert.ok(socials > 0, "social dares still show up sometimes");
    // One very long game: still never more than one.
    let s = initState("adults", players);
    let n = 0;
    for (let i = 0; i < 300; i++) {
      s = toCard(s, "dare", i * 10_000);
      if (s.turn.card![0].social) n++;
      s = reduce(s, act("done", HOST_ID), players, i * 10_000 + 4000);
    }
    assert.ok(n <= 1, `${n} social dares in one long game`);
  });

  await check("MOOD-11", "a saved game with tone 'college' loads and plays as adults", () => {
    seed(7);
    // As saved in localStorage before the merge: a JSON round-trip of a game in the old mood.
    const fresh = initState("adults", players);
    const saved = JSON.parse(JSON.stringify({ ...fresh, tone: "college" })) as State;
    assert.equal(publicView(saved).tone, "adults");
    assert.equal(publicView(saved).adult, true);
    assert.deepEqual(privateView(saved, "a"), { noSocial: false });
    let s = toCard(saved, "truth", 1000);
    assert.equal(s.tone, "adults");
    assert.equal(s.phase, "card");
    // The host's strictness and AI refills come back tagged "adults" and are accepted.
    s = reduce(s, act("done", HOST_ID), players, 6000);
    s = reduce(s, act("policy", HOST_ID, { tone: "adults", off: ["phone"] }), players, 6100);
    assert.deepEqual(s.off, ["phone"]);
    const before = s.queue.dare.length;
    s = reduce(s, act("refill", HOST_ID, { tone: "adults", prompts: [{ kind: "dare", text: "Do a 20-second cooking show about instant noodles." }] }), players, 6200);
    assert.equal(s.queue.dare.length, before + 1);
    for (let i = 0; i < 20; i++) {
      s = toCard(s, i % 2 ? "dare" : "truth", 10_000 * (i + 1));
      assert.ok(s.turn.card && s.turn.card[0].text && s.turn.card[1].text);
      s = reduce(s, act("done", HOST_ID), players, 10_000 * (i + 1) + 4000);
    }
    // Saved lobby options with an old mood start an adults game.
    assert.equal(initState("office" as never, players).tone, "adults");
    assert.equal(tick({ ...fresh, tone: "office" } as unknown as State, 0).tone, "adults");
  });

  await check("MOOD-12", "the lobby mood picker shows three moods and reads an old saved option", async () => {
    // tsx compiles the app's JSX with the classic runtime, which needs a global React.
    (globalThis as { React?: unknown }).React = React;
    const mod = (await import("../../../src/games/spin-bottle/index")).default;
    const Form = mod.OptionsForm!;
    const html = renderToStaticMarkup(createElement(Form, { value: { tone: "college" as never }, onChange: () => {} }));
    assert.equal((html.match(/role="radio"/g) ?? []).length, 3);
    assert.match(html, /Adults \(18\+\)/);
    assert.doesNotMatch(html, /College Gang|Office Party/);
    assert.match(html, /aria-checked="true"[^>]*>.*?Adults/);
    assert.match(html, /Adults only\./);
  });

  console.log(results.join("\n"));
  console.log(`\n${passed} passed, ${results.length - passed} failed`);
  process.exit(results.length === passed ? 0 : 1);
})();
