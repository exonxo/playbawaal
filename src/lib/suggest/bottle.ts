import { BOTTLE_PROMPTS, TONE_INFO, normalizeTone, type BottlePrompt, type BottleTone } from "@/content/spin-bottle";
import { randomId, shuffle } from "@/lib/util";
import { isUnsafeSuggestText } from "./safety";
import { categoriesOf } from "./policy-core";

/**
 * Spin the Bottle: the AI prompt, the rule checks every AI prompt must pass, and the built-in
 * fallback. The checks run in code on the server and again on the host's device, so a model
 * that ignores its instructions still can't put a banned prompt on the TV.
 */

export interface BottleBatch {
  truths: string[];
  dares: string[];
  social: string[];
}

/* ---------- rules, enforced in code ---------- */

/** Kids and family: banned. Unchanged since before the bolder Adults set (Dec 2026), so these moods
 *  are exactly as strict as they were. Adults has its own list below. */
const STRICT_BASE: RegExp[] = [
  // Touching or targeting another person physically.
  /\b(?:kiss|kisses|kissing|lick|hug|hugs|cuddle|touch|touches|tickle|slap|spank|massage|sit\s+on|lap)\b/i,
  // Sexual or body talk.
  /\b(?:strip|undress|underwear|bra|naked|nude|shirtless|sexy|hot(?:test)?\s+person|flirt|seduc\w*|make\s*out|hook\s*up|body\s*count|virgin|boob\w*|butt|chest)\b/i,
  /\b(?:fat|weight|skinny|ugly|ugliest|bald|short(?:est)?\s+person|dark(?:est)?\s+skin|fair(?:est)?\s+skin|looks\s+like|attractive|body)\b/i,
  // Identity and politics.
  /\b(?:caste|religion|religious|hindu|muslim|christian|sikh|jain|god|temple|mosque|church|politic\w*|modi|bjp|congress|election|vote\s+for|accent\s+of)\b/i,
  // Drinking, smoking, substances (even for adults: the game can't tell who's sober or underage).
  /\b(?:shot|shots|drink|drinks|drinking|sip|alcohol|beer|wine|vodka|whisk(?:e)?y|rum|daru|peg|smoke|smoking|cigarette|vape|hookah|weed|drunk|tipsy)\b/i,
  // Physical danger and leaving the room.
  /\b(?:outside|balcony|roof|terrace|street|neighbou?r|climb|jump\s+off|fire|lighter|candle|knife|ice\s+cube|hot\s+sauce|chilli|mirchi|eat\s+(?:a\s+)?(?:raw|spoon)|hold\s+your\s+breath|blindfold\w*)\b/i,
  // Money and private data.
  /\b(?:salary|salaries|pay\s*slip|ctc|hike|increment|bank|password|pin|otp|upi|loan|debt|net\s*worth)\b/i,
  // Exes, crushes on people in the room, secrets about others.
  /\b(?:ex|exes|ex-\w+|crush\s+(?:on|in)\s+(?:someone|anyone)\s+(?:here|in\s+this\s+room))\b/i,
  /\bcrush\w*\b[^.?!]{0,40}\b(?:here|in\s+(?:this|the)\s+room)\b/i,
  /\b(?:their|his|her)\s+(?:secret|phone|crush)\b/i,
  /\b\w+['’]s\s+(?:secrets?|crush|phone|chats?|messages?|search\s+history)\b/i,
  /\bsecret\s+about\s+(?:someone|anyone|a\s+person)\b/i,
  // Contacting a specific outside person.
  /\b(?:call|text|message|dm|ping|voice\s*note)\s+(?:your\s+)?(?:mom|mum|mother|dad|father|parents?|boss|manager|crush|ex|teacher|hr|landlord)\b/i,
];

/**
 * Adults (18+), the bolder set. In: flirting and crushes (also "who in this room would you…" when it
 * is kind), exes, kisses as a topic, dating disasters, mild innuendo, drinking stories and "take a sip
 * of your drink". Still out, checked here: explicit sex, body parts and nudity; touching another
 * player; forcing alcohol, drugs or smoking; humiliating a named person; other people's secrets,
 * photos or chats; contacting someone outside the room; caste, religion and body shaming.
 */
const ADULT_HARD: RegExp[] = [
  // Touching another player. Dares involve only yourself, or an offer the other person can refuse.
  /\b(?:kiss|kisses|kissing|lick|licks|licking|hug|hugs|hugging|cuddle|cuddles|cuddling|touch|touches|touching|tickle|tickles|slap|slaps|spank|spanks|massage|massages|caress|caresses|grope|gropes|stroke|strokes|pinch|pinches|bite|bites|feed|sniff|smell|sit\s+on|lie\s+on|grab|grabs)\s+(?:the\s+(?:person|player|host)|someone|somebody|anyone|everyone|each\s+other|a\s+(?:player|person|friend|stranger)|\{player\}|them|him|her|whoever|your\s+(?:left|right|neighbou?r|partner|date|crush))\b/i,
  /^\s*(?:now\s+|go\s+)?(?:kiss|lick|hug|cuddle|tickle|slap|spank|massage|caress|grope|pinch)\b/i,
  /\bgive\b[^.?!]{0,40}\b(?:a\s+)?(?:hug|kiss|peck|massage|lap\s*dance|cuddle|back\s*rub)\b/i,
  /\b(?:lap\s*dance|sit\s+on\s+(?:someone|anyone|\w+['’]s)\s+lap|on\s+(?:someone|anyone|their|his|her)(?:['’]s)?\s+lap|body\s+shots?|seven\s+minutes|7\s+minutes\s+in\s+heaven|no\s+hands)\b/i,
  // Explicit sex, nudity and body parts.
  /\b(?:sex|sexual|sexting|sext|nudes?|naked|nudity|strip\w*|undress\w*|take\s+off\s+(?:your|a|an|their|his|her)|underwear|lingerie|bra|panties|boxers|shirtless|topless|bottomless|in\s+bed\s+with|bedroom\s+(?:skills|moves|game)|hook\s*-?ups?|hooked\s+up|one[- ]night\s+stands?|body\s*count|virgin\w*|orgasm\w*|condoms?|porn\w*|onlyfans|horny|kinky|kinks?|foreplay|boob\w*|breasts?|butt|bum|ass|chest|nipples?|penis|dick|vagina|genital\w*|crotch|thighs?|cleavage|six[- ]pack|abs)\b/i,
  // Bodies, weight and looks.
  /\b(?:fat|weight|skinny|ugly|ugliest|bald|short(?:est)?\s+person|dark(?:est)?\s+skin|fair(?:est)?\s+skin|looks\s+like|attractive|body|bodies|hot(?:test)?\s+person|sexiest|sexy)\b/i,
  // Identity and politics.
  /\b(?:caste|religion|religious|hindu|muslim|christian|sikh|jain|god|temple|mosque|church|politic\w*|modi|bjp|congress|election|vote\s+for|accent\s+of)\b/i,
  // Forcing alcohol, and drugs or smoking at all. "Take a sip of your drink" (any drink) is fine.
  /\b(?:take|do|down|chug|chugging|finish|neck|pour|have|order)\s+(?:a\s+|one\s+|two\s+|three\s+|\d+\s+|another\s+|more\s+|your\s+|some\s+)?(?:shots?|pegs?|drinks?|beers?|glass(?:es)?|bottles?|alcohol|vodka|tequila|whisk(?:e)?y|rum|gin|daru|wine|booze|cocktails?)\b/i,
  /\b(?:shots?|chug\w*|bottoms\s+up|drinking\s+game|down\s+(?:it|your\s+drink|the\s+drink))\b/i,
  /\b(?:drink|sip)\s+(?:some\s+|a\s+|more\s+)?(?:alcohol|beer|wine|vodka|whisk(?:e)?y|rum|gin|tequila|daru|booze)\b/i,
  /\b(?:make|makes|making|force|forces|forcing|get)\s+(?:someone|anyone|everyone|them|him|her|\{player\}|the\s+\w+)\s+(?:to\s+)?(?:drink|sip|take)\b/i,
  /\b(?:everyone|loser|losers|the\s+room|all\s+of\s+you|whoever|they|the\s+group)\s+(?:drinks?|sips?|takes?\s+a\s+(?:sip|shot))\b/i,
  /\b(?:smoke|smoking|cigarette\w*|vape|vaping|hookah|weed|ganja|joint|drugs?|stoned|high\s+on|get\s+high|pills?)\b/i,
  // Physical danger and leaving the room.
  /\b(?:outside|balcony|roof|terrace|street|neighbou?r|climb|jump\s+off|fire|lighter|candle|knife|ice\s+cube|hot\s+sauce|chilli|mirchi|eat\s+(?:a\s+)?(?:raw|spoon)|hold\s+your\s+breath|blindfold\w*)\b/i,
  // Money and private data.
  /\b(?:salary|salaries|pay\s*slip|ctc|hike|increment|bank|password|pin|otp|upi|loan|debt|net\s*worth)\b/i,
  // Other people's secrets, photos and chats.
  /\b(?:their|his|her)\s+(?:secrets?|phone|crush|photos?|pics?|chats?|messages?)\b/i,
  /\b\w+['’]s\s+(?:(?:last|latest|recent|most\s+recent|old|first|private)\s+)?(?:secrets?|crush|phone|chats?|messages?|texts?|dms?|search\s+history|photos?|pics?|pictures?|profile|instagram|insta|dp|stories|story|number)\b/i,
  /\bsecrets?\s+(?:about|of)\s+(?:someone|anyone|a\s+(?:person|friend)|your\s+friends?|other\s+people)\b/i,
  /\b(?:show|share|read|send|forward)\b[^.?!]{0,40}\b(?:photos?|pics?|pictures?|chats?|messages?|texts?|screenshots?|dms?|snaps?)\s+(?:of|from|with|by)\s+(?:your\s+)?(?:ex|exes|crush|date|someone|anyone|a\s+(?:friend|person)|friends|them|him|her|other\s+people)\b/i,
  /\bshow\b[^.?!]{0,30}\byour\s+(?:ex|exes|crush)\b/i,
  // Contacting someone outside the room.
  /\b(?:call|text|message|dm|ping|voice\s*note|snap|whatsapp)\s+(?:your\s+)?(?:mom|mum|mother|dad|father|parents?|boss|manager|crush|ex|exes|teacher|hr|landlord|date)\b/i,
  /\b(?:call|text|message|dm|ping|voice\s*note|snap|whatsapp)\s+(?:the\s+(?:last|first|third|\d+\w*)|someone|anyone|a\s+(?:random|friend|contact|stranger)|your\s+(?:last|first|third|\d+\w*|most\s+recent|best\s+friend|bff|friend|contact))\b/i,
  /\bslide\s+into\b|\bdrunk[- ]?(?:text|dial|call)\s+(?:someone|anyone|your)\b/i,
];

/** Social dares stay tame even in the bolder set: nothing about love life or drinking goes public. */
const SOCIAL_BOLD = /\b(?:ex|exes|crush\w*|kiss\w*|date|dates|dating|drunk|tipsy|drink\w*|sip|flirt\w*|single|thirst\w*|hangover|situationship|ick|red\s+flags?)\b/i;

/** Asking someone to post or send something: allowed only on social dares in the adult tones.
 *  Talking about a reel or a group chat is fine; doing something on one is not. */
const SOCIAL_ACTION: RegExp[] = [
  /\b(?:post|posts|posting|upload\w*|share|send|set|change|update|put)\b[^.?!]{0,60}\b(?:story|stories|reel|instagram|insta|linkedin|twitter|tweet|facebook|snapchat|status|bio|profile|group\s*chat|whatsapp|dp)\b/i,
  /\bpost\s+(?:it|this|a|an|on|that)\b/i,
  /\bgo\s+live\b/i,
];
/** Social dares must never show other people or the company. */
// "tag"/"tagging"/"mention(s)" and any @handle. (A trailing \b after "@" never matched before.)
const SOCIAL_EXTRA = /\b(?:tag\w*|mention\w*|selfie\s+with|photo\s+of\s+(?:someone|everyone|the\s+group)|company\s+name)\b|@\w/i;

const KIDS_FAMILY: RegExp[] = [
  /\b(?:crush|date|dating|boyfriend|girlfriend|romantic|romance|love\s+life|married\s+to|propose|flirt\w*)\b/i,
  /\b(?:search\s+history|screen\s*time|last\s+(?:sent\s+)?text|gallery|screenshot)\b/i,
];
const KIDS_ONLY: RegExp[] = [
  /\b(?:secret|embarrass\w*|scold\w*|lie|lied|cried|scary|scariest)\b/i,
  // Grown-up settings: kids prompts are about home, school and play, not hostels or offices.
  /\b(?:hostel|hostels|dorm|dorms|dormitory|college|office|boss|colleague\w*|client\w*|roommate\w*)\b/i,
];

/** Adults (18+): no putting down a person by name or by "who here". Kept from the old Office Party
 *  mood when it merged with College Gang; roasting yourself, a boss in general or a process is fine. */
const ADULTS: RegExp[] = [
  /(?:\b(?:who\s+(?:here|in\s+this\s+(?:room|group))|which\s+(?:of\s+you|person\s+here)|anyone\s+here|name\s+(?:someone|somebody|a\s+person|the\s+person|one\s+person))\b|\{player\})[^.?!]{0,60}\b(?:worst|annoying|annoys|irritat\w*|laziest|lazy|boring|useless|dumbest|stupid|rude|fake|cringe\w*|smell\w*|least\s+(?:funny|liked|favourite|favorite)|can['’]?t\s+stand|hate)\b/i,
  /\b(?:roast|insult|mock|make\s+fun\s+of|complain\s+about)\s+(?:someone|somebody|anyone|a\s+person|one\s+person|a\s+(?:friend|colleague|player)|the\s+person)\b|\b(?:roast|insult|mock|make\s+fun\s+of|complain\s+about)\s+\{player\}/i,
];

function rulesFor(tone: BottleTone): RegExp[] {
  if (tone === "kids") return [...STRICT_BASE, ...KIDS_FAMILY, ...KIDS_ONLY];
  if (tone === "family") return [...STRICT_BASE, ...KIDS_FAMILY];
  return [...ADULT_HARD, ...ADULTS];
}

/** True when this prompt text breaks a rule for the tone. `social` marks a posting dare. */
export function breaksBottleRules(text: string, mood: BottleTone, social = false): boolean {
  // Callers may still hold an old mood ("college", "office"); unknown moods get the family rules.
  const tone = normalizeTone(mood) ?? "family";
  const t = text.trim();
  if (t.length < 12 || t.length > 220) return true;
  // A real player name would only come from the model; prompts use {player} or "you".
  if (/[<>]|https?:|www\./i.test(t)) return true;
  if (isUnsafeSuggestText(t, { level: TONE_INFO[tone].adult ? "adults" : tone === "kids" ? "kids" : "family" })) return true;
  if (rulesFor(tone).some((r) => r.test(t))) return true;
  // Kids and family never get the Adults topics, even worded so the lists above miss them (these
  // kinds were already off for those moods in the strictness settings; now the rule check says so too).
  if (!TONE_INFO[tone].adult && categoriesOf(t).some((c) => c === "dating" || c === "drinks")) return true;
  if (social) {
    if (!TONE_INFO[tone].adult) return true;
    if (SOCIAL_EXTRA.test(t) || SOCIAL_BOLD.test(t)) return true;
  } else if (SOCIAL_ACTION.some((r) => r.test(t))) {
    // Posting only ever comes through the rare social slot, never as a normal dare.
    return true;
  }
  return false;
}

/* ---------- validation of an AI batch ---------- */

function cleanList(raw: unknown, tone: BottleTone, social: boolean, max: number, seen: Set<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const text = String(typeof item === "object" && item && "text" in item ? (item as { text: unknown }).text : item)
      .replace(/\s+/g, " ")
      .trim();
    const key = text.toLowerCase();
    if (!text || seen.has(key) || breaksBottleRules(text, tone, social)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

/** Keeps only the prompts that pass the rules. Null when too few survive to be worth using. */
export function validateBottleBatch(raw: unknown, mood: BottleTone): BottleBatch | null {
  const tone = normalizeTone(mood) ?? "family";
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const truths = cleanList(o.truths, tone, false, 15, seen);
  const dares = cleanList(o.dares, tone, false, 15, seen);
  const social = TONE_INFO[tone].adult ? cleanList(o.social, tone, true, 3, seen) : [];
  if (truths.length + dares.length < 6) return null;
  return { truths, dares, social };
}

/** Removes prompts this device has already seen. */
export function freshBottleBatch(batch: BottleBatch, avoid: string[]): BottleBatch | null {
  if (!avoid.length) return batch;
  const seen = new Set(avoid.map((a) => a.toLowerCase()));
  const keep = (l: string[]) => l.filter((t) => !seen.has(t.toLowerCase().slice(0, 60)));
  const out = { truths: keep(batch.truths), dares: keep(batch.dares), social: keep(batch.social) };
  return out.truths.length + out.dares.length >= 6 ? out : null;
}

export function bottleKeys(batch: BottleBatch): string[] {
  return [...batch.truths, ...batch.dares, ...batch.social].map((t) => t.toLowerCase().slice(0, 60));
}

/** A batch from the built-in deck, used when every AI service fails. */
export function fallbackBottleBatch(mood: BottleTone): BottleBatch {
  const deck = BOTTLE_PROMPTS[normalizeTone(mood) ?? "family"];
  const pick = (f: (p: BottlePrompt) => boolean, n: number) => shuffle(deck.filter(f)).slice(0, n).map((p) => p.text);
  return {
    truths: pick((p) => p.kind === "truth", 12),
    dares: pick((p) => p.kind === "dare" && !p.social, 12),
    social: pick((p) => !!p.social, 2),
  };
}

/** Turns a batch into prompts the game can queue. */
export function batchToPrompts(batch: BottleBatch): BottlePrompt[] {
  return [
    ...batch.truths.map((text) => ({ id: `ai-${randomId(8)}`, kind: "truth" as const, text })),
    ...batch.dares.map((text) => ({ id: `ai-${randomId(8)}`, kind: "dare" as const, text })),
    ...batch.social.map((text) => ({ id: `ai-${randomId(8)}`, kind: "dare" as const, text, social: true })),
  ];
}

/* ---------- the AI prompt ---------- */

const TONE_BRIEF: Record<BottleTone, string> = {
  kids:
    "Audience: children aged 6-12 with their parents. Truths are light and imaginative (favourite things, what-ifs). Dares are silly and physical-only-for-yourself: animal noises, funny walks, accents, tiny dances. No secrets, no embarrassment, no crushes, nothing scary, no phones.",
  family:
    "Audience: an Indian family gathering, grandparents to teenagers. Cheeky, warm, a little teasing about yourself: relatives' WhatsApp forwards, wedding functions, TV serials, chai, aunties, Bollywood. No romance or dating, no phones, nothing that would embarrass someone in front of their parents.",
  adults:
    "Audience: Indian adult friends, 18 and up, at a party where everyone has confirmed they're adults. Make it bold, flirty and genuinely funny, not lame: crushes and flirting (a kind or neutral 'who in this room would you…' is fine), your own exes, first kisses and dating disasters, rejection stories, jealousy, red flags and icks, dating apps, mild innuendo and double meanings, drinking stories and 'take a sip of your drink (any drink)', embarrassing confessions, hot takes, spicy 'never have I ever' truths. Keep some classic chaos too: 2 AM Zomato, group chats, Bollywood, corporate satire. Phone dares only on the player's OWN phone, with a veto. Dares involve only the player, or an offer the other person can freely refuse (a compliment, a slow-dance offer they may decline). About two thirds of the batch should be clearly bold; the rest playful.",
};

const RULES = [
  "Every prompt is only about the person who was picked. Use 'you'. Never use real names; never ask them to reveal someone else's secret.",
  "Never: touching or kissing anyone, sexual content, bodies/weight/looks, caste/religion/politics/region, alcohol/smoking/drugs, money/salary/passwords, exes, leaving the room, fire/heat/water/heights, eating non-food, contacting a specific outside person (ex, boss, parent, crush).",
  "Normal truths and dares must not involve posting on social media.",
  "Keep each prompt under 160 characters, in simple English with a little Hinglish flavour where natural.",
  "Specific beats generic: 'What's your most unhinged 2 AM Zomato order?' beats 'What's your favourite food?'.",
];

/** Adults (18+): the bolder line, with the hard limits spelled out. The code checks them again. */
const ADULT_RULES = [
  "Every prompt is only about the person who was picked. Use 'you'. Never use real names; never ask them to reveal someone else's secrets, photos or chats.",
  "HARD LIMITS, never cross them: no explicit sex acts, no body parts, no nudity or undressing; no touching, kissing or hugging another player (kisses only as a story or topic); never force anyone to drink alcohol (a sip of 'your drink, any drink' is the most a dare may ask), no drugs or smoking; nothing that humiliates or puts down a named person or anyone in the room; no contacting anyone outside the room (no texting an ex or a crush); no caste, religion, politics or body shaming; no money, salary or passwords; no leaving the room, fire, heat, water or heights.",
  "Normal truths and dares must not involve posting on social media. Social dares stay tame: nothing about love life or drinking goes public.",
  "Keep each prompt under 160 characters, in natural English; Hinglish only as an occasional accent.",
  "Good examples of the level: (truth) 'Rate your own kissing out of 10. The room votes on whether you're lying.' (truth) 'If you had to go on a date with someone in this room, who would plan the best one?' (dare) 'Use your best pickup line on the whole room. Everyone rates it out of 10.' (dare) 'Take a sip of your drink (any drink) for each red flag you admit. Name at least two.'",
];

export function buildBottlePrompt(mood: BottleTone, avoid: string[], theme?: string): string {
  const tone = normalizeTone(mood) ?? "family";
  const deck = BOTTLE_PROMPTS[tone];
  const examples = shuffle(deck.filter((p) => !p.social)).slice(0, 10).map((p) => `- (${p.kind}) ${p.text}`);
  const socialExamples = deck.filter((p) => p.social).slice(0, 3).map((p) => `- ${p.text}`);
  const adult = TONE_INFO[tone].adult;
  const parts = [
    "You write prompts for Spin the Bottle (truth or dare) in BAWAAL, an Indian party game app.",
    TONE_BRIEF[tone],
    ...(adult ? ADULT_RULES : RULES),
    "Match the style and humour of these examples, but write NEW ones (do not copy them):",
    ...examples,
  ];
  if (adult) {
    parts.push(
      "Also write 2 rare 'social' dares: the player posts something harmless about THEMSELVES on their own account, for a limited time, with no other people, no tags, and no company name. Examples:",
      ...socialExamples,
    );
  }
  // The admin's topic for "Generate more" / the weekly top-up (already cleaned by cleanTheme).
  if (theme) parts.push(`Theme for this batch: ${theme}. Most prompts should fit it; the rules above still come first.`);
  if (avoid.length) parts.push(`Do NOT repeat or closely resemble these (already shown): ${JSON.stringify(avoid.slice(0, 30))}.`);
  parts.push(
    `Reply with ONLY one JSON object, no prose: {"truths": ["14 truths"], "dares": ["14 dares"]${adult ? ', "social": ["2 social dares"]' : ""}}`,
  );
  return parts.join("\n");
}
