/**
 * Hand-written prompts for Spin the Bottle. These are the built-in deck (used when the AI is
 * off or slow) and the style examples the AI copies, so they set the quality bar for the game.
 *
 * Rules every prompt follows, in every tone:
 * - Only about the person who got picked. Never "tell us X's secret", never targets a named player.
 * - No touching or physical contact with anyone else; no sexual content, nudity or body parts.
 * - No bodies, weight or looks; no caste, religion, region or politics; no money or salary.
 * - No smoking or drugs, and never forced drinking.
 * - Nothing outside the room, nothing with heat, water, height or eating non-food.
 * - Phones only on the player's own phone, and they can always veto.
 * Kids and family also have no romance, dating, kissing or drinking. Adults (18+) may have flirting,
 * crushes, exes, kisses as a topic, dating disasters, mild innuendo, drinking stories and "take a sip
 * of your drink (any drink)"; the checks are in src/lib/suggest/bottle.ts.
 * "Social" dares (posting) exist only in the adults tone; the game shows at most one per game.
 */

export const BOTTLE_TONES = ["kids", "family", "adults"] as const;
export type BottleTone = (typeof BOTTLE_TONES)[number];

/** Moods that were merged into "adults" (Dec 2026). Saved games, library rows, settings and old
 *  clients may still send these, so every place that reads a mood goes through normalizeTone. */
const LEGACY_TONES: Record<string, BottleTone> = { college: "adults", office: "adults" };

export type BottleKind = "truth" | "dare";

export interface BottlePrompt {
  id: string;
  kind: BottleKind;
  text: string;
  /** Asks the player to post something on their own social media. Rare by design. */
  social?: boolean;
}

export const TONE_INFO: Record<BottleTone, { label: string; emoji: string; blurb: string; adult: boolean }> = {
  kids: { label: "Bacche", emoji: "🧒", blurb: "Silly dares, easy truths. Safe with little ones.", adult: false },
  family: { label: "Parivaar", emoji: "👨‍👩‍👧", blurb: "Cheeky but wholesome. Nani-approved.", adult: false },
  adults: { label: "Adults (18+)", emoji: "🔥", blurb: "Flirty, bold and funny. For grown-up friends.", adult: true },
};

type Deck = { truth: string[]; dare: string[]; social?: string[] };

