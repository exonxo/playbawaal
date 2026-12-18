// Avatar signature sounds and the sound graph.
// Part 1 is pure (the motif data). Part 2 renders the real Web Audio graph in Chromium with
// OfflineAudioContext (no speakers, no files): routing through the master gain, mute, the
// overlap cap and the peak level. Run from the repo root:
//   npx -y tsx docs/testing/qa/avatar-sounds.test.ts
// Optional: pass a folder to also write WAV files of every avatar (short and win) and a lobby of 6 joins:
//   npx -y tsx docs/testing/qa/avatar-sounds.test.ts /tmp/avatar-sounds
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import ts from "typescript";
import { AVATAR_ART_IDS, AVATAR_NAMES } from "../../../src/components/avatar/art";
import { AVATAR_SOUND_IDS, FALLBACK_SOUND_AVATAR, MOOD_SHAPE, PENTATONIC, SHORT_RANGE, WIN_MAX, avatarMotif, avatarSoundPlan, degreeName, degreeToHz, type AvatarSoundMood } from "../../../src/lib/avatarSounds";

let passed = 0;
const results: string[] = [];
async function check(id: string, name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    results.push(`PASS ${id} ${name}`);
  } catch (e) {
    results.push(`FAIL ${id} ${name}\n     ${(e as Error).message.split("\n")[0]}`);
  }
}

const MOODS: AvatarSoundMood[] = ["idle", "happy", "nervous", "sad", "win"];
const SCALE_HZ = new Set<number>();
for (let d = -20; d <= 25; d++) SCALE_HZ.add(Math.round(degreeToHz(d) * 100));
/** Is this frequency a note of C major pentatonic (any octave)? */
const inScale = (hz: number) => {
  const semis = Math.round(12 * Math.log2(hz / 261.6256));
  return Math.abs(12 * Math.log2(hz / 261.6256) - semis) < 0.01 && PENTATONIC.includes(((semis % 12) + 12) % 12);
};

