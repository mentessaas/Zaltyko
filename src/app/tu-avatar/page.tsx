import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { clubOf } from "@/app/entrenadora/_lib/coach-user";
import { CoachShell } from "@/components/club/coach/CoachShell";
import { MyAvatar } from "@/components/club/gymnast/MyAvatar";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { createClient } from "@/lib/supabase/server";
import { isCoachProfileAvailable } from "@/modules/coach-account/application/coach-profile";
import { COACH_HOME, COACH_PROFILE } from "@/modules/coach-account/domain/coach-account";
import { getMyAvatar } from "@/modules/gymnast-avatar/application/staff-avatar-service";
import { isStaffAvatarFlagOn, STAFF_AVATAR_PAGE } from "@/modules/gymnast-avatar/domain/staff-avatar";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu avatar", robots: { index: false } };

/** Where whoever coaches or runs a club makes and changes the drawing of themself. */
export default async function MyAvatarPage({ searchParams }: { searchParams: Promise<{ desde?: string }> }) {
  if (!isNewUiEnabled() || !isStaffAvatarFlagOn()) notFound();
  const fromProfile = (await searchParams).desde === "perfil";
  const supabase = await createClient(await cookies());
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/auth/login?next=${encodeURIComponent(fromProfile ? `${STAFF_AVATAR_PAGE}?desde=perfil` : STAFF_AVATAR_PAGE)}`);
  const [mine, club, profile] = await Promise.all([getMyAvatar(user.id), clubOf(user.id), isCoachProfileAvailable()]);
  if (!mine) notFound();
  const back = fromProfile && profile ? { href: COACH_PROFILE, label: "Volver a tu perfil" } : { href: club ?? COACH_HOME, label: "Volver" };

  return (
    <CoachShell active={null} tabs={false} email={user.email} club={club}>
      <Link href={back.href} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
        {back.label}
      </Link>
      <h1 className="mb-5 mt-1 text-[31px] font-bold lg:text-[44px]">Tu avatar</h1>
      <MyAvatar saved={mine.saved} stored={mine.stored} back={back.href} />
    </CoachShell>
  );
}
