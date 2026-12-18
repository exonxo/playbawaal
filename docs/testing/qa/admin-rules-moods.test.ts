// Admin content rules with Spin the Bottle mood scopes ("Bacche only", "Bacche + Parivaar", …), the
// clash finder for the Adults deck, and the "Limit to Bacche + Parivaar" admin action end to end
// (session, origin, audit first, then the write) against a stub of the database's REST API.
// Run from the repo root:  npx -y tsx docs/testing/qa/admin-rules-moods.test.ts
import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { BOTTLE_PROMPTS } from "../../../src/content/spin-bottle";
import { applyRules, compileAll, countBlocked, inScope, matchRule, MOOD_SCOPES, ruleClashes, ruleGuidance, SCOPE_LABEL, type ContentRule } from "../../../src/lib/suggest/rules-core";
import { RULE_SCOPES } from "../../../src/lib/admin/engine";
import { ACTIONS } from "../../../src/lib/admin/audit";
import { hashPassword, randomSecretBase32 } from "../../../src/lib/admin/crypto";
import { COOKIE, newSessionToken } from "../../../src/lib/admin/session";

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

let nextId = 1;
const rule = (r: Partial<ContentRule>): ContentRule => ({ id: nextId++, rule_type: "block", match_type: "word", pattern: "x", scope: "all", active: true, ...r });
const KINDS = ["bottle-prompts", "emoji-puzzle", "chor-kaun-topic", "kbc-question", "dare"];
const MOODS = ["kids", "family", "adults", undefined];