/* ---------------- Part 1: the motifs (pure) ---------------- */
async function pure() {
  await check("SIG-1", "all 18 avatars have a motif of 2–4 notes and a character", () => {
    assert.equal(AVATAR_SOUND_IDS.length, 18);
    assert.deepEqual([...AVATAR_SOUND_IDS].sort(), [...AVATAR_ART_IDS].sort());
    for (const id of AVATAR_ART_IDS) {
      const m = avatarMotif(id);
      assert.equal(m.id, id, `${id} fell back`);
      assert.ok(m.notes.length >= 2 && m.notes.length <= 4, `${id}: ${m.notes.length} notes`);
      assert.ok(m.character.length > 5, `${id} has no character`);
    }
  });

  await check("SIG-2", "every note of every variant and mood is in the shared C pentatonic scale", () => {
    for (const id of AVATAR_SOUND_IDS)
      for (const v of ["short", "win"] as const)
        for (const mood of MOODS)
          for (const n of avatarSoundPlan(id, v, mood).notes) assert.ok(inScale(n.hz), `${id}/${v}/${mood}: ${n.hz} Hz (degree ${n.degree}) is off the scale`);
  });

  await check("SIG-3", "motifs are distinct: no two avatars share a note sequence (nor sequence + timbre)", () => {
    const seqs = new Map<string, string>();
    const full = new Set<string>();
    for (const id of AVATAR_SOUND_IDS) {
      const m = avatarMotif(id);
      const seq = m.notes.map((n) => n.degree).join(",");
      assert.ok(!seqs.has(seq), `${id} and ${seqs.get(seq)} share notes ${seq}`);
      seqs.set(seq, id);
      const key = seq + JSON.stringify(m.timbre);
      assert.ok(!full.has(key));
      full.add(key);
    }
    // Timbres differ too: no two avatars with the same wave, attack, bend and filter.
    const timbres = new Set(AVATAR_SOUND_IDS.map((id) => JSON.stringify(avatarMotif(id).timbre)));
    assert.equal(timbres.size, 18);
  });

  await check("SIG-4", `short lasts ${SHORT_RANGE.min * 1000}–${SHORT_RANGE.max * 1000} ms and win at most ${WIN_MAX * 1000} ms, in every mood`, () => {
    for (const id of AVATAR_SOUND_IDS)
      for (const mood of MOODS) {
        const s = avatarSoundPlan(id, "short", mood).duration;
        const w = avatarSoundPlan(id, "win", mood).duration;
        assert.ok(s >= SHORT_RANGE.min && s <= SHORT_RANGE.max, `${id}/${mood} short ${s}s`);
        assert.ok(w > s && w <= WIN_MAX, `${id}/${mood} win ${w}s`);
      }
  });

  await check("SIG-5", "win is the motif plus a resolve onto a C", () => {
    for (const id of AVATAR_SOUND_IDS) {
      const s = avatarSoundPlan(id, "short");
      const w = avatarSoundPlan(id, "win");
      assert.deepEqual(w.notes.slice(0, s.notes.length).map((n) => n.degree), s.notes.map((n) => n.degree));
      const resolve = w.notes[s.notes.length];
      assert.equal(((resolve.degree % 5) + 5) % 5, 0, `${id} resolves to ${degreeName(resolve.degree)}`);
      assert.ok(resolve.at >= s.notes[s.notes.length - 1].at);
    }
  });

  await check("SIG-6", "deterministic: the same avatar always gives the same plan", () => {
    for (const id of AVATAR_SOUND_IDS) for (const mood of MOODS) assert.deepEqual(avatarSoundPlan(id, "win", mood), avatarSoundPlan(id, "win", mood));
  });

  await check("SIG-7", "sad: same motif, slower and one step lower; nervous: slower with a tremble", () => {
    for (const id of AVATAR_SOUND_IDS) {
      const idle = avatarSoundPlan(id, "short", "idle");
      const sad = avatarSoundPlan(id, "short", "sad");
      const nervous = avatarSoundPlan(id, "short", "nervous");
      assert.ok(sad.duration > idle.duration * 1.2, `${id} sad not slower`);
      assert.deepEqual(sad.notes.map((n) => n.degree), idle.notes.map((n) => n.degree - 1));
      assert.ok(sad.notes.every((n, i) => n.hz < idle.notes[i].hz));
      assert.ok(nervous.duration > idle.duration * 1.1, `${id} nervous not slower`);
      assert.deepEqual(nervous.notes.map((n) => n.degree), idle.notes.map((n) => n.degree));
      assert.ok(nervous.timbre.vibrato, `${id} nervous has no tremble`);
      assert.ok(sad.brightness < 1);
    }
  });

  await check("SIG-8", "happy and win: same notes, a touch quicker and brighter", () => {
    for (const id of AVATAR_SOUND_IDS) {
      const idle = avatarSoundPlan(id, "short", "idle");
      for (const mood of ["happy", "win"] as const) {
        const p = avatarSoundPlan(id, "short", mood);
        assert.deepEqual(p.notes.map((n) => n.degree), idle.notes.map((n) => n.degree));
        assert.ok(p.duration < idle.duration && p.brightness > 1, `${id}/${mood}`);
        const brighter = (p.timbre.filter && idle.timbre.filter ? p.timbre.filter.hz > idle.timbre.filter.hz || p.timbre.filter.type !== "lowpass" : true) && (p.timbre.partial?.gain ?? 0) >= (idle.timbre.partial?.gain ?? 0);
        assert.ok(brighter, `${id}/${mood} not brighter`);
      }
    }
    assert.ok(MOOD_SHAPE.win.bright >= MOOD_SHAPE.happy.bright);
  });

  await check("SIG-9", "unknown avatar ids fall back to Twinkle's sound safely", () => {
    for (const bad of [undefined, "", "dragon", "__proto__", "constructor", "toString"]) {
      const p = avatarSoundPlan(bad as string | undefined, "short", "idle");
      assert.equal(p.id, FALLBACK_SOUND_AVATAR);
      assert.ok(p.notes.length >= 2);
    }
    assert.equal(avatarSoundPlan("star", "short", "nope" as AvatarSoundMood).tempo, 1);
  });
}

