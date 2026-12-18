// Avatar art and fun names: every avatar id has a drawing and a name, unknown ids fall back,
// and every drawing renders as SVG at small, medium and large sizes. Run from the repo root:
//   npx -y tsx docs/testing/qa/avatar.test.ts
// Optional: pass a file path to also write a contact sheet (all avatars at 24/44/96px) as HTML:
//   npx -y tsx docs/testing/qa/avatar.test.ts /tmp/avatars.html
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AVATAR_ART_IDS, AVATAR_MOODS, AVATAR_NAMES, AvatarArt, type AvatarMood, FALLBACK_AVATAR, avatarName, hasAvatarArt } from "../../../src/components/avatar/art";
import { playerColor } from "../../../src/lib/colors";
import { AVATARS } from "../../../src/lib/util";

// tsx compiles JSX the classic way here (the app's tsconfig keeps JSX for Next), so the drawings need React in scope.
(globalThis as unknown as { React: typeof React }).React = React;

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

const SIZES = [24, 44, 96];
const render = (id: string | undefined, size: number, mood?: AvatarMood) => renderToStaticMarkup(createElement(AvatarArt, mood ? { id, size, mood } : { id, size }));
/** Every tag that opens is closed, in order (the markup is well formed). */
function balanced(svg: string): boolean {
  const stack: string[] = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    if (m[4]) continue;
    if (m[1]) {
      if (stack.pop() !== m[2]) return false;
    } else stack.push(m[2]);
  }
  return stack.length === 0;
}

