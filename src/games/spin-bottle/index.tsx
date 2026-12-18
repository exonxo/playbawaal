"use client";
import { useEffect, useState } from "react";
import { BOTTLE_TONES, TONE_INFO, normalizeTone, type BottleTone } from "@/content/spin-bottle";
import type { ControllerProps, GameModule, OptionsFormProps } from "@/lib/types";
import { initState, onPlayerJoin, privateView, publicView, reduce, tick, type Options, type Priv, type Pub, type State } from "./logic";
import { Phone } from "./PaperPhone";
import { Screen } from "./TvScreen";

export type { Options, Priv, Pub, State } from "./logic";

const noop = () => {};

function Controller(props: ControllerProps<Pub, Priv>) {
  return <Phone {...props} isHost={false} hostAct={noop} together />;
}

/** Set once the host confirms everyone is 18+, so the question is asked once per visit. */
let adultsConfirmed = false;

/** Lobby: the host picks the mood. It stays fixed for the whole game. Adults asks for an 18+ check. */
function OptionsForm({ value, onChange }: OptionsFormProps<Options>) {
  // Saved lobby options may still hold an old mood ("college", "office").
  const tone = normalizeTone(value.tone) ?? "family";
  // A saved Adults choice from an earlier visit is checked again too.
  const [asking, setAsking] = useState(() => tone === "adults" && !adultsConfirmed);
  // Until someone answers, a game can't start in Adults: hold the saved choice at Parivaar.
  useEffect(() => {
    if (tone === "adults" && !adultsConfirmed) onChange({ ...value, tone: "family" });
    // Only on first show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pick = (t: BottleTone) => {
    if (t === "adults" && !adultsConfirmed) {
      setAsking(true);
      return;
    }
    setAsking(false);
    onChange({ ...value, tone: t });
  };
  const confirm = () => {
    adultsConfirmed = true;
    setAsking(false);
    onChange({ ...value, tone: "adults" });
  };
  const cancel = () => {
    setAsking(false);
    if (tone === "adults") onChange({ ...value, tone: "family" });
  };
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
              onClick={() => pick(t)}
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
      {asking ? (
        <div role="alertdialog" aria-labelledby="sb-adults-q" aria-describedby="sb-adults-note" className="cut space-y-2 rounded-cut bg-paper p-3 text-ink">
          <p id="sb-adults-q" className="font-display text-p-lead font-extrabold">
            Everyone here is 18 or older?
          </p>
          <p id="sb-adults-note" className="text-p-note text-muted">
            Adults has flirting, crushes, exes and drinking stories. Never explicit, never touching anyone, never forced drinks.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" autoFocus onClick={confirm} className="cut rounded-cut bg-ink px-3 py-2.5 font-display font-extrabold text-bg">
              Yes
            </button>
            <button type="button" onClick={cancel} className="cut rounded-cut bg-paper px-3 py-2.5 font-display font-extrabold text-ink">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        TONE_INFO[tone].adult && (
          <p className="text-p-note text-muted">
            18+ only. Flirty and bold, but never explicit, never touching anyone and never forced drinks. A rare social dare may show up once per game; anyone can switch those off on their phone.
          </p>
        )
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
