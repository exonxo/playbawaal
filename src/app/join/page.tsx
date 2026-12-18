import type { Metadata } from "next";
import { Suspense } from "react";
import { JoinForm } from "./JoinForm";

export const metadata: Metadata = { title: "Join a party — BAWAAL" };

export default function JoinPage() {
  return (
    <Suspense>
      <JoinForm />
    </Suspense>
  );
}