const DECKS: Record<BottleTone, Deck> = {
  kids: {
    truth: [
      "If you could be any cartoon character for a day, who would you be?",
      "What's the silliest thing that ever made you laugh so hard you couldn't stop?",
      "Which vegetable would you ban from the whole world?",
      "If your pet (or dream pet) could talk, what would it complain about?",
      "What's the funniest thing a teacher ever said in class?",
      "If you were invisible for one hour, what would you do first?",
      "Which superhero power would be the most useless one to have?",
      "What's the weirdest food combination you secretly like?",
      "If you could swap lives with any grown-up here for a day, who? Why?",
      "What's one thing you pretend not to like, but actually love?",
      "What would you name a new flavour of ice cream?",
      "If you had a robot, what is the first chore you'd make it do?",
      "What's the best excuse you've ever given for not doing homework?",
      "Which animal do you think you'd be in a past life?",
      "If you ran the school for one day, what new rule would you make?",
      "Which cartoon character would be the worst babysitter?",
      "If you could only eat one food forever, what would it be?",
      "What's your signature dance move? Describe it, don't show it… yet.",
      "Who is the funniest person in your family, and why?",
      "If you could shrink to the size of an ant, where would you go first?",
    ],
    dare: [
      "Walk like a penguin across the room and back.",
      "Do your best monkey impression for 10 seconds.",
      "Say the alphabet backwards as fast as you can (Z, Y, X…).",
      "Talk like a robot until your next turn.",
      "Make the silliest face you can and hold it for 5 seconds.",
      "Sing 'Twinkle Twinkle' like an opera singer.",
      "Pretend to be a news reporter announcing that it's bedtime.",
      "Hop on one foot and count to 15.",
      "Act like a cat that just saw a cucumber.",
      "Do a slow-motion run across the room.",
      "Tell a joke. If nobody laughs, tell another one!",
      "Pretend the floor is lava and get to the nearest chair.",
      "Speak only in rhymes until your next turn.",
      "Show us your best superhero landing.",
      "Make animal sounds for three animals; everyone guesses which.",
      "Pretend to be a dinosaur ordering pizza.",
      "Do 5 jumping jacks while saying 'Bawaal!' each time.",
      "Act like a grandparent seeing a smartphone for the first time.",
      "Balance a cushion on your head and walk to the door.",
      "Be a mime stuck inside an invisible box for 10 seconds.",
    ],
  },
  family: {
    truth: [
      "What's the most dramatic thing you've done to get out of a family function?",
      "Which relative's WhatsApp forwards do you secretly enjoy?",
      "What's the one dish you claim you cooked but actually ordered?",
      "What's the silliest thing you got scolded for as a kid?",
      "Which Bollywood character are you, honestly?",
      "What's the worst gift you ever had to pretend to like?",
      "What is your most-used excuse to avoid a phone call?",
      "Which family tradition would you quietly cancel if you could?",
      "What's the longest you've gone without replying to the family group?",
      "If your life had a background song, what would play when you walk in?",
      "What's one thing you still can't do that everyone assumes you can?",
      "What's your most embarrassing school memory?",
      "Which TV serial have you watched way more of than you'd admit?",
      "What's the most useless thing you've ever bought online?",
      "If you could skip one festival chore forever, which one?",
      "Who in this family would win a reality show, and which show?",
      "What's the worst haircut you've ever had? Describe it fully.",
      "What's a 'rule' your parents made that you now follow yourself?",
      "What's your guilty-pleasure snack at 11 PM?",
      "What song do you sing loudest when you're alone at home?",
      "What's the biggest lie you told as a kid that you got away with?",
      "Rate your own driving out of 10. The room votes on whether you're lying.",
    ],
    dare: [
      "Give a 30-second wedding-sangeet speech for the snacks on the table.",
      "Do the full 'Good morning 🌸' uncle voice note, live.",
      "Do your best Bollywood villain laugh. The room rates it out of 10.",
      "Commentate the next 30 seconds of this room like a cricket match.",
      "Act out how you behave when the doorbell rings unexpectedly.",
      "Sell the nearest object to the room like a TV shopping channel host.",
      "Say a famous film dialogue in three different moods.",
      "Act like an aunty spotting someone she knows at a wedding.",
      "Hum a song with your mouth closed until someone guesses it.",
      "Do your best impression of yourself waking up on a Monday.",
      "Narrate what's happening right now like a nature documentary.",
      "Speak like a newsreader until your next turn.",
      "Show your best wedding baraat dance step for 10 seconds.",
      "Pitch a new family WhatsApp group name and defend it.",
      "Act out a TV-serial dramatic zoom: three slow head turns, with sound effects.",
      "Recite your favourite ad jingle from childhood.",
      "Give a two-line shayari about the snacks on the table.",
      "Pretend you are a tourist guide describing this room.",
      "Do a 15-second cooking show for making the perfect chai.",
      "Talk only in questions until your next turn.",
    ],
  },
  adults: {
    // The bolder Adults (18+) set: flirting, crushes, exes, kisses as a topic, dating disasters, mild
    // innuendo and drinking stories. Never explicit, never touching another player, never forced drinks.
    truth: [
      "Describe your first kiss in exactly three words. Then explain the worst one.",
      "What's the worst pickup line you've actually used? Say it to the room like you mean it.",
      "What's the cheesiest pickup line that has ever worked on you?",
      "Who here would you trust to set you up on a date, and why them?",
      "If you had to go on a date with someone in this room, who would plan the best one?",
      "What's the most embarrassing thing you've done after one drink too many?",
      "What's the boldest thing you've ever done to get someone's attention?",
      "Have you ever gone on a date just for the free food? Tell us everything.",
      "What's the longest you've spent researching a date before meeting them? Honest number.",
      "What's the most awkward way you've ever been rejected?",
      "What's the most awkward way you've ever turned someone down?",
      "What's your most toxic trait in a relationship? No humble-bragging.",
      "What's the biggest ick someone has given you on a date?",
      "What's a small green flag that makes you fall for someone instantly?",
      "What's your most 'situationship' moment? Be specific.",
      "Have you ever been jealous of a friend's date? What gave you away?",
      "What's the weirdest place you've ever had a kiss?",
      "Rate your own kissing out of 10. The room votes on whether you're lying.",
      "What's the worst thing an ex did that you can finally laugh about?",
      "What's the pettiest thing you've done after a breakup?",
      "Would you ever get back with an ex? What would they have to do?",
      "What's your go-to drink order, and what does it say about you?",
      "What's the most dramatic text you've sent after midnight that you regretted by morning?",
      "Never have I ever pretended to be taken to escape a conversation. Have you? Tell us.",
      "Never have I ever had a crush on a friend's sibling. True or false? Spill.",
      "What's the most romantic thing you've done that went completely wrong?",
      "Who in this room gives the best relationship advice, and what's the best they've given you?",
      "What tiny, weird thing makes you instantly crush on someone?",
      "What's the most embarrassing song you've ever dedicated to a crush?",
      "Have you ever had a crush on someone in this room? Yes or no is enough.",
      "What's your hottest take about dating apps?",
      "What's the boldest DM you've ever sent? How did it go?",
      "What's the worst excuse you've used to leave a date early?",
      "What's your love language, and how badly do you show it?",
      "What's the most embarrassing thing your parents caught you doing as a teenager?",
      "Who here would you call to rescue you from a terrible date?",
      "What's one thing you'd only confess after midnight? It's after midnight somewhere. Confess.",
      "What's the most out-of-character thing you've done for love?",
      "What's the most chaotic thing that's happened to you at a wedding after-party?",
      "Who was your most unexpected crush ever? Fictional characters count.",
      "What's the longest you've waited before replying, just to look busy?",
      "What's the most unhinged thing you've done to avoid running into an ex?",
      "What's the best flirting move you've seen work in real life?",
      "What's the most embarrassing thing in your search history this week? You can veto, but then you owe a dare.",
      "What's your most unhinged 2 AM Zomato order?",
      "What's the dumbest thing you've done to impress someone?",
      "Which group chat would cause the most chaos if it got leaked?",
      "What's the biggest red flag you have, honestly?",
      "What's the pettiest reason you've stopped following someone?",
      "If your life were a Netflix show, what would the episode about this year be called?",
      "What's a compliment you got years ago that you still think about?",
      "What's your most dramatic 'I'm never doing this again' moment?",
      "Which app would be the most embarrassing to show your screen time for?",
      "Which song do you have on repeat that you'd never admit to? Play 10 seconds of it.",
      "What's your camera-off activity during long calls? Be honest.",
      "What would make you quit a job on the spot? Hypothetically.",
    ],
    dare: [
      "Use your best pickup line on the whole room. Everyone rates it out of 10.",
      "Give a sincere compliment to the person on your right. They only have to say thanks.",
      "Take a sip of your drink (any drink) for each red flag you admit. Name at least two.",
      "Take a sip of your drink (any drink), then describe your last date in exactly ten words.",
      "Do your most dramatic 'one drink in at a sangeet' dance for 15 seconds.",
      "Act out your first kiss story using only two cushions. Keep it PG-13.",
      "Make a slow-motion romantic Bollywood hero entry into the room.",
      "Recreate your face when your crush finally texted back after three days.",
      "Give a 20-second dramatic breakup monologue to a pillow.",
      "Propose to the nearest cushion like it's the last scene of a Bollywood film.",
      "Ask anyone here for a slow dance. They can say no, and you must take it like a champ.",
      "Show the room your best 'come here' eyes for five seconds with a straight face.",
      "Let the room write your dating app bio in three lines. Read it out with full confidence.",
      "Show the last photo you took that you'd never use on a dating app. Veto allowed.",
      "Act out texting your crush: type, delete, retype, panic. 15 seconds.",
      "Flirt with the bottle for 15 seconds. Make it believable.",
      "Serenade the room with one line of the cheesiest love song you know.",
      "Give a 30-second TED talk called 'Why I Am Still Single' or 'How I Got So Lucky'.",
      "Narrate your love life as a nature documentary for 20 seconds.",
      "Act out a first date where everything goes wrong. Play both people.",
      "Rate your own flirting out of 10, then prove it on the bottle.",
      "Describe your ideal date using only Bollywood song titles.",
      "Show us 'you, one drink in', then 'you, three drinks in'. Acting only.",
      "Give your best 'I am totally fine, yaar' speech as your most tipsy self. Acting only.",
      "Wink at whoever is sitting opposite you and hold eye contact for five seconds. They can look away.",
      "Whisper the most romantic line you know to the bottle.",
      "Let the room pick a love song. Sing the chorus like it's your own sangeet.",
      "Say 'I love you' in three dramatic movie voices to your own phone camera.",
      "Pick someone here as your wingman for the rest of the game, and explain why.",
      "Confess one tiny lie you told on a first date, then take a sip of your drink (any drink).",
      "Do a red-flag ramp walk across the room, announcing one of your red flags at each step.",
      "Go on a terrible 20-second blind date with an empty chair. Play it straight.",
      "Make up a four-line love shayari for your favourite food.",
      "Do your best matrimonial ad for yourself. 20 seconds, full sales pitch.",
      "Re-enact the moment you got left on 'seen'.",
      "Give your most seductive weather report for tomorrow. Straight face.",
      "Read your last sent text out loud in your most flirty voice. You can veto one chat.",
      "Describe your type using only food items. The room guesses what you mean.",
      "Commentate the next 60 seconds of this party like a cricket match.",
      "Pitch a startup in 30 seconds. The room decides whether they'd invest ₹10.",
      "Show your 3rd most recent screenshot. You can veto one.",
      "Let the person on your left pick your phone wallpaper for the rest of the party.",
      "Do a dramatic movie-trailer voiceover about your morning today.",
      "Talk like a Bollywood hero in a slow-motion scene until your next turn.",
      "Roast yourself for 20 seconds. Nobody else is allowed to help.",
      "Freestyle-rap four lines about the last thing you ate.",
      "Read out your phone's last 3 autocorrect suggestions as a sentence.",
      "Present your weekend as a quarterly earnings report.",
      "Write your own resignation letter as a Bollywood dialogue and read it out.",
      "Do a LinkedIn-influencer-style speech, out loud, about losing at this game.",
      "Narrate this party like a true-crime documentary for 30 seconds.",
      "Act out the face you make when someone says 'quick call?'.",
    ],
    social: [
      "Post a story: “Just found out I'm the funniest person in this room.” Keep it up for 1 hour.",
      "Send a “Good morning 🌸🙏” image to your most active group chat. No explanation allowed.",
      "Change your WhatsApp 'About' to something the room picks (you can veto twice) for 24 hours.",
      "Post a story of your best 'thinking face' with the caption “Deep thoughts.” 1 hour minimum.",
      "Set a song the room picks as your Instagram profile song for a day.",
      "Post a story poll: “Am I the main character?” Show the results at the next party.",
      "Draft a LinkedIn post: “Thrilled to announce I lost at Spin the Bottle 🚀.” Post it or read it aloud; the room picks.",
      "Post a story: “Professional by day, Spin the Bottle champion by night.” 1 hour minimum.",
      "Post a story: “Accepting applications for a wingman.” Keep it up for 1 hour.",
      "Set your WhatsApp 'About' to “Professional overthinker” for 24 hours.",
    ],
  },
};

