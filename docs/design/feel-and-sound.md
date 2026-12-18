# Feel, sound and readability: house rules

Working notes for the next wave (winner's moment, avatar sounds, motion). They are our own rules, informed by public game-feel, audio and game-UI references. Use the motion tokens in `src/components/paper/motion.ts` and the sound code in `src/lib/sfx.ts`. Don't add new one-off systems.

## 1. Feedback has three sizes

Every event gets a size first. The size decides how loud the screen and speakers get. Start with two or three effects per event, and add more only if the moment doesn't land.

| Size | Our events | Motion | Shake | Sound |
|---|---|---|---|---|
| Small | tap, select, card flip, tick, vote cast | quick press or pop, 120–180 ms | none | one short tick or pop |
| Medium | correct answer, player joins, turn passes to you, card reveal | pop with overshoot, about 250–400 ms, optional brief tint flash | light, about 0.3 of max | short two-note sound |
| Large | round winner, champion, Full House, Chor caught, game over | entrance-style sequence, confetti, number pop | strong, but only on TV/host | signature fanfare |

- **Routine actions stay small or silent.** If every tap is medium, nothing feels big.
- **No freeze frames.** Games pause on a big hit to make it land. We can't, because the game runs on several phones at once. Do it with local visuals only (a short hold in the animation) and never delay the game state.

## 2. Motion rules

- **Easing:**
  - overshoot (back-out) for things popping in
  - ease-out for things settling
  - ease-in only for the wind-up before a move
- **Squash pop:** scale to about 1.25 wide × 0.8 tall, then spring back to normal over about 180 ms with overshoot. Apply it to the drawing, never to the element that takes taps.
- **Shake:**
  - shake a wrapper with a CSS transform, never the layout
  - build it from a few summed sine waves, not random jumps each frame (random jitter looks like buzzing)
  - strength = intensity², fading linearly over about 0.8 s
  - cap it at about 12 px sideways, 8 px up and down and 3° of tilt
- **Flashes:** at most 3 big flashes per second (seizure safety). In reduced-motion mode, use a gentle colour tint instead of a flash.
- **Reduced motion:** no shake, no flashes, no confetti. Use a fade, and keep the content.
- **Settings:** if we ever add one, offer a "Screen shake" slider from 0 to 100% next to Reduce motion.
- **Testing:** fire the same event twice, 30 ms apart. Everything must end at rest, with no stuck scale or offset.

## 3. Sound rules

- **One master volume, then groups.** Route every sound through a master gain, then group gains: UI (taps), Game (game events), Signature (avatar sounds and fanfares). A sound that skips the master ignores mute: that's a bug.
- **Volume sliders feel right squared.** If we add one, gain = slider × slider, and exactly 0 means silence.
- **Headroom.** Keep peaks below full scale, and put one safety limiter (`DynamicsCompressorNode`) right before the output. It's a seatbelt, not a volume knob.
- **Loudness:**
  - **Phone:** louder and denser mix, since phone speakers are small.
  - **TV:** quieter overall, with more low end.
  - **Never stream-loud:** don't push everything to the max.
- **Variety without chaos.** For sounds that repeat (ticks, pops, card deals):
  - nudge the pitch randomly by up to about ±6% (one semitone)
  - nudge the volume by up to ±2 dB
  - never play the exact same variant twice in a row
  - cap overlapping copies at about 4
- **Ducking.** When a big sound plays (winner, champion), dip the other groups by about 12 dB over 0.25 s, then bring them back over 0.3–0.5 s. Faster sounds like pumping.
- **Timing.** Schedule sounds on the audio clock (`AudioContext.currentTime`), not on timers, so music-like sequences don't drift.
- **Who plays what.** Already the rule, and it stays: shared moments play once, on the TV (or on the host phone if there's no TV). Personal moments ("You're in!", your turn) play on your own phone.
- **Robustness.** Resume a suspended audio context after a tab switch or a phone lock. Never let a restart play a sound twice. Test that the signal reaches the master gain, not just that the function was called.

### Avatar signature sounds (next wave)

- **Length:** 300–600 ms. Long enough to recognise, short enough to repeat all night.
- **Melody:** each avatar gets a 2–4 note motif from one shared pentatonic scale, so any two sounds played together never clash.
- **Character:** each avatar also gets its own timbre (wave shape, attack, a small pitch bend), matched to its personality (Sheru low and bold, Chirpy high and quick).
- **Variants:** a short version for joins and taps, and a longer win version (the motif plus a resolve) for the champion moment.
- **Mood:** sad and nervous moods play the same motif slower, or a step lower. Don't make them a different sound.

## 4. Readability

- **TV text:** at least about 2.4% of screen height for anything a player must read from the sofa (26 px at 1080p). Body text on phones is at least 16 px.
- **Scaling:** text must survive 200% zoom without losing content.
- **Contrast:**
  - text at 4.5:1 or more
  - large text and key shapes at 3:1 or more
- **Colour alone never carries meaning.** Puno colours, Ludo pieces and team colours also need a symbol, label or shape.
- **Safe areas:** keep timers, codes and buttons inside `env(safe-area-inset-*)` on phones. Leave TV edges a margin for sets that crop the picture.
- **Room for longer words:** containers size to their content. Assume text can grow by about 30% (longer names, future languages).
- **Touch targets** are at least 44 × 44 px (our own standard).
- **Screen stack:** sheets and dialogs stack. Only the top one takes taps, and Back closes the top one.
- **Test sizes:** 360×740, 393×852 and 1080×2340 (phones), 1280×720 and 1920×1080 (TV). Check for clipping and sideways scroll at each.