/* ---------------- Part 2: the graph, rendered offline in Chromium ---------------- */
const ROOT = resolve(__dirname, "../../..");
function transpile(file: string): string {
  const src = readFileSync(join(ROOT, file), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
  return js.replace(/from "\.\/sfx"/g, 'from "/lib/sfx.js"');
}

const HARNESS = `
import * as S from "/lib/sfx.js";
import * as A from "/lib/avatarSounds.js";
const SR = 44100;
const rng = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
async function render(len, fn, o = {}) {
  const ac = new OfflineAudioContext(1, Math.ceil(SR * len), SR);
  const bus = S.createBus(ac, { muted: !!o.muted, random: rng(7) });
  if (o.master !== undefined) bus.master.gain.value = o.master;
  if (o.zeroGroup) bus.groups[o.zeroGroup].gain.value = 0;
  const info = fn(bus, ac);
  const d = (await ac.startRendering()).getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  return { peak, info, data: d };
}
function wav(d) {
  const n = d.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true);
  v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  let s = ""; const u = new Uint8Array(b);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
const SFX = Object.keys(S.SFX_GROUP);
window.H = {
  ids: () => A.AVATAR_SOUND_IDS,
  sfxNames: () => SFX,
  groupOf: () => S.SFX_GROUP,
  async sfx(name, o) { const r = await render(1.4, (bus) => S.playSfxOn(bus, name, 0.02), o); return r.peak; },
  async avatar(id, variant, mood, o) { const r = await render(1.8, (bus) => A.scheduleAvatarSound(bus, id, variant, mood, 0.02), o); return r.peak; },
  async same(id) {
    const a = (await render(1.8, (bus) => A.scheduleAvatarSound(bus, id, "win", "idle", 0.02))).data;
    const b = (await render(1.8, (bus) => A.scheduleAvatarSound(bus, id, "win", "idle", 0.02))).data;
    let diff = a.length === b.length ? 0 : 1;
    for (let i = 0; i < a.length; i++) diff = Math.max(diff, Math.abs(a[i] - b[i]));
    return diff;
  },
  async muteMidway() {
    const ac = new OfflineAudioContext(1, SR * 2, SR);
    const bus = S.createBus(ac);
    A.scheduleAvatarSound(bus, "dog", "win", "idle", 0.02);
    S.playSfxOn(bus, "fanfare", 0.02);
    ac.suspend(0.2).then(() => { S.setBusMuted(bus, true); ac.resume(); });
    const d = (await ac.startRendering()).getChannelData(0);
    let before = 0, after = 0;
    for (let i = 0; i < d.length; i++) { const t = i / SR; if (t < 0.2) before = Math.max(before, Math.abs(d[i])); else if (t > 0.3) after = Math.max(after, Math.abs(d[i])); }
    return { before, after };
  },
  async cap() {
    const out = {};
    await render(1, (bus) => {
      out.tick = Array.from({ length: 10 }, () => S.playSfxOn(bus, "tick", 0.05)).filter(Boolean).length;
      out.tickActive = S.activeVoices(bus, "tick", 0.06);
      for (const id of ["dog", "cat", "bird", "sun", "moon"]) A.scheduleAvatarSound(bus, id, "short", "idle", 0.05);
      out.avatarActive = S.activeVoices(bus, "avatar", 0.06);
      const later = S.playSfxOn(bus, "tick", 0.5);
      out.tickLater = later;
    });
    // Ten ticks at once sound no louder than four.
    out.peak10 = (await render(0.4, (bus) => { for (let i = 0; i < 10; i++) S.playSfxOn(bus, "tick", 0.05); })).peak;
    out.peak4 = (await render(0.4, (bus) => { for (let i = 0; i < 4; i++) S.playSfxOn(bus, "tick", 0.05); })).peak;
    return out;
  },
  variants(n) {
    const ac = new OfflineAudioContext(1, 100, SR);
    const bus = S.createBus(ac);
    return Array.from({ length: n }, () => S.pickVariant(bus, "pop"));
  },
  async stack(a, b, offset) {
    const r = await render(2.2, (bus) => { S.playSfxOn(bus, "fanfare", 0.05); A.scheduleAvatarSound(bus, a, "win", "idle", 0.05); A.scheduleAvatarSound(bus, b, "win", "idle", 0.05 + offset); });
    return r.peak;
  },
  async wavOf(kind, id, variant) {
    if (kind === "avatar") { const r = await render(variant === "win" ? 1.8 : 0.8, (bus) => A.scheduleAvatarSound(bus, id, variant, "idle", 0.02)); return { peak: r.peak, b64: wav(r.data) }; }
    // Lobby: six joins a second apart, each with its entrance style's impact (thud, whoosh, pop) just before the motif.
    const joins = [["dog", "thud"], ["bird", "ding"], ["cat", "whoosh"], ["rocket", "pop"], ["moon", "fanfare"], ["fish", "thud"]];
    const r = await render(6.8, (bus) => joins.forEach(([who, style], i) => {
      const t = 0.1 + i * 1.0, impact = ["thud", "whoosh", "pop"].includes(style);
      if (impact) S.playSfxOn(bus, style, t);
      A.scheduleAvatarSound(bus, who, "short", "idle", t + (impact ? 0.09 : 0));
    }));
    return { peak: r.peak, b64: wav(r.data) };
  },
};
`;

/** The project's Playwright, or the preinstalled one when the project's can't find its browser. */
async function launchBrowser() {
  try {
    const { chromium } = await import("playwright");
    return await chromium.launch();
  } catch {
    const { chromium } = createRequire(__filename)("/opt/node-tools/node_modules/playwright") as typeof import("playwright");
    return chromium.launch();
  }
}

const dB = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

async function graph(wavDir?: string) {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const files: Record<string, string> = {
      "/lib/sfx.js": transpile("src/lib/sfx.ts"),
      "/lib/avatarSounds.js": transpile("src/lib/avatarSounds.ts"),
      "/harness.js": HARNESS,
      "/": `<!doctype html><script type="module" src="/harness.js"></script>`,
    };
    await page.route("http://bawaal.test/**", (r) => {
      const p = new URL(r.request().url()).pathname;
      const body = files[p];
      if (body === undefined) return r.fulfill({ status: 404, body: "" });
      return r.fulfill({ status: 200, contentType: p === "/" ? "text/html" : "text/javascript", body });
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://bawaal.test/");
    await page.waitForFunction(() => "H" in window, null, { timeout: 10000 }).catch(() => {
      throw new Error(`harness did not load: ${errors.join("; ")}`);
    });
    type H = Record<string, (...a: unknown[]) => unknown>;
    const call = <T,>(fn: string, ...args: unknown[]) => page.evaluate(([f, a]) => (window as unknown as { H: H }).H[f as string](...(a as unknown[])), [fn, args] as const) as Promise<T>;

    const sfxNames = await call<string[]>("sfxNames");
    const groupOf = await call<Record<string, string>>("groupOf");
    const ids = await call<string[]>("ids");

    await check("GRAPH-1", "every sound and avatar sound is audible, and silent with the master gain at 0 (it all goes through master)", async () => {
      for (const name of sfxNames) {
        assert.ok((await call<number>("sfx", name, {})) > 0.005, `${name} silent`);
        assert.equal(await call<number>("sfx", name, { master: 0 }), 0, `${name} skips the master`);
        assert.equal(await call<number>("sfx", name, { zeroGroup: groupOf[name] }), 0, `${name} skips its group (${groupOf[name]})`);
      }
      for (const id of ids)
        for (const v of ["short", "win"]) {
          assert.ok((await call<number>("avatar", id, v, "idle", {})) > 0.01, `${id}/${v} silent`);
          assert.equal(await call<number>("avatar", id, v, "idle", { master: 0 }), 0, `${id}/${v} skips the master`);
          assert.equal(await call<number>("avatar", id, v, "idle", { zeroGroup: "signature" }), 0, `${id}/${v} skips the signature group`);
        }
    });

    await check("GRAPH-2", "mute gives silence: a muted bus renders zeros, and muting mid-sound silences it", async () => {
      for (const name of sfxNames) assert.equal(await call<number>("sfx", name, { muted: true }), 0, name);
      for (const id of ids) assert.equal(await call<number>("avatar", id, "win", "idle", { muted: true }), 0, id);
      const m = await call<{ before: number; after: number }>("muteMidway");
      assert.ok(m.before > 0.05, `nothing before mute (${m.before})`);
      assert.ok(m.after < 0.0005, `still audible after mute (${m.after})`);
    });

    await check("GRAPH-3", "overlap cap: 10 ticks at once play 4; 5 avatar sounds at once keep 2 ringing", async () => {
      const c = await call<{ tick: number; tickActive: number; avatarActive: number; tickLater: boolean; peak10: number; peak4: number }>("cap");
      assert.equal(c.tick, 4);
      assert.equal(c.tickActive, 4);
      assert.equal(c.avatarActive, 2);
      assert.equal(c.tickLater, true, "a tick after the others ended was refused");
      assert.ok(c.peak10 <= c.peak4 * 1.3 + 1e-6, `10 ticks peak ${c.peak10} vs 4 ticks ${c.peak4}`);
    });

    await check("GRAPH-4", "repeated sounds: pitch within ±6%, volume within ±2 dB, never the same variant twice in a row", async () => {
      const v = await call<{ index: number; rate: number; gain: number }[]>("variants", 200);
      for (let i = 0; i < v.length; i++) {
        assert.ok(v[i].rate >= 0.94 - 1e-9 && v[i].rate <= 1.06 + 1e-9);
        assert.ok(Math.abs(dB(v[i].gain)) <= 2 + 1e-9);
        if (i) assert.notEqual(v[i].index, v[i - 1].index);
      }
      assert.ok(new Set(v.map((x) => x.index)).size >= 4, "too little variety");
    });

    // Chromium's renderer can differ in the last float bits between runs (~1e-7); that is far below hearing.
    await check("GRAPH-5", "rendered audio is deterministic per avatar (same samples within 1e-5, i.e. -100 dB)", async () => {
      for (const id of ["sun", "dog", "rocket", "flame", "origami"]) { const d = await call<number>("same", id); assert.ok(d < 1e-5, `${id} differs by ${d}`); }
    });

    let worst = { peak: 0, what: "" };
    await check("GRAPH-6", "peak stays under full scale for the loudest stack: two win signatures over a fanfare", async () => {
      const peaks: [string, number][] = [];
      for (const id of ids) peaks.push([id, await call<number>("avatar", id, "win", "idle", {})]);
      peaks.sort((a, b) => b[1] - a[1]);
      const top = peaks.slice(0, 4).map((p) => p[0]);
      for (const a of top)
        for (const b of top)
          for (const off of [0, 0.03, 0.12]) {
            const p = await call<number>("stack", a, b, off);
            if (p > worst.peak) worst = { peak: p, what: `${a}+${b}+fanfare (+${off}s)` };
          }
      assert.ok(worst.peak < 1, `peak ${worst.peak.toFixed(3)} (${dB(worst.peak).toFixed(1)} dBFS) at ${worst.what}`);
      assert.ok(worst.peak < 0.9, `peak ${dB(worst.peak).toFixed(1)} dBFS is too close to full scale`);
    });
    results.push(`     loudest stack ${worst.what}: ${dB(worst.peak).toFixed(1)} dBFS`);

    if (wavDir) {
      mkdirSync(wavDir, { recursive: true });
      const lines: string[] = [];
      const save = (name: string, r: { peak: number; b64: string }) => {
        writeFileSync(join(wavDir, name), Buffer.from(r.b64, "base64"));
        lines.push(`${name.padEnd(24)} ${dB(r.peak).toFixed(1)} dBFS`);
      };
      for (const id of ids) for (const v of ["short", "win"]) save(`${id}-${v}.wav`, await call<{ peak: number; b64: string }>("wavOf", "avatar", id, v));
      save("lobby-6-joins.wav", await call<{ peak: number; b64: string }>("wavOf", "lobby"));
      writeFileSync(join(wavDir, "peaks.txt"), lines.join("\n") + "\n");
      results.push(`WAV files written to ${wavDir} (peaks in peaks.txt)`);
    }
    if (errors.length) results.push(`page errors: ${errors.join("; ")}`);
  } finally {
    await browser.close();
  }
}

(async () => {
  await pure();
  await graph(process.argv[2]);
  // A readable table of the motifs.
  results.push("", ...AVATAR_SOUND_IDS.map((id) => `     ${AVATAR_NAMES[id].padEnd(17)} ${avatarMotif(id).notes.map((n) => degreeName(n.degree)).join(" ").padEnd(14)} ${avatarMotif(id).timbre.wave.padEnd(9)} ${avatarMotif(id).character}`));
  console.log(results.join("\n"));
  const total = results.filter((r) => /^(PASS|FAIL)/.test(r)).length;
  console.log(`\n${passed}/${total} passed`);
  if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
})();
