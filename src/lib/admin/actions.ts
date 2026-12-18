import { screenEmojiPuzzles, validateGeminiPayload } from "../suggest/validate";
import { categoryForTheme, cleanTheme } from "../suggest/theme";
import { isMovieTheme, languagesForTheme, tmdbConfigured } from "../suggest/tmdb";
import { libraryTexts, movieChorTopic, movieItems, moviePuzzles, pickMovies } from "../suggest/movies";
import { normText, type LibraryItem } from "../suggest/library";
import { runTopup } from "../suggest/topup";
import { makeNewsQuestions, saveNews } from "../suggest/news";
import type { EmojiPuzzle } from "@/content/emoji-picture";
import type { Level } from "@/lib/types";
import { buildPrompt } from "../suggest/prompts";
import { runChain } from "../suggest/chain";
import { getServiceClient } from "../supabase/service";
import { AuditUnavailable, auditOrThrow, DESTRUCTIVE, type AdminAction } from "./audit";
import { consumeTotp } from "./totp-once";
import { insertPending } from "./bank";
import { isLibraryKind, itemsFrom, saveToLibrary, type LibraryKind } from "../suggest/library";
import { isBottleTone, type BottleTone } from "@/content/spin-bottle";
import type { BottleBatch } from "../suggest/bottle";
import { flagMap, invalidateFlags, knownFlags } from "./flags";
import * as engine from "./engine";

/**
 * The admin panel's write actions. Each handler: validates its input, checks the authenticator code
 * for destructive actions, writes the audit entry, and only then changes anything.
 */

export interface ActionContext {
  actor: string;
  ip: string;
  totpSecret: string;
}

