"use client";
import { BOTTLE_TONES, TONE_INFO, normalizeTone } from "@/content/spin-bottle";
import type { ControllerProps, GameModule, OptionsFormProps } from "@/lib/types";
import { initState, onPlayerJoin, privateView, publicView, reduce, tick, type Options, type Priv, type Pub, type State } from "./logic";
import { Phone } from "./PaperPhone";
import { Screen } from "./TvScreen";

export type { Options, Priv, Pub, State } from "./logic";

const noop = () => {};

function Controller(props: ControllerProps<Pub, Priv>) {
  return <Phone {...props} isHost={false} hostAct={noop} together />;
}

/** Lobby: the host picks the mood. It stays fixed for the whole game. */
function OptionsForm({ value, onChange }: OptionsFormProps<Options>) {
  // Saved lobby options may still hold an old mood ("college", "office").
  const tone = normalizeTone(value.tone) ?? "family";
  return (
    <div className="space-y-2">
      <div className="text-sm font-semibold text-muted">Mood (fixed for the whole game)</div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Mood">
        {BOTTLE_TONES.map((t, i) => {
          const info = TONE_INFO[t];
          const on = tone === t;
          // An odd one out at the end takes the full row.
          const wide = i === BOTTLE_TONES.length - 1 && BOTTLE_TONES.length % 2 === 1;
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ ...value, tone: t })}
              className={`cut rounded-cut px-3 py-2.5 text-left ${wide ? "col-span-2" : ""} ${on ? "bg-ink text-bg" : "bg-paper text-ink"}`}
            >
              <div className="font-display text-p-body font-extrabold">
                {info.emoji} {info.label}
              </div>
              <div className={`text-p-note ${on ? "opacity-80" : "text-muted"}`}>{info.blurb}</div>
            </button>
          );
        })}
      </div>
      {TONE_INFO[tone].adult && (
        <p className="text-p-note text-muted">Adults only. No drinking, touching or sexual prompts, ever. A rare social dare may show up once per game; anyone can switch those off on their phone.</p>
      )}
    </div>
  );
}

const spinBottle: GameModule<State, Pub, Priv, Options> = {
  id: "spin-bottle",
  paper: true,
  tvPaper: true,
  defaultOptions: { tone: "family" },
  OptionsForm,
  init({ players, options }) {
    return initState(options.tone, players);
  },
  reduce(s, a, { players, now }) {
    return reduce(s, a, players, now);
  },
  tick(s, { now }) {
    return tick(s, now);
  },
  onPlayerJoin,
  publicView,
  privateView,
  Screen,
  Controller,
  Phone,
};

export default spinBottle;