(async () => {
  await check("RS-1", "mood scopes match only Spin the Bottle, and only their moods", () => {
    const want: Record<string, string[]> = { "mood-kids": ["kids"], "mood-family": ["family"], "mood-adults": ["adults"], "family-safe": ["kids", "family"] };
    for (const scope of MOOD_SCOPES) {
      const r = rule({ scope });
      for (const kind of KINDS)
        for (const mood of MOODS) {
          const expected = kind === "bottle-prompts" && (mood === undefined || want[scope].includes(mood));
          assert.equal(inScope(r, kind, mood), expected, `${scope} / ${kind} / ${mood}`);
        }
    }
    // The old mood names count as adults.
    assert.ok(inScope(rule({ scope: "mood-adults" }), "bottle-prompts", "college"));
    assert.ok(!inScope(rule({ scope: "family-safe" }), "bottle-prompts", "office"));
    assert.deepEqual(MOOD_SCOPES.map((s) => SCOPE_LABEL[s]), ["Bacche only", "Parivaar only", "Adults only", "Bacche + Parivaar"]);
  });

  await check("RS-2", "old rows ('all' or one kind) behave exactly as before, whatever the mood", () => {
    for (const kind of KINDS)
      for (const mood of MOODS) {
        assert.ok(inScope(rule({ scope: "all" }), kind, mood));
        assert.equal(inScope(rule({ scope: "bottle-prompts" }), kind, mood), kind === "bottle-prompts");
        assert.equal(inScope(rule({ scope: "dare" }), kind, mood), kind === "dare");
        assert.ok(!inScope(rule({ scope: "all", active: false }), kind, mood));
      }
    // The old two-argument calls still work.
    const c = compileAll([rule({ pattern: "cricket" })], "dare");
    assert.ok(matchRule("Talk about cricket", c));
    assert.ok(matchRule("Talk about cricket", compileAll([rule({ pattern: "cricket", scope: "dare" })], "dare", "adults")), "mood is ignored for other kinds");
  });

  await check("RS-3", "a 'kiss' block limited to Bacche + Parivaar drops it for kids/family, not adults", () => {
    const rules = [rule({ pattern: "kiss", scope: "family-safe" })];
    const batch = () => ({ truths: ["Rate your own kissing out of 10?", "Describe your first kiss in three words.", "What's your go-to snack?"], dares: ["Hop like a frog for 10 seconds."], social: [] });
    // Whole-word "kiss": "kissing" is a different word, "first kiss" isn't.
    const kids = applyRules("bottle-prompts", batch(), rules, undefined, "kids") as { truths: string[] };
    const family = applyRules("bottle-prompts", batch(), rules, undefined, "family") as { truths: string[] };
    const adults = applyRules("bottle-prompts", batch(), rules, undefined, "adults") as { truths: string[] };
    assert.equal(kids.truths.length, 2);
    assert.equal(family.truths.length, 2);
    assert.equal(adults.truths.length, 3);
    // An old rule on everything still drops it for adults too.
    const all = applyRules("bottle-prompts", batch(), [rule({ pattern: "kiss" })], undefined, "adults") as { truths: string[] };
    assert.equal(all.truths.length, 2);
    // Other kinds never see mood-scoped rules.
    assert.deepEqual(applyRules("dare", { text: "Blow a kiss to the camera" }, rules), { text: "Blow a kiss to the camera" });
    // Guidance to the AI follows the same scope.
    assert.match(ruleGuidance("bottle-prompts", rules, "family"), /kiss/);
    assert.equal(ruleGuidance("bottle-prompts", rules, "adults"), "");
    // An allow rule limited to adults is an exception only there.
    const withAllow = [rule({ pattern: "kiss" }), rule({ rule_type: "allow", pattern: "first kiss", scope: "mood-adults" })];
    assert.equal(matchRule("Describe your first kiss", compileAll(withAllow, "bottle-prompts", "adults")), null);
    assert.ok(matchRule("Describe your first kiss", compileAll(withAllow, "bottle-prompts", "family")));
  });

  await check("RS-4", "the game paths pass the mood: AI chain and library", () => {
    const chain = readFileSync("src/lib/suggest/chain.ts", "utf8");
    assert.match(chain, /ruleGuidance\(kind, rules, mood\)/);
    assert.match(chain, /applyRules\(kind, v, rules, undefined, mood\)/);
    const lib = readFileSync("src/lib/suggest/library.ts", "utf8");
    assert.match(lib, /applyRules\(kind, shaped, await loadRules\(\), undefined, kind === "bottle-prompts" \? toneOf\(context\) : undefined\)/);
  });

  await check("RS-5", "the clash finder lists the rules that block built-in Adults prompts", () => {
    const adults = BOTTLE_PROMPTS.adults.map((p) => p.text);
    const kiss = rule({ pattern: "kiss" });
    const drinkTopic = rule({ rule_type: "topic", pattern: "drink", scope: "bottle-prompts" });
    const kissFamily = rule({ pattern: "kiss", scope: "family-safe" });
    const paused = rule({ pattern: "crush", active: false });
    const otherKind = rule({ pattern: "crush", scope: "emoji-puzzle" });
    const unused = rule({ pattern: "zebra" });
    const allowFirst = rule({ rule_type: "allow", pattern: "first kiss" });
    const rules = [kiss, drinkTopic, kissFamily, paused, otherKind, unused];
    const clashes = ruleClashes(rules, adults);
    assert.deepEqual(clashes.map((c) => c.rule.id).sort(), [kiss.id, drinkTopic.id].sort());
    for (const c of clashes) {
      const re = new RegExp(`\\b${c.rule.pattern}\\b`, "i");
      assert.equal(c.count, adults.filter((t) => re.test(t)).length, c.rule.pattern);
      assert.equal(c.examples.length, Math.min(2, c.count));
      assert.ok(c.examples.every((e) => re.test(e)));
    }
    // An allow rule reduces the count.
    const before = ruleClashes([kiss], adults)[0].count;
    const after = ruleClashes([kiss, allowFirst], adults)[0]?.count ?? 0;
    assert.ok(after < before, `${before} → ${after}`);
    // Total blocked counts each prompt once.
    assert.ok(countBlocked(rules, adults) <= clashes.reduce((n, c) => n + c.count, 0));
    assert.equal(countBlocked([kissFamily, paused, otherKind, unused], adults), 0);
  });

  await check("RS-6", "the admin action list and scopes include the new values", () => {
    assert.ok((ACTIONS as readonly string[]).includes("rule.set_scope"));
    for (const s of ["all", "bottle-prompts", ...MOOD_SCOPES]) assert.ok((RULE_SCOPES as readonly string[]).includes(s), s);
    for (const s of RULE_SCOPES) assert.match(s, /^(all|[a-z0-9-]{1,40})$/, "fits the 0014 scope check, so no migration");
  });

  await check("RS-7", "'Limit to Bacche + Parivaar' goes through the admin action: session, origin, audit, then the write", async () => {
    // A stub of the database's REST API that records every request.
    const seen: { method: string; path: string; body: string }[] = [];
    let auditFails = false;
    const read = (req: IncomingMessage) => new Promise<string>((res) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => res(b));
    });
    const server = createServer(async (req, res) => {
      const body = await read(req);
      const path = (req.url ?? "").split("?")[0];
      seen.push({ method: req.method ?? "", path: req.url ?? "", body });
      res.setHeader("content-type", "application/json");
      if (path.endsWith("/admin_audit")) {
        res.statusCode = auditFails ? 500 : 201;
        return res.end(auditFails ? JSON.stringify({ message: "down" }) : "");
      }
      if (path.endsWith("/content_rules") && req.method === "PATCH") {
        res.statusCode = 200;
        return res.end(JSON.stringify([{ id: 7 }]));
      }
      res.statusCode = 200;
      res.end("[]");
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as AddressInfo).port;
    const saved = { ...process.env };
    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${port}`;
      process.env.SUPABASE_SERVICE_ROLE_KEY = "test-not-a-real-key";
      process.env.ADMIN_PATH = randomSecretBase32(24).toLowerCase();
      process.env.ADMIN_USERNAME = "owner";
      process.env.ADMIN_PASSWORD_HASH = await hashPassword("correct horse battery");
      process.env.ADMIN_TOTP_SECRET = randomSecretBase32();
      process.env.ADMIN_SESSION_SECRET = "s".repeat(40);
      const { adminConfig } = await import("../../../src/lib/admin/config");
      const cfg = adminConfig();
      assert.ok(cfg, "admin config");
      const { POST } = await import("../../../src/app/admin-internal/api/action/route");
      const token = newSessionToken(cfg!);
      const call = (body: unknown, headers: Record<string, string>) =>
        POST(new Request("http://admin.test/x/api/action", { method: "POST", headers: { "content-type": "application/json", host: "admin.test", ...headers }, body: JSON.stringify(body) }));
      const good = { origin: "http://admin.test", cookie: `${COOKIE}=${token}` };
      const action = { action: "rule.set_scope", id: 7, scope: "family-safe" };

      assert.equal((await call(action, { origin: "http://admin.test" })).status, 401, "no session");
      assert.equal((await call(action, { ...good, origin: "http://evil.test" })).status, 403, "other site");
      seen.length = 0;
      const bad = await call({ ...action, scope: "everyone-but-adults" }, good);
      assert.equal(bad.status, 400);
      assert.equal(((await bad.json()) as { error: string }).error, "bad_scope");
      assert.ok(!seen.some((r) => r.path.includes("content_rules")), "bad scope writes nothing");

      seen.length = 0;
      const r = await call(action, good);
      assert.equal(r.status, 200);
      assert.deepEqual(await r.json(), { ok: true, id: 7, scope: "family-safe" });
      const audit = seen.findIndex((x) => x.path.includes("/admin_audit"));
      const write = seen.findIndex((x) => x.method === "PATCH" && x.path.includes("/content_rules"));
      assert.ok(audit >= 0 && write > audit, "audit is written before the rule changes");
      assert.match(seen[audit].body, /"action":"rule.set_scope"/);
      assert.match(seen[audit].body, /"target":"rule:7"/);
      assert.match(seen[write].path, /id=eq\.7/);
      assert.match(seen[write].body, /"scope":"family-safe"/);

      // If the audit can't be written, nothing changes.
      auditFails = true;
      seen.length = 0;
      const down = await call(action, good);
      assert.equal(down.status, 503);
      assert.ok(!seen.some((x) => x.method === "PATCH"), "no write without an audit entry");
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
      Object.assign(process.env, saved);
      server.close();
    }
  });

  console.log(results.join("\n"));
  console.log(`\n${passed} passed, ${results.length - passed} failed`);
  process.exit(results.length === passed ? 0 : 1);
})();