export interface ActionResult {
  status: number;
  body: Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAN_FOREVER = "876000h"; // about 100 years: effectively a disable, reversible with user.enable

const fail = (status: number, error: string, extra: Record<string, unknown> = {}): ActionResult => ({ status, body: { ok: false, error, ...extra } });
const ok = (body: Record<string, unknown> = {}): ActionResult => ({ status: 200, body: { ok: true, ...body } });

function db() {
  const client = getServiceClient();
  if (!client) throw new Error("database_not_configured");
  return client;
}

export async function runAction(action: AdminAction, body: Record<string, unknown>, ctx: ActionContext): Promise<ActionResult> {
  try {
    if (DESTRUCTIVE.has(action) && !(await consumeTotp(String(body.totp ?? "").replace(/\s/g, ""), ctx.totpSecret, "stepup"))) {
      return fail(400, "totp_invalid");
    }
    switch (action) {
      case "flag.set":
        return await flagSet(body, ctx);
      case "content.generate":
        return await contentGenerate(body, ctx);
      case "content.review":
        return await contentReview(body, ctx);
      case "library.generate":
        return await libraryGenerate(body, ctx);
      case "library.topup":
        await auditOrThrow({ actor: ctx.actor, action: "library.topup", target: null, details: {}, ip: ctx.ip });
        return ok({ result: await runTopup("admin", 45_000) });
      case "library.set_active":
        return await librarySetActive(body, ctx);
      case "user.disable":
        return await userBan(body, ctx, BAN_FOREVER, "user.disable");
      case "user.enable":
        return await userBan(body, ctx, "none", "user.enable");
      case "user.delete":
        return await userDelete(body, ctx);
      case "rule.add":
        return await engine.ruleAdd(body, ctx);
      case "rule.set_active":
        return await engine.ruleSetActive(body, ctx);
      case "rule.set_scope":
        return await engine.ruleSetScope(body, ctx);
      case "rule.delete":
        return await engine.ruleDelete(body, ctx);
      case "policy.set":
        return await engine.policySet(body, ctx);
      case "report.resolve":
        return await engine.reportResolve(body, ctx);
      case "signal.restore":
        return await engine.signalRestore(body, ctx);
    }
  } catch (e) {
    if (e instanceof AuditUnavailable) return fail(503, "audit_unavailable");
    if ((e as Error).message === "database_not_configured") return fail(503, "database_not_configured");
    return fail(500, "action_failed");
  }
  return fail(400, "unknown_action");
}

async function flagSet(body: Record<string, unknown>, ctx: ActionContext): Promise<ActionResult> {
  const key = String(body.key ?? "");
  if (!knownFlags().includes(key)) return fail(400, "unknown_flag");
  if (typeof body.enabled !== "boolean") return fail(400, "enabled_required");
  const note = typeof body.note === "string" ? body.note.slice(0, 200) : null;
  await auditOrThrow({ actor: ctx.actor, action: "flag.set", target: key, details: { enabled: body.enabled, note }, ip: ctx.ip });
  const { error } = await db()
    .from("feature_flags")
    .upsert({ key, enabled: body.enabled, note, updated_at: new Date().toISOString(), updated_by: ctx.actor }, { onConflict: "key" });
  if (error) return fail(500, "flag_write_failed");
  invalidateFlags();
  return ok({ key, enabled: body.enabled });
}

async function contentGenerate(body: Record<string, unknown>, ctx: ActionContext): Promise<ActionResult> {
  const count = Math.min(10, Math.max(3, Math.round(Number(body.count) || 10)));
  const level = body.level === "kids" || body.level === "adults" ? body.level : "family";
  if (typeof body.theme !== "string" || !body.theme.trim()) return fail(400, "theme_required");
  const theme = cleanTheme(body.theme);
  if (!theme) return fail(400, "bad_theme");
  const flags = await flagMap();
  const allow = (name: string) => flags[`llm:${name}`] !== false;
  await auditOrThrow({ actor: ctx.actor, action: "content.generate", target: "emoji-picture", details: { count, level, theme }, ip: ctx.ip });

  if (isMovieTheme(theme) && tmdbConfigured()) {
    const movies = await pickMovies(languagesForTheme(theme), count, await libraryTexts("emoji-puzzle"), true);
    if (!movies.length) return fail(503, "tmdb_unavailable");
    const r = await moviePuzzles(movies, { allow, temperature: ADMIN_TEMPERATURE, deadline: Date.now() + 40_000 });
    const provider = Object.keys(r.providers)[0] ?? "none";
    const items = r.puzzles.map((p) => ({ key: p.answer, level: p.level, data: { ...p, theme }, source: `tmdb:${provider}` }));
    const stored = items.length ? await insertPending("emoji-picture", items) : 0;
    const counts = { theme, source: "tmdb", made: r.stats.made, kept: items.length, rejected: r.stats.rejected, reasons: r.stats.reasons };
    if (!items.length) return fail(503, "no_provider_answered", counts);
    return ok({ provider: `TMDB + ${provider}`, ...counts, generated: items.length, stored });
  }
  const category = categoryForTheme(theme);
  const stats = { made: 0, rejected: 0, reasons: {} as Record<string, number> };
  const prompt = buildPrompt("emoji-puzzle", { level, count, avoid: [], theme, category });
  const result = await runChain("emoji-puzzle", prompt, (raw) => screenInto(stats, raw, level, category, count), { allow, temperature: ADMIN_TEMPERATURE });
  if (!result) return fail(503, "no_provider_answered", stats);
  const kept = result.data as EmojiPuzzle[];
  const items = kept.map((p) => ({ key: p.answer, level: p.level, data: { ...p, theme }, source: `llm:${result.provider}` }));
  const stored = await insertPending("emoji-picture", items);
  return ok({ provider: result.provider, theme, made: stats.made, kept: kept.length, rejected: stats.rejected, reasons: stats.reasons, generated: kept.length, stored });
}

/** Admin generation asks for steadier output than the games do. */
const ADMIN_TEMPERATURE = 0.7;

/** Screens one AI reply of emoji puzzles, adding to the running counts. Returns the kept puzzles, or null if none. */
function screenInto(stats: { made: number; rejected: number; reasons: Record<string, number> }, raw: unknown, level: Level, category: string | undefined, limit: number) {
  const r = screenEmojiPuzzles(raw, { level, category, limit });
  stats.made += r.made;
  stats.rejected += r.rejected;
  for (const [k, v] of Object.entries(r.reasons)) stats.reasons[k] = (stats.reasons[k] ?? 0) + (v ?? 0);
  return r.kept.length ? r.kept : null;
}

/** Screens one AI reply of Spin the Bottle prompts with the mood's rules, adding to the running counts. */
function screenBottle(stats: { made: number; rejected: number; reasons: Record<string, number> }, raw: unknown, tone: BottleTone) {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const offered = ["truths", "dares", "social"].reduce((n, k) => n + (Array.isArray(o[k]) ? (o[k] as unknown[]).length : 0), 0);
  const v = validateGeminiPayload("bottle-prompts", raw, undefined, undefined, undefined, tone) as BottleBatch | null;
  const kept = v ? v.truths.length + v.dares.length + v.social.length : 0;
  stats.made += offered;
  if (offered > kept) {
    stats.rejected += offered - kept;
    stats.reasons.unsafe = (stats.reasons.unsafe ?? 0) + (offered - kept);
  }
  return v;
}

/** Largest "Generate more" batch per kind. Emoji puzzles come 10 per AI call; topics and dares one per call. */
export const LIBRARY_BATCH_MAX: Record<LibraryKind, number> = { "emoji-puzzle": 50, "chor-kaun-topic": 5, dare: 5, "kbc-question": 10, "bottle-prompts": 60 };

/**
 * "Generate more": asks the AI services for a batch and adds it to the content library. Duplicates
 * (by normalised text) are skipped by the database. At most 5 AI calls per request.
 */
async function libraryGenerate(body: Record<string, unknown>, ctx: ActionContext): Promise<ActionResult> {
  const kind = String(body.kind ?? "");
  if (!isLibraryKind(kind)) return fail(400, "bad_kind");
  const count = body.count;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > LIBRARY_BATCH_MAX[kind]) return fail(400, "bad_count");
  if (typeof body.theme !== "string" || !body.theme.trim()) return fail(400, "theme_required");
  const theme = cleanTheme(body.theme);
  if (!theme) return fail(400, "bad_theme");
  const level: Level = body.level === "kids" || body.level === "adults" ? body.level : "family";
  const audience = body.audience === "mixed" ? "mixed" : "family";
  const tone: BottleTone = isBottleTone(body.tone) ? body.tone : "family";
  const flags = await flagMap();
  if (flags["suggest"] === false) return fail(409, "suggest_switched_off");
  const allow = (name: string) => flags[`llm:${name}`] !== false;
  const useTmdb = isMovieTheme(theme) && tmdbConfigured() && kind !== "dare" && kind !== "kbc-question" && kind !== "bottle-prompts";
  await auditOrThrow({ actor: ctx.actor, action: "library.generate", target: kind, details: { count, level, audience, theme, tmdb: useTmdb, ...(kind === "bottle-prompts" ? { tone } : {}) }, ip: ctx.ip });
  if (useTmdb) return movieGenerate(kind, count, theme, allow);
  if (kind === "kbc-question") return newsGenerate(count, theme, allow);

