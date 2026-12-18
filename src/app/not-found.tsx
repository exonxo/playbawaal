import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";
import { HostNotFound } from "@/components/illustrations/States";
import { paperButtonClass } from "@/components/paper/classes";

export const metadata: Metadata = { title: "Page not found — BAWAAL" };

/** Any address that isn't a page: a branded 404 with a way home. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col">
      <Header />
      <div className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-10 lg:max-w-lg">
        <div className="cut w-full rounded-[24px] bg-card p-6 text-center sm:p-8">
          <HostNotFound size={200} className="mx-auto" />
          <p className="mt-3 text-p-note font-bold uppercase tracking-[0.2em] text-turmeric-ink">Error 404</p>
          <h1 className="mt-1 text-p-title font-extrabold lg:text-4xl">This page isn’t here</h1>
          <p className="mt-2 text-p-body text-muted">The link may be old or mistyped. The party is back home.</p>
          <div className="mt-6 grid gap-2">
            <Link href="/" className={`${paperButtonClass("turmeric", "lg")} w-full`}>
              Back to home
            </Link>
            <Link href="/join" className="inline-flex min-h-11 w-full items-center justify-center rounded-cut px-4 font-semibold underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink">
              Have a code? Join the party
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
