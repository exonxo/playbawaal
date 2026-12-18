import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { findOwnRoom } from "@/lib/rooms";
import { getUser } from "@/lib/supabase/server";
import { HostScreen } from "./HostScreen";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  return { title: `Hosting room ${code.toUpperCase().slice(0, 8)} — BAWAAL` };
}

export default async function HostRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = raw.toUpperCase();
  let defaultName = "";
  let ownerAuthId: string | null = null;
  let accountEmail: string | null = null;
  if (isSupabaseConfigured) {
    const user = await getUser();
    if (!user) redirect(`/login?next=/room/${code}/host`);
    if (!(await findOwnRoom(code, user.id))) redirect("/host");
    ownerAuthId = user.id;
    accountEmail = user.email ?? null;
    const full = (user.user_metadata?.full_name ?? user.user_metadata?.name ?? "") as string;
    defaultName = full.split(" ")[0]?.slice(0, 16) ?? "";
  }
  return <HostScreen code={code} defaultName={defaultName} ownerAuthId={ownerAuthId} accountEmail={accountEmail} />;
}