  const category = kind === "emoji-puzzle" ? categoryForTheme(theme) : undefined;
  const stats = { made: 0, rejected: 0, reasons: {} as Record<string, number> };
  const made: string[] = [];
  const providers: Record<string, number> = {};
  let kept = 0;
  let stored = 0;
  let calls = 0;
  let failed = 0;
  let remaining = count;
  while (remaining > 0 && calls < 5) {
    calls++;
    const n = kind === "emoji-puzzle" ? Math.min(10, Math.max(3, remaining)) : 1;
    const context: Record<string, unknown> =
      kind === "emoji-puzzle"
        ? { level, count: n, avoid: made.slice(-40), theme, category }
        : kind === "dare"
          ? { audience, avoid: made.slice(-40), theme }
          : kind === "bottle-prompts"
            ? { tone, avoid: made.slice(-30).map((t) => t.toLowerCase().slice(0, 60)), theme }
          : { excludeTopicIds: [], avoid: made.slice(-40), theme };
    const accept = (raw: unknown): unknown | null => {
      if (kind === "emoji-puzzle") return screenInto(stats, raw, level, category, remaining);
      if (kind === "bottle-prompts") return screenBottle(stats, raw, tone);
      stats.made += 1;
      const v = validateGeminiPayload(kind, raw);
      if (v == null) {
        stats.rejected += 1;
        stats.reasons.invalid = (stats.reasons.invalid ?? 0) + 1;
      }
      return v;
    };
    const result = await runChain(kind, buildPrompt(kind, context), accept, { allow, temperature: ADMIN_TEMPERATURE, tone: kind === "bottle-prompts" ? tone : undefined });
    if (!result) {
      failed++;
      if (failed >= 2) break;
      continue;
    }
    const items = itemsFrom(kind, result.data, context).slice(0, remaining);
    const saved = await saveToLibrary(kind, items, `admin:llm:${result.provider}`);
    if (saved == null) return fail(503, "library_unavailable");
    providers[result.provider] = (providers[result.provider] ?? 0) + 1;
    made.push(...items.map((i) => i.key));
    kept += items.length;
    stored += saved;
    remaining -= Math.max(1, items.length);
  }
  const summary = { kind, theme, made: stats.made, kept, rejected: stats.rejected, reasons: stats.reasons, stored, duplicates: kept - stored, calls, providers };
  if (!kept) return fail(503, "no_provider_answered", summary);
  return ok({ ...summary, generated: kept });
}

