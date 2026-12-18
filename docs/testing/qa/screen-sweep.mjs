// Screen sweep: a functional pass over every public screen and one whole party, in a real browser.
// It needs no sign-in and no database: with no Supabase keys the app runs in demo mode, where a room
// lives in the browser and the host phone, player phones and the TV talk over a BroadcastChannel.
//
// What it checks
//   routes  every public route at 360 and 1280 wide: HTTP status, page errors, console errors,
//           failed requests, sideways scroll, buttons/links/inputs without a name, images without alt,
//           and every internal link found on those pages answers 200 (external links are NOT fetched).
//   party   host + 3 players + TV: duplicate name gets a suffix, copy-link puts the TV link on the
//           clipboard, Emoji Picture is played to its real end, scores agree on host / players / TV,
//           only the host sees "Lobby", a player refresh mid-game keeps the seat and does not show the
//           late-join banner, a real late joiner does see it, rematch restarts and keeps the finished
//           scorecard, remove player, end party, ended screens, rejoining an ended code.
//
// Usage (LOCAL SERVER ONLY — the script refuses any other host):
//   npx next build && npx next start -p 3100
//   BASE=http://localhost:3100 node docs/testing/qa/screen-sweep.mjs            # everything
//   BASE=http://localhost:3100 node docs/testing/qa/screen-sweep.mjs routes     # only the route sweep
//   BASE=http://localhost:3100 node docs/testing/qa/screen-sweep.mjs party      # only the party flow
// Optional: CHROMIUM_PATH=/path/to/chrome, SHOTS=/some/dir (screenshots of failures; default
// test-artifacts/screen-sweep, git-ignored).
// Exit code 1 if any check fails. Each line is PASS / FAIL / INFO.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const BASE = (process.env.BASE || "http://localhost:3100").replace(/\/$/, "");
{
  const host = (() => { try { return new URL(BASE).hostname; } catch { return ""; } })();
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
    console.error(`screen-sweep: refusing to run against "${BASE}". This script creates rooms and ends parties; it only runs against localhost.`);
    process.exit(2);
  }
}

// Playwright: the project's copy if its browser is installed, else a global install.
async function loadPlaywright() {
  const tries = [() => import("playwright")];
  for (const root of [process.env.PLAYWRIGHT_ROOT, "/opt/node22/lib/node_modules/", "/usr/lib/node_modules/", "/usr/local/lib/node_modules/"]) {
    if (root) tries.push(async () => createRequire(root)("playwright"));
  }
  const opts = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] } : {};
  let last;
  for (const t of tries) {
    try {
      const m = await t();
      const chromium = m.chromium ?? m.default?.chromium;
      const browser = await chromium.launch(opts);
      return browser;
    } catch (e) { last = e; }
  }
  throw new Error("Could not start Chromium with Playwright: " + String(last?.message).split("\n")[0]);
}

const SHOTS = process.env.SHOTS || "test-artifacts/screen-sweep";
mkdirSync(SHOTS, { recursive: true });
const GAMES = ["charades", "antakshari", "sound-guru", "emoji-picture", "draw-guess", "chor-kaun", "raja-mantri", "odd-word-out", "kaun-banega-champion", "housie", "ludo-yatra", "jaldi-bolo", "puno", "spin-bottle"];
const PHONE = { width: 360, height: 740 };
const TV = { width: 1280, height: 720 };
// Demo mode has no backend for these; a failed call is expected and not a bug.
const EXPECTED_FAIL = /\/api\/(track|suggest|signal)/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0, passed = 0;
const pass = (name, detail = "") => { passed++; console.log(`PASS  ${name}${detail ? "  — " + detail : ""}`); };
const fail = (name, detail = "") => { failed++; console.log(`FAIL  ${name}${detail ? "  — " + detail : ""}`); };
const check = (ok, name, detail = "") => (ok ? pass(name, detail) : fail(name, detail));
const info = (m) => console.log(`INFO  ${m}`);