check("AVA-1", "the avatar list is the 18 ids players already have saved", () => {
  assert.deepEqual([...AVATARS], ["cat", "dog", "bird", "fish", "rabbit", "squirrel", "turtle", "snail", "panda", "rocket", "flower", "sun", "moon", "star", "flame", "gem", "feather", "origami"]);
});
check("AVA-2", "every avatar id has its own drawing, and there are no extra drawings", () => {
  for (const a of AVATARS) assert.ok(hasAvatarArt(a), `no art for ${a}`);
  assert.deepEqual([...AVATAR_ART_IDS].sort(), [...AVATARS].sort());
});
check("AVA-3", "every avatar id has a fun name, short enough for the name plate", () => {
  for (const a of AVATARS) {
    const n = AVATAR_NAMES[a];
    assert.ok(n && n.trim() === n && n.length >= 3, `bad name for ${a}`);
    assert.ok(n.length <= 16, `${n} is too long`);
    assert.equal(avatarName(a), n);
  }
  assert.equal(Object.keys(AVATAR_NAMES).length, AVATARS.length);
});
check("AVA-4", "fun names are unique (ignoring case)", () => {
  const names = AVATARS.map((a) => AVATAR_NAMES[a].toLowerCase());
  assert.equal(new Set(names).size, names.length);
});
check("AVA-5", "an unknown, empty or inherited-property id falls back to the star", () => {
  const star = render(FALLBACK_AVATAR, 44);
  for (const bad of [undefined, "", "😀", "dragon", "constructor", "__proto__", "toString"]) {
    assert.equal(hasAvatarArt(bad), false, String(bad));
    assert.equal(render(bad, 44), star, String(bad));
    assert.equal(avatarName(bad), AVATAR_NAMES[FALLBACK_AVATAR]);
  }
});
check("AVA-6", "every avatar renders well-formed SVG at 24, 44 and 96px", () => {
  for (const a of AVATARS)
    for (const size of SIZES) {
      const svg = render(a, size);
      assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"), `${a}@${size} is not an svg`);
      assert.ok(svg.includes('viewBox="0 0 100 100"'), `${a}@${size} viewBox`);
      assert.ok(balanced(svg), `${a}@${size} has unbalanced tags`);
      assert.ok(!/NaN|undefined|Infinity/.test(svg), `${a}@${size} has a bad number`);
      assert.ok(svg.includes('class="av-eyes"'), `${a}@${size} has no eyes`);
    }
});
check("AVA-7", "no two avatars share the same drawing", () => {
  for (const size of SIZES) {
    const all = AVATARS.map((a) => render(a, size).replace(/data-avatar="[^"]*"/, ""));
    assert.equal(new Set(all).size, all.length, `duplicates at ${size}px`);
  }
});
check("AVA-8", "small sizes are simpler than big ones, and stay light", () => {
  for (const a of AVATARS) {
    const small = render(a, 24);
    const big = render(a, 96);
    assert.ok(small.length < big.length, `${a}: 24px is not simpler`);
    assert.ok(big.length < 6000, `${a}: ${big.length} bytes at 96px`);
  }
});
check("AVA-9", "no slow or external features: filters, masks, images, links, scripts, ids", () => {
  for (const a of AVATARS) {
    const svg = render(a, 96);
    assert.ok(!/<(filter|mask|image|use|script|foreignObject|clipPath)|href=|url\(| id=/.test(svg), a);
  }
});
check("AVA-10", "every avatar still has its own colour", () => {
  for (const a of AVATARS) assert.match(playerColor(a), /^#[0-9a-f]{6}$/);
  assert.equal(new Set(AVATARS.map((a) => playerColor(a))).size, AVATARS.length);
});
check("AVA-11", "every avatar renders for every mood at 24, 44 and 96px", () => {
  assert.deepEqual([...AVATAR_MOODS], ["idle", "happy", "nervous", "sad", "win"]);
  for (const a of AVATARS)
    for (const mood of AVATAR_MOODS)
      for (const size of SIZES) {
        const svg = render(a, size, mood);
        const at = `${a}/${mood}@${size}`;
        assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>") && balanced(svg), `${at} is not well-formed svg`);
        assert.ok(!/NaN|undefined|Infinity/.test(svg), `${at} has a bad number`);
        assert.ok(svg.includes('class="av-eyes"'), `${at} has no eyes`);
        assert.ok(!/<(filter|mask|image|use|script|foreignObject|clipPath)|href=|url\(| id=/.test(svg), `${at} uses a slow or external feature`);
      }
});
check("AVA-12", "the idle mood is exactly the drawing with no mood given", () => {
  for (const a of [...AVATARS, undefined, "dragon"]) for (const size of SIZES) assert.equal(render(a, size, "idle"), render(a, size), `${a}@${size}`);
});
check("AVA-13", "every mood changes the face, at every size (small sizes included)", () => {
  for (const a of AVATARS)
    for (const size of SIZES) {
      const all = AVATAR_MOODS.map((m) => render(a, size, m).replace(/ data-mood="[^"]*"/, ""));
      assert.equal(new Set(all).size, AVATAR_MOODS.length, `${a}@${size}: two moods look the same`);
    }
});
check("AVA-14", "an unknown mood is treated as idle", () => {
  assert.equal(render("cat", 44, "angry" as AvatarMood), render("cat", 44));
});

const out = process.argv[2];
if (out) {
  const disc = (a: string, size: number, mood?: AvatarMood) =>
    `<span style="display:inline-block;width:${size}px;height:${size}px;border-radius:50%;overflow:hidden;border:1.5px solid #1e1a17;box-sizing:border-box;background:${playerColor(a)};box-shadow:0 1.5px 0 #1e1a17">${render(a, size, mood)}</span>`;
  const cells = AVATARS.map(
    (a) => `<div class="c"><div class="r">${SIZES.map((s) => disc(a, s)).join("")}</div><b>${AVATAR_NAMES[a]}</b><i>${a}</i></div>`,
  ).join("");
  writeFileSync(
    out,
    `<!doctype html><meta charset="utf-8"><title>Avatars</title><style>body{margin:0;padding:24px;background:#fbf6ee;font:600 14px system-ui;color:#1e1a17}.g{display:grid;grid-template-columns:repeat(6,1fr);gap:18px}.c{background:#fffdf8;border:1px solid #0002;border-radius:14px;padding:14px;text-align:center}.r{display:flex;align-items:center;justify-content:center;gap:10px;height:104px}b{display:block;margin-top:8px}i{color:#6b6258;font-style:normal;font-weight:400;font-size:12px}</style><div class="g">${cells}</div>`,
  );
  results.push(`contact sheet written to ${out}`);
  // Second sheet: every avatar in every mood at 64px.
  const moodsOut = out.replace(/(\.html)?$/, "-moods.html");
  const head = `<tr><th></th>${AVATAR_MOODS.map((m) => `<th>${m}</th>`).join("")}</tr>`;
  const rows = (ids: readonly string[]) => ids.map((a) => `<tr><td class="n"><b>${AVATAR_NAMES[a]}</b><i>${a}</i></td>${AVATAR_MOODS.map((m) => `<td>${disc(a, 64, m)}</td>`).join("")}<td class="sm">${AVATAR_MOODS.map((m) => disc(a, 24, m)).join("")}</td></tr>`).join("");
  writeFileSync(
    moodsOut,
    `<!doctype html><meta charset="utf-8"><title>Avatar moods</title><style>body{margin:0;padding:20px;background:#fbf6ee;font:600 13px system-ui;color:#1e1a17;display:flex;gap:28px}table{border-collapse:collapse;background:#fffdf8;border-radius:14px}td,th{padding:5px 9px;text-align:center}th{color:#6b6258;font-weight:600}.n{text-align:right}b{display:block}i{color:#6b6258;font-style:normal;font-weight:400;font-size:11px}.sm span{margin:0 2px;vertical-align:middle}</style><table>${head}${rows(AVATARS.slice(0, 9))}</table><table>${head}${rows(AVATARS.slice(9))}</table>`,
  );
  results.push(`mood sheet written to ${moodsOut}`);
}

console.log(results.join("\n"));
console.log(`\n${passed}/${results.filter((r) => /^(PASS|FAIL)/.test(r)).length} passed`);
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