/** KBC news questions: fetched headlines, AI selection and writing, a second check against the source. */
async function newsGenerate(count: number, theme: string, allow: (name: string) => boolean): Promise<ActionResult> {
  const r = await makeNewsQuestions({ want: count, theme, allow, deadline: Date.now() + 30_000, maxBatches: 3 });
  const stored = r.items.length ? await saveNews(r.items, (items, source) => saveToLibrary("kbc-question", items, source)) : 0;
  if (stored == null) return fail(503, "library_unavailable");
  const st = r.stats;
  const summary = {
    kind: "kbc-question", theme, source: "news", sources: st.sources, fetched: st.fetched, blocked: st.blocked, considered: st.considered,
    made: st.made, kept: r.items.length, rejected: st.rejected, reasons: st.reasons, stored, duplicates: r.items.length - stored, calls: st.calls, providers: st.providers,
  };
  if (!st.sources.newsapi.ok && !st.sources.bharat.ok) return fail(503, "news_unavailable", summary);
  if (!r.items.length) return fail(503, "no_questions_kept", summary);
  return ok({ ...summary, generated: r.items.length });
}

/** Movie themes: titles come from TMDB. Emoji puzzles get AI emoji for those titles; Chor Kaun topics use no AI. */
async function movieGenerate(kind: string, count: number, theme: string, allow: (name: string) => boolean): Promise<ActionResult> {
  const langs = languagesForTheme(theme);
  if (kind === "emoji-puzzle") {
    const movies = await pickMovies(langs, count, await libraryTexts("emoji-puzzle"), true);
    if (!movies.length) return fail(503, "tmdb_unavailable", { kind, theme, source: "tmdb", made: 0, kept: 0, rejected: 0 });
    const r = await moviePuzzles(movies, { allow, temperature: ADMIN_TEMPERATURE, deadline: Date.now() + 40_000 });
    const items = movieItems(r.puzzles, theme);
    const stored = items.length ? await saveToLibrary("emoji-puzzle", items, "admin:tmdb:llm") : 0;
    if (stored == null) return fail(503, "library_unavailable");
    const summary = { kind, theme, source: "tmdb", movies: movies.length, made: r.stats.made, kept: items.length, rejected: r.stats.rejected, reasons: r.stats.reasons, stored, duplicates: items.length - stored, calls: r.calls, providers: r.providers };
    if (!items.length) return fail(503, "no_provider_answered", summary);
    return ok({ ...summary, generated: items.length });
  }
  const used = await libraryTexts("chor-kaun-topic");
  const items: LibraryItem[] = [];
  for (let i = 0; i < count; i++) {
    const topic = await movieChorTopic(langs, used, true);
    if (!topic) break;
    used.add(normText(String(topic.label)));
    items.push({ category: "any", key: String(topic.label), data: topic, theme });
  }
  const stored = items.length ? await saveToLibrary("chor-kaun-topic", items, "admin:tmdb") : 0;
  if (stored == null) return fail(503, "library_unavailable");
  const rejected = count - items.length;
  const summary = { kind, theme, source: "tmdb", made: count, kept: items.length, rejected, reasons: rejected ? { no_new_topic: rejected } : {}, stored, duplicates: items.length - stored, calls: 0, providers: {} };
  if (!items.length) return fail(503, "tmdb_unavailable", summary);
  return ok({ ...summary, generated: items.length });
}

