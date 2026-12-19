"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/Header";
import { BusyPaperButton, PartyPost } from "@/components/loaders";
import { ProfileFields } from "@/components/ProfileForm";
import { loadIdentity, saveIdentity, type Identity } from "@/lib/usePlayerRoom";

export function JoinForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState((params.get("code") ?? "").replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 4));
  const [me, setMe] = useState<Identity | null>(null);
  const [error, setError] = useState<{ field: "code" | "name"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => setMe(loadIdentity()), []);

  function normalizeCode(raw: string) {
    return raw.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 4);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    const name = me.name.trim();
    const joinedCode = normalizeCode(codeInput.current?.value ?? code);
    if (joinedCode !== code) setCode(joinedCode);
    if (joinedCode.length !== 4) return setError({ field: "code", text: "The room code has 4 letters." });
    if (!name) return setError({ field: "name", text: "Please type your name." });
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${joinedCode}`);
      const data = await res.json();
      if (data.ended) {
        setBusy(false);
        return setError({ field: "code", text: "This party has ended." });
      }
      if (!data.exists) {
        setBusy(false);
        return setError({ field: "code", text: "No party with that code. Ask the host to check it." });
      }
    } catch {
      // Network hiccup: try connecting anyway.
    }
    saveIdentity({ ...me, name });
    router.push(`/room/${joinedCode}/play`);
  }

  return (
    <main className="min-h-dvh">
      <PartyPost open={busy} title="Getting your party ready." subtitle="Just rounding everyone up." />
      <div className="mx-auto flex w-full max-w-md flex-col px-4 py-4 sm:max-w-lg md:max-w-2xl lg:max-w-4xl lg:px-8 lg:py-8">
        <Logo />
        <form onSubmit={submit} className="mt-6 space-y-7 pb-2 lg:pb-0" noValidate>
          <div>
            <h1 className="text-p-show font-extrabold">Join the party</h1>
            <p className="mt-2 max-w-xl text-p-body text-muted">Ask the person who started the party for the 4-letter code.</p>
          </div>

          <div className="space-y-7 pb-4 lg:grid lg:grid-cols-2 lg:gap-10 lg:gap-y-7 lg:space-y-0 lg:pb-0">
            <div>
              <label htmlFor="room-code" className="font-display text-p-lead font-extrabold">
                Room code
              </label>
              <div className={`relative mt-2 ${error?.field === "code" ? "shake" : ""}`} onClick={() => codeInput.current?.focus()}>
                <input
                  id="room-code"
                  ref={codeInput}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 4));
                    setError(null);
                  }}
                  autoCapitalize="characters"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  inputMode="text"
                  aria-describedby={error?.field === "code" ? "join-error" : undefined}
                  aria-invalid={error?.field === "code"}
                  className="peer absolute inset-0 h-full w-full cursor-text opacity-0"
                />
                <div className="grid grid-cols-4 gap-2.5 rounded-[1.1rem] outline-offset-[5px] peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-[var(--blue)] md:gap-3" aria-hidden>
                  {[0, 1, 2, 3].map((i) => {
                    const ch = code[i];
                    const active = i === Math.min(code.length, 3);
                    return (
                      <div
                        key={i}
                        className={`well font-display flex aspect-[4/5] items-center justify-center text-[2.75rem] font-extrabold transition-transform duration-200 md:text-[3rem] ${
                          ch ? "lit !border-edge-strong !bg-turmeric text-[#1e1a17]" : active ? "!border-edge-strong" : ""
                        } ${error?.field === "code" ? "!border-vermilion" : ""}`}
                        style={{ transform: ch ? `rotate(${[-2, 1.5, -1, 2][i]}deg)` : undefined }}
                      >
                        {ch ?? <span className={`h-1 w-6 rounded-full ${active ? "bg-ink" : "bg-ink/20"}`} />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <ProfileFields
              me={me}
              onChange={(next) => {
                setMe(next);
                if (error?.field === "name") setError(null);
              }}
            />
          </div>

          {/* Pinned to the bottom on phones (the sticker grid pushes it below the fold); the error sits right above it. */}
          <div className="sticky bottom-0 z-20 -mx-4 space-y-2 border-t-[1.5px] border-edge bg-bg px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-10px_20px_-14px_rgb(var(--shadow-rgb)/0.45)] lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
          {error && (
            <div id="join-error" role="alert" className="rounded-cut border-[1.5px] border-vermilion bg-card px-4 py-2.5 font-semibold text-vermilion">
              {error.text}
            </div>
          )}
          <BusyPaperButton
            type="submit"
            size="lg"
            className="w-full lg:max-w-sm"
            disabled={!me}
            loading={busy}
            busyLabel="Joining party…"
            helper="Saving your seat. Just a second!"
          >
            Join party
          </BusyPaperButton>
          </div>
        </form>
      </div>
    </main>
  );
}
