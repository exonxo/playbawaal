import type { Metadata } from "next";
import { TvScreen } from "./TvScreen";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  return { title: `TV · Room ${code.toUpperCase().slice(0, 8)} — BAWAAL` };
}

export default async function TvPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <TvScreen code={code.toUpperCase()} />;
}