async function librarySetActive(body: Record<string, unknown>, ctx: ActionContext): Promise<ActionResult> {
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) return fail(400, "bad_id");
  if (typeof body.active !== "boolean") return fail(400, "active_required");
  await auditOrThrow({ actor: ctx.actor, action: "library.set_active", target: `library:${id}`, details: { active: body.active }, ip: ctx.ip });
  const { data, error } = await db().from("content_library").update({ active: body.active }).eq("id", id).select("id");
  if (error) return fail(500, "update_failed");
  if (!data?.length) return fail(404, "not_found");
  return ok({ id, active: body.active });
}

const EDITABLE = ["answer", "hint", "emojis", "category"] as const;

async function contentReview(body: Record<string, unknown>, ctx: ActionContext): Promise<ActionResult> {
  // content_items.id is a uuid (0001_init.sql). Anything else is refused before the database is asked.
  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  if (!UUID.test(id)) return fail(400, "bad_id");
  const decision = body.decision;
  if (decision !== "approve" && decision !== "reject") return fail(400, "bad_decision");

  const { data: row, error: readErr } = await db().from("content_items").select("id, game_id, data, item_key").eq("id", id).maybeSingle();
  if (readErr) return fail(500, "read_failed");
  if (!row) return fail(404, "not_found");

  const data = { ...(row.data as Record<string, unknown>) };
  const edits: Record<string, unknown> = {};
  if (body.edits && typeof body.edits === "object") {
    for (const k of EDITABLE) {
      const v = (body.edits as Record<string, unknown>)[k];
      if (v === undefined) continue;
      if (typeof v !== "string" || !v.trim() || v.length > 120) return fail(400, "bad_edit");
      data[k] = v.trim();
      edits[k] = true;
    }
    if (Array.isArray((body.edits as Record<string, unknown>).alt)) {
      const alt = ((body.edits as Record<string, unknown>).alt as unknown[]).filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, 6);
      data.alt = alt;
      edits.alt = true;
    }
  }
  const answer = typeof data.answer === "string" ? data.answer : "";
  if (decision === "approve" && !answer) return fail(400, "answer_required");

  await auditOrThrow({
    actor: ctx.actor,
    action: "content.review",
    target: `content:${id}`,
    details: { decision, edited: Object.keys(edits), game: row.game_id },
    ip: ctx.ip,
  });

  const update: Record<string, unknown> = {
    data,
    approved: decision === "approve",
    rejected: decision === "reject",
    reviewed_at: new Date().toISOString(),
    reviewed_by: ctx.actor,
  };
  if (answer && row.game_id === "emoji-picture") update.item_key = answer.toLowerCase();
  const { error } = await db().from("content_items").update(update).eq("id", id);
  if (error) return fail(409, "update_failed");
  return ok({ id, decision });
}

async function userBan(body: Record<string, unknown>, ctx: ActionContext, duration: string, action: AdminAction): Promise<ActionResult> {
  const id = String(body.id ?? "");
  if (!UUID.test(id)) return fail(400, "bad_id");
  await auditOrThrow({ actor: ctx.actor, action, target: `user:${id}`, details: {}, ip: ctx.ip });
  const { error } = await db().auth.admin.updateUserById(id, { ban_duration: duration });
  if (error) return fail(500, "ban_failed");
  return ok({ id, disabled: duration !== "none" });
}

async function userDelete(body: Record<string, unknown>, ctx: ActionContext): Promise<ActionResult> {
  const id = String(body.id ?? "");
  if (!UUID.test(id)) return fail(400, "bad_id");
  if (body.exportAcknowledged !== true) return fail(400, "export_required");

  const { data: found, error: findErr } = await db().auth.admin.getUserById(id);
  if (findErr || !found?.user) return fail(404, "not_found");
  const email = found.user.email ?? "";
  if (!email || String(body.confirmEmail ?? "").trim().toLowerCase() !== email.toLowerCase()) return fail(400, "confirm_mismatch");

  const { count } = await db().from("rooms").select("id", { count: "exact", head: true }).eq("host_id", id);
  await auditOrThrow({ actor: ctx.actor, action: "user.delete", target: `user:${id}`, details: { roomsRemoved: count ?? 0 }, ip: ctx.ip });
  const { error } = await db().auth.admin.deleteUser(id);
  if (error) return fail(500, "delete_failed");
  return ok({ id, roomsRemoved: count ?? 0 });
}