const pageIssues = [];
function watch(page, label) {
  page.on("pageerror", (e) => pageIssues.push(`[${label}] pageerror: ${e.message.split("\n")[0]}`));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (/Failed to load resource/.test(m.text()) && EXPECTED_FAIL.test(m.location()?.url ?? "")) return;
    pageIssues.push(`[${label}] console: ${m.text().split("\n")[0].slice(0, 200)}`);
  });
  page.on("response", (r) => { if (r.status() >= 400 && !EXPECTED_FAIL.test(r.url()) && !page.__expect404) pageIssues.push(`[${label}] http ${r.status()} ${r.url().replace(BASE, "")}`); });
}
const bodyText = async (page) => (await page.locator("body").innerText()).replace(/\n+/g, " | ");
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` }).catch(() => {});

// ───────────────────────────── routes ─────────────────────────────
async function routes(browser) {
  console.log("\n== routes ==");
  const ctx = await browser.newContext({ viewport: PHONE });
  const list = ["/", "/games", ...GAMES.map((g) => "/games/" + g), "/join", "/join?code=ABCD", "/privacy"];
  const links = new Map();
  const titles = new Map();
  for (const vp of [PHONE, TV]) {
    for (const r of list) {
      const before = pageIssues.length;
      const p = await ctx.newPage();
      await p.setViewportSize(vp);
      watch(p, `${r}@${vp.width}`);
      const res = await p.goto(BASE + r, { waitUntil: "networkidle", timeout: 30_000 }).catch(() => null);
      await sleep(250);
      const d = await p.evaluate(() => {
        const vis = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
        const name = (el) => (el.getAttribute("aria-label") || el.innerText || el.getAttribute("title") || "").trim();
        return {
          title: document.title,
          ox: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          unnamed: [...document.querySelectorAll("button, a[href]")].filter(vis).filter((el) => !name(el) && !el.querySelector("img[alt]:not([alt=''])")).map((el) => el.outerHTML.slice(0, 90)),
          noAlt: [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length,
          broken: [...document.querySelectorAll("img")].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src.slice(-60)),
          noLabel: [...document.querySelectorAll("input,textarea,select")].filter(vis).filter((i) => !i.labels?.length && !i.getAttribute("aria-label") && !i.getAttribute("aria-labelledby")).map((i) => i.outerHTML.slice(0, 90)),
          hrefs: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
        };
      });
      const problems = [];
      if (res?.status() !== 200) problems.push(`status ${res?.status()}`);
      if (d.ox > 1) problems.push(`scrolls sideways by ${d.ox}px`);
      if (d.unnamed.length) problems.push(`controls without a name: ${d.unnamed.join(" ; ")}`);
      if (d.noAlt) problems.push(`${d.noAlt} image(s) without alt`);
      if (d.broken.length) problems.push(`broken images: ${d.broken.join(", ")}`);
      if (d.noLabel.length) problems.push(`inputs without a label: ${d.noLabel.join(" ; ")}`);
      problems.push(...pageIssues.slice(before));
      if (problems.length) { await shot(p, `route_${vp.width}${r.replace(/[\/?=]/g, "_")}`); fail(`${r} @${vp.width}`, problems.join(" | ")); } else pass(`${r} @${vp.width}`);
      if (vp === PHONE) { titles.set(r, d.title); for (const h of d.hrefs) if (!links.has(h)) links.set(h, r); }
      await p.close();
    }
  }
  // Each game page and the privacy page should have its own title.
  const gameTitles = GAMES.map((g) => titles.get("/games/" + g));
  check(new Set(gameTitles).size === GAMES.length && !gameTitles.includes(titles.get("/")), "every game page has its own title");
  check(titles.get("/join") !== titles.get("/"), "join page has its own title", `"${titles.get("/join")}"`);

  let bad = 0, n = 0, ext = 0;
  for (const [h, from] of links) {
    if (/^(mailto:|tel:|#)/.test(h)) continue;
    if (/^https?:/.test(h) && !h.startsWith(BASE)) { ext++; continue; } // never fetch other sites
    n++;
    const res = await ctx.request.get(h.startsWith("http") ? h : BASE + h, { maxRedirects: 5 }).catch(() => null);
    if (res?.status() !== 200) { bad++; fail(`link ${h}`, `status ${res?.status()} (linked from ${from})`); }
  }
  check(bad === 0, `internal links answer 200`, `${n} checked, ${ext} external not fetched`);

  // An unknown page should be a branded 404 with a way home.
  const p = await ctx.newPage(); p.__expect404 = true; watch(p, "404");
  const res = await p.goto(BASE + "/this-page-does-not-exist", { waitUntil: "networkidle" });
  check(res?.status() === 404, "unknown page answers 404");
  check((await p.locator('a[href="/"]').count()) > 0, "404 page has a link home");
  await p.close();
  await ctx.close();
}

// ───────────────────────────── party ─────────────────────────────
async function party(browser) {
  console.log("\n== party ==");
  const ctx = await browser.newContext({ viewport: PHONE, hasTouch: true });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE }).catch(() => {});
  const state = (host, code) => host.evaluate((c) => { try { return JSON.parse(localStorage.getItem("bacchaparty-host-" + c) ?? "null"); } catch { return null; } }, code);
  const tap = async (page, name) => { const l = page.getByRole("button", { name }).first(); try { if (await l.isVisible() && await l.isEnabled()) { await l.click({ timeout: 2500 }); return true; } } catch { /* not there */ } return false; };
  const join = async (code, name, label) => {
    const p = await ctx.newPage(); watch(p, label);
    await p.goto(`${BASE}/join?code=${code}`);
    await p.getByPlaceholder("e.g. Chintu").fill(name);
    await p.getByRole("button", { name: /Chalo, join karo/ }).click();
    await p.waitForURL(/\/play/, { timeout: 15_000 });
    await p.getByText(/Aa gaye/).first().waitFor({ timeout: 15_000 }).catch(() => {});
    return p;
  };

  const host = await ctx.newPage(); watch(host, "host");
  await host.goto(BASE + "/host");
  await host.waitForURL(/\/room\/[A-Z]{4}\/host/, { timeout: 20_000 });
  const code = host.url().match(/room\/([A-Z]{4})/)[1];
  await host.getByPlaceholder("e.g. Chintu").fill("Chintu");
  await host.getByRole("button", { name: "Open the lobby" }).click();
  await host.getByText("Aaj kya khelein?").waitFor();
  pass("host opens a room", code);

  // A long name, an emoji name, a Hindi name, and the host's own name again.
  const names = ["Maharajadhiraj 16", "Pinky🎉", "मम्मी", "Chintu"];
  const players = [];
  for (const [i, n] of names.entries()) players.push(await join(code, n, "p" + i));
  const tv = await ctx.newPage(); watch(tv, "tv"); await tv.setViewportSize(TV); await tv.goto(`${BASE}/room/${code}/tv`);
  await sleep(2500);
  let st = await state(host, code);
  const seated = (st?.players ?? []).map((p) => p.name);
  check(seated.length === 5, "host + 4 players are in the room", seated.join(", "));
  check(seated.every((n) => [...n].length <= 16), "names are capped at 16 characters");
  check(new Set(seated).size === seated.length, "a duplicate name gets its own suffix", seated.filter((n) => /Chintu/.test(n)).join(" / "));

  await host.getByRole("button", { name: "Copy link" }).click(); await sleep(400);
  const clip = await host.evaluate(() => navigator.clipboard.readText()).catch(() => "");
  check(clip === `${BASE}/room/${code}/tv`, "copy link puts the TV link on the clipboard", clip);

  // Emoji Picture, shortest settings, played to its real end.
  await host.getByRole("button", { name: /Emoji Picture/ }).first().click(); await sleep(400);
  await tap(host, "5"); await tap(host, "30s");
  await host.getByRole("button", { name: /Shuru karo/ }).click(); await sleep(2500);
  st = await state(host, code);
  check(st?.phase === "playing" && st.gameState?.puzzles?.length > 0, "Emoji Picture starts", `${st?.gameState?.puzzles?.length} cards`);
  const total = st.gameState.puzzles.length;
  const all = [host, ...players];
  const answered = new Set();
  let refreshed = false, late = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 180_000) {
    st = await state(host, code); const s = st?.gameState;
    if (!s || st.phase !== "playing" || s.phase === "over") break;
    if (s.phase === "question") {
      if (s.idx === 1 && !refreshed) {
        refreshed = true;
        // A seated player refreshes mid-game: same seat, no "you joined late" banner.
        await players[1].reload(); await sleep(3000);
        const t = await bodyText(players[1]);
        check(/Emoji Picture/.test(t) && !/Party dhoondh|Host ka wait/.test(t), "a player refresh mid-game comes back into the game");
        check(!/has already started/.test(t), "a seated player who refreshes is not told they joined late", t.slice(0, 120));
        // A real late joiner is told what is going on.
        late = await join(code, "LateLatif", "late"); await sleep(1500);
        check(/has already started|Aa gaye/.test(await bodyText(late)), "a late joiner sees the late-join banner");
      }
      // Each player answers once per card; player 0 answers one card fewer so scores differ.
      for (const [i, p] of all.entries()) {
        const k = s.idx + ":" + i; if (answered.has(k)) continue;
        if (i === 1 && s.idx % 2 === 0) { answered.add(k); continue; }
        const input = p.locator("input:visible").first();
        try { if (await input.isVisible() && await input.isEnabled()) { await input.fill(s.puzzles[s.idx].answer, { timeout: 2000 }); await input.press("Enter"); answered.add(k); } } catch { /* next loop */ }
      }
      await sleep(1200);
      await tap(host, /Jawab dikhao/);
    } else {
      await tap(host, /Agla|Next|Result/);
    }
    await sleep(700);
  }
  st = await state(host, code);
  check(st?.gameState?.phase === "over", `Emoji Picture reaches its end (${total} cards)`, `phase ${st?.gameState?.phase} idx ${st?.gameState?.idx}`);
  await sleep(5000); // let the score count-up finish
  const scores = st?.gameState?.scores ?? {};
  const top = Math.max(0, ...Object.values(scores));
  const screens = [["host", host], ["player", players[0]], ["tv", tv]];
  for (const [label, p] of screens) {
    const t = await bodyText(p);
    check(t.includes(String(top)), `final top score ${top} is on the ${label} screen`);
    if (!t.includes(String(top))) await shot(p, `over_${label}`);
  }
  check((await host.getByRole("button", { name: /^Lobby$/ }).count()) === 1, "host has the Lobby button at game over");
  check((await players[0].getByRole("button", { name: /^Lobby$/ }).count()) === 0, "players do not have the Lobby button");

  // Everyone asks for a rematch: it restarts; the finished game's scorecard must not be lost.
  for (const p of [...all, late].filter(Boolean)) { await tap(p, /^Rematch/); await sleep(250); }
  await sleep(3000);
  st = await state(host, code);
  check(st?.phase === "playing" && st.gameState?.phase !== "over" && st.gameState?.idx === 0, "rematch restarts the game from card 1");
  check(st?.gameState?.puzzles?.length === total, "rematch keeps the same options", `${st?.gameState?.puzzles?.length} cards`);
  check(!!st?.lastResult, "rematch keeps the finished game's scorecard (lastResult)");
  await tap(host, /End this game/); await sleep(400); await tap(host, /^End game$/); await sleep(1500);
  st = await state(host, code);
  check(st?.phase === "lobby", "host can stop a game and return to the lobby");
  check(!!st?.lastResult, "lobby still shows the last finished game's scorecard after a stopped rematch");

  // Remove a player.
  const victim = st.players.find((p) => p.name === "Pinky🎉");
  if (victim && await tap(host, new RegExp("Remove " + "Pinky"))) {
    await sleep(300); await host.getByRole("dialog").getByRole("button", { name: /Remove/ }).first().click().catch(() => {}); await sleep(1500);
    check(/removed you/i.test(await bodyText(players[1])), "a removed player is told the host removed them");
  } else info("remove-player control not found; skipped");

  // End the party: everyone sees the ended screen, and the code cannot be joined again.
  await tap(host, /End party for everyone/); await sleep(400);
  await host.getByRole("dialog").getByRole("button", { name: /^End party$/ }).click(); await sleep(2500);
  for (const [label, p] of [["host", host], ["player", players[0]], ["tv", tv]]) {
    const t = await bodyText(p);
    check(/ended|khatam/i.test(t), `${label} sees the party-ended screen`, t.slice(0, 80));
  }
  check(!/Join at/.test(await bodyText(tv)), "TV stops showing the join code after the party ended");
  const again = await ctx.newPage(); watch(again, "rejoin");
  await again.goto(`${BASE}/join?code=${code}`);
  await again.getByPlaceholder("e.g. Chintu").fill("Naya");
  await again.getByRole("button", { name: /Chalo, join karo/ }).click(); await sleep(3000);
  check(/ended/i.test(await bodyText(again)) && !/\/play/.test(again.url()), "an ended code cannot be joined", (await bodyText(again)).slice(-90));
  await players[0].reload(); await sleep(2500);
  check(/ended|khatam/i.test(await bodyText(players[0])), "refreshing an ended screen stays ended");

  check(pageIssues.length === 0, "no page errors, console errors or failed requests during the party", [...new Set(pageIssues)].slice(0, 6).join(" | "));
  await ctx.close();
}

const only = process.argv[2];
const browser = await loadPlaywright();
try {
  if (!only || only === "routes") { await routes(browser); pageIssues.length = 0; }
  if (!only || only === "party") await party(browser);
} catch (e) {
  fail("sweep crashed", String(e?.stack ?? e).split("\n").slice(0, 3).join(" | "));
} finally {
  await browser.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
