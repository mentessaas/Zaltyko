import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { FamilyShell } from "@/components/club/family/FamilyShell";
import { firstName } from "@/components/club/family/words";
import { FamilyGymnast } from "@/components/club/gymnast/FamilyGymnast";
import { theGymnast } from "@/components/club/gymnast/words";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { resolveFamilyPortalAccess } from "@/modules/family-portal/application/family-portal-access";
import { getFamilyHome } from "@/modules/family-portal/application/family-home";
import { isGymnastAvatarFlagOn } from "@/modules/gymnast-avatar/domain/gymnast-avatar";
import { OperationalError } from "@/modules/shared/domain/operational-error";

import { requireFamilyUser } from "../../../_lib/family-user";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Su gimnasta" };

/** Where a family makes and changes the gymnast of one of its girls. */
export default async function FamilyGymnastPage({ params }: { params: Promise<{ athleteId: string }> }) {
  const athleteId = z.guid().safeParse((await params).athleteId);
  if (!athleteId.success || !isNewUiEnabled() || !isGymnastAvatarFlagOn()) notFound();
  const profile = `/familia/gimnastas/${athleteId.data}`;
  const user = await requireFamilyUser(`${profile}/su-gimnasta`);

  let home: Awaited<ReturnType<typeof getFamilyHome>>;
  try {
    const access = await resolveFamilyPortalAccess({ userId: user.id });
    home = await getFamilyHome({ userId: user.id, access, athleteId: athleteId.data });
  } catch (error) {
    // Foreign, unknown and unlinked athletes all get the same 404.
    if (error instanceof OperationalError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  if (!home.avatar) notFound();
  const name = firstName(home.overview.athlete.displayName);

  return (
    <FamilyShell active="home" title={home.overview.organizationName} email={user.email}>
      <Link href={profile} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
        Volver a su perfil
      </Link>
      <h1 className="mb-5 mt-1 break-words text-[31px] font-bold lg:text-[44px]">
        {theGymnast(home.look)} de {name}
      </h1>
      <FamilyGymnast
        athleteId={athleteId.data}
        name={name}
        leotard={home.look}
        saved={home.avatar.look}
        shownToClub={home.avatar.shownToClub}
      />
    </FamilyShell>
  );
}