function build(tone: BottleTone): BottlePrompt[] {
  const deck = DECKS[tone];
  const out: BottlePrompt[] = [];
  deck.truth.forEach((text, i) => out.push({ id: `${tone}-t${i}`, kind: "truth", text }));
  deck.dare.forEach((text, i) => out.push({ id: `${tone}-d${i}`, kind: "dare", text }));
  (deck.social ?? []).forEach((text, i) => out.push({ id: `${tone}-s${i}`, kind: "dare", text, social: true }));
  return out;
}

export const BOTTLE_PROMPTS: Record<BottleTone, BottlePrompt[]> = {
  kids: build("kids"),
  family: build("family"),
  adults: build("adults"),
};

export function isBottleTone(v: unknown): v is BottleTone {
  return typeof v === "string" && (BOTTLE_TONES as readonly string[]).includes(v);
}

/** Any mood value (current or an old one like "college"/"office") as a current mood, or null. */
export function normalizeTone(v: unknown): BottleTone | null {
  if (typeof v !== "string") return null;
  if (isBottleTone(v)) return v;
  return Object.prototype.hasOwnProperty.call(LEGACY_TONES, v) ? LEGACY_TONES[v] : null;
}

/** Library categories that hold a mood's prompts: rows saved before the merge keep their old mood. */
export function toneCategories(tone: BottleTone): string[] {
  return [tone, ...Object.keys(LEGACY_TONES).filter((k) => LEGACY_TONES[k] === tone)];
}
