import type { Metadata } from "next";
import { PlayerScreen } from "./PlayerScreen";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  return { title: `Room ${code.toUpperCase().slice(0, 8)} — BAWAAL` };
}

export default async function PlayPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PlayerScreen code={code.toUpperCase()} />;
}
