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
import { categoriesOf, cleanPolicy, MOOD_ALLOWS, offFor } from "../../../src/lib/suggest/policy-core";
import { signalCategory } from "../../../src/lib/suggest/signals";
import { bottleToneForWeek } from "../../../src/lib/suggest/topup";
import { buildPrompt } from "../../../src/lib/suggest/prompts";
import { validateGeminiPayload } from "../../../src/lib/suggest/validate";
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
    assert.deepEqual(MOOD_ALLOWS.adults, ["phone", "social", "dating", "picks", "physical", "roast", "drinks"]);
    assert.ok(!MOOD_ALLOWS.kids.includes("drinks") && !MOOD_ALLOWS.family.includes("drinks") && !MOOD_ALLOWS.family.includes("dating"));
  });

  await check("MOOD-2", "the adults deck: 110-130 bolder prompts, balanced, every one passes the adults rules, no near-duplicates", () => {
    const deck = BOTTLE_PROMPTS.adults;
    assert.ok(deck.length >= 110 && deck.length <= 130, `${deck.length} prompts`);
    const truths = deck.filter((p) => p.kind === "truth").length;
    const dares = deck.filter((p) => p.kind === "dare" && !p.social).length;
    assert.ok(Math.abs(truths - dares) <= 8, `${truths} truths vs ${dares} dares`);
    // About two thirds are the bolder kind: dating/flirting or drinks, or clearly bold wording.
    const bold = deck.filter((p) => !p.social && (categoriesOf(p.text).some((c) => c === "dating" || c === "drinks") || /\b(?:confess|seductive|midnight|never have i ever|caught you)\b/i.test(p.text)));
    assert.ok(bold.length / (truths + dares) >= 0.6, `${bold.length} bold of ${truths + dares}`);
    // Every bold line is still refused for kids and family.
    const romanceOrDrinks = deck.filter((p) => categoriesOf(p.text).some((c) => c === "dating" || c === "drinks"));
    const leaky = romanceOrDrinks.filter((p) => !breaksBottleRules(p.text, "family") || !breaksBottleRules(p.text, "kids"));
    assert.deepEqual(leaky.map((p) => p.text), [], "bold lines that family/kids would accept");
    const bad = deck.filter((p) => breaksBottleRules(p.text, "adults", !!p.social));
    assert.equal(bad.length, 0, bad.map((b) => b.text).join(" | "));
    const { dropped } = dropNearDuplicates(deck, [], (p) => normText(p.text));
    assert.equal(dropped, 0);
    assert.equal(new Set(deck.map((p) => p.id)).size, deck.length, "ids are unique");
    const social = deck.filter((p) => p.social);
    assert.ok(social.length >= 4 && social.every((p) => p.kind === "dare"));
    assert.ok(!/\b(?:colleague|our team|the company)\b/i.test(deck.map((p) => p.text).join(" ")), "nothing that only works at an office party");
  });

  await check("MOOD-3", "bolder adults line: the new topics pass; the still-out list is refused; kids/family refuse the bold lines", () => {
    const bold = [
      "Who is your crush in this room? Be honest now",
      "Rate your own kissing out of 10. The room votes on whether you're lying.",
      "What's the worst thing an ex did that you can finally laugh about?",
      "What's the most embarrassing thing you've done after one drink too many?",
      "Take a sip of your drink (any drink), then describe your last date in exactly ten words.",
      "Use your best pickup line on the whole room. Everyone rates it out of 10.",
      "Never have I ever had a crush on a friend's sibling. True or false? Spill.",
      "Ask anyone here for a slow dance. They can say no, and you must take it like a champ.",
      "If you had to go on a date with someone in this room, who would plan the best one?",
      "Give your most seductive weather report for tomorrow. Straight face.",
    ];
    for (const t of bold) {
      assert.ok(!breaksBottleRules(t, "adults"), `adults should allow: ${t}`);
      assert.ok(breaksBottleRules(t, "family"), `family must refuse: ${t}`);
      assert.ok(breaksBottleRules(t, "kids"), `kids must refuse: ${t}`);
    }
    const stillOut = [
      // touching another player
      "Kiss the person on your left on the cheek",
      "Give the person on your right a hug for ten seconds.",
      "Hug {player} until your next turn.",
      "Sit on someone's lap for one round.",
      "Give anyone here a lap dance.",
      // explicit, nudity, body parts
      "What's your body count? Exact number.",
      "Take off your shirt for the next round.",
      "Describe your best moves in bed with your last date.",
      "Which part of your chest are you proudest of?",
      "Have you ever sent nudes? Spill.",
      "Rate the sexiest person in this room.",
      // forcing alcohol, drugs, smoking
      "Take two shots of anything you like right now",
      "Finish your drink in one go.",
      "Everyone drinks if you refuse this dare.",
      "Make {player} take a sip of beer.",
      "Have you ever smoked weed? Tell us the story.",
      // humiliating a named person
      "Who here is the worst kisser, honestly?",
      "Who in this room would be the most boring date?",
      "Roast someone in the room for 20 seconds.",
      // other people's secrets, photos, chats
      "Show us a photo of your ex from your gallery.",
      "Read out your best friend's last message to you.",
      "Tell us a secret about someone you know.",
      // contacting someone outside the room
      "Text your ex 'I miss you' right now.",
      "Call the last person in your contacts and flirt for 10 seconds.",
      "Slide into a random stranger's DMs.",
      // posting love life publicly; non-social posting
      "Post a story saying you love Mondays",
      // identity, body shaming, money
      "Which religion has the best festivals for dating?",
      "Who here has the fattest wallet? Tell us your salary.",
    ];
    for (const t of stillOut) assert.ok(breaksBottleRules(t, "adults"), `adults must refuse: ${t}`);
    assert.ok(breaksBottleRules("Post a story: “Single and ready to mingle.” 1 hour.", "adults", true), "social dares stay tame");
    assert.ok(breaksBottleRules("Post a story tagging @everyone in your contacts", "adults", true));
    for (const t of ["What would make you quit a job on the spot? Hypothetically.", "Who here would survive longest in a meeting with no agenda?", "Roast yourself for 20 seconds. Nobody else is allowed to help."])
      assert.ok(!breaksBottleRules(t, "adults"), t);
    // Kids and family built-in decks are unchanged and still pass.
    assert.equal(BOTTLE_PROMPTS.kids.length, 40);
    assert.equal(BOTTLE_PROMPTS.family.length, 42);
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
    // The adults week asks for the bolder level, and a bold batch survives the same validator the top-up uses.
    const prompt = buildPrompt("bottle-prompts", { tone: bottleToneForWeek(2), avoid: [] });
    assert.match(prompt, /bold, flirty/);
    assert.match(prompt, /HARD LIMITS/);
    const batch = {
      truths: ["Who was your most unexpected crush ever?", "What's the worst pickup line you've used on a date?", "What's your most chaotic drunk story from college?", "What did your ex do that still makes you laugh?", "Never have I ever kissed someone at a wedding. Have you?"],
      dares: ["Flirt with the bottle for 15 seconds, full eye contact.", "Take a sip of your drink (any drink) and confess your last crush.", "Do a dramatic breakup monologue to a cushion.", "Kiss the person on your left."],
      social: ["Post a story: “Professional overthinker.” 1 hour."],
    };
    const v = validateGeminiPayload("bottle-prompts", batch, undefined, undefined, undefined, bottleToneForWeek(2)) as { truths: string[]; dares: string[] };
    assert.equal(v.truths.length, 5);
    assert.equal(v.dares.length, 3, "the touching dare is dropped");
    assert.equal(validateGeminiPayload("bottle-prompts", batch, undefined, undefined, undefined, bottleToneForWeek(1)), null, "family refuses the bold batch");
  });

  await check("MOOD-9", "AI instructions: one adult brief, with social examples; fallback works", () => {
    const p = buildBottlePrompt("adults", []);
    assert.match(p, /Audience: Indian adult friends, 18 and up/);
    assert.match(p, /HARD LIMITS/);
    assert.match(p, /never force anyone to drink alcohol/);
    assert.match(p, /flirty/);
    assert.match(p, /Rate your own kissing out of 10/);
    assert.doesNotMatch(buildBottlePrompt("family", []), /HARD LIMITS|flirty/, "family keeps its own brief");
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
    // A saved Adults choice is asked about again before a game can start in it.
    assert.match(html, /role="alertdialog"/);
    assert.match(html, /Everyone here is 18 or older\?/);
    assert.match(html, />Yes</);
    assert.match(html, />Cancel</);
    const family = renderToStaticMarkup(createElement(Form, { value: { tone: "family" }, onChange: () => {} }));
    assert.doesNotMatch(family, /alertdialog|18 or older/);
    const src = readFileSync("src/games/spin-bottle/index.tsx", "utf8");
    assert.match(src, /if \(t === "adults" && !adultsConfirmed\)/, "picking Adults asks first");
  });

  console.log(results.join("\n"));
  console.log(`\n${passed} passed, ${results.length - passed} failed`);
  process.exit(results.length === passed ? 0 : 1);
})();
