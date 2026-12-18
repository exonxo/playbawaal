import Link from "next/link";
import { PartyEnded as PartyEndedArt } from "@/components/illustrations/States";
import { paperButtonClass } from "@/components/paper/classes";

/** Shown when the host ends the party for everyone. The host's own screen says they ended it. */
export function PartyEnded({ asHost }: { asHost?: boolean }) {
  return (
    <main className="m-enter flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <PartyEndedArt size={200} />
      <h1 className="text-p-title font-extrabold">{asHost ? "You ended the party" : "The host ended the party"}</h1>
      <p className="max-w-sm text-p-body text-muted">
        {asHost ? "Everyone has been sent home. You can start a new party anytime." : "Thanks for playing! Ask your host for a new code next time."}
      </p>
      <Link href={asHost ? "/host" : "/"} className={`${paperButtonClass("turmeric", "lg")} mt-2`}>
        {asHost ? "Host dashboard" : "Back to home"}
      </Link>
    </main>
  );
}
