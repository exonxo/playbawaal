import Link from "next/link";
import type { ReactNode } from "react";
import { HostNotFound } from "@/components/illustrations/States";
import { paperButtonClass } from "@/components/paper/classes";

/** A code that doesn't lead to a party: malformed, unknown, or a host who never showed up. */
export function RoomNotFound({
  code,
  title = "No party with this code",
  children,
  big = false,
  action,
}: {
  code: string;
  title?: string;
  children?: ReactNode;
  /** TV size. */
  big?: boolean;
  /** Replaces the default "Enter a code" link. */
  action?: ReactNode;
}) {
  const shown = code.slice(0, 8);
  return (
    <div role="alert" className="m-enter flex min-h-[60vh] flex-col items-center justify-center px-2 text-center">
      <HostNotFound size={big ? 280 : 200} />
      <h1 className={`mt-4 font-extrabold ${big ? "text-p-show" : "text-p-title"}`}>{title}</h1>
      <p className={`mt-2 text-muted ${big ? "max-w-xl text-p-lead" : "max-w-sm text-p-body"}`}>
        {children ?? (
          <>
            We couldn’t find a party for <span className="break-all font-bold tracking-[0.2em] text-ink">{shown}</span>. Room codes are four letters. Check the code with your host.
          </>
        )}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {action ?? (
          <Link href="/join" className={paperButtonClass("turmeric", "lg")}>
            Enter a code
          </Link>
        )}
      </div>
    </div>
  );
}
