export function shuffle<T>(arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomId(len = 10): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/** Room codes avoid look-alike letters (no I, O, 0, 1). */
export function makeRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let s = "";
  for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/** Lower-case, strip accents/punctuation/extra spaces, for answer matching. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ऀ-ॿ ]/g, " ")
    .replace(/\b(the|a|an)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/**
 * Forgiving match: ignores case/punctuation and allows small typos.
 * `otherWords` (already normalized) are the game's other answers: a guess that is exactly one of
 * those is a different word, not a typo ("Rain" for "Train", "Monkey" for "Donkey").
 */
export function answerMatches(guess: string, answers: readonly string[], otherWords?: ReadonlySet<string>): boolean {
  const g = normalize(guess);
  if (!g) return false;
  const exact = answers.some((ans) => normalize(ans) === g);
  if (exact) return true;
  if (otherWords?.has(g)) return false;
  return answers.some((ans) => {
    const a = normalize(ans);
    if (!a) return false;
    const allowed = a.length <= 4 ? 0 : a.length <= 8 ? 1 : 2;
    return levenshtein(g, a) <= allowed;
  });
}

/** Avatar keys; rendered as Lucide icons by components/Avatar. */
export const AVATARS = [
  "cat", "dog", "bird", "fish", "rabbit", "squirrel", "turtle", "snail", "panda",
  "rocket", "flower", "sun", "moon", "star", "flame", "gem", "feather", "origami",
] as const;

/** Ends a sentence with a full stop unless it already ends with punctuation ("…SIX!" stays as it is). */
export function endSentence(text: string): string {
  const t = text.trimEnd();
  return /[.!?…]["'”’)]?$/.test(t) ? t : `${t}.`;
}

/** True when two labels read the same (a title song: film and song share a name). */
export function sameLabel(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
