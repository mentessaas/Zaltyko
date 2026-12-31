import type { Metadata } from "next";

import { AdminClubs } from "@/components/club/admin/AdminClubs";
import { clubLooks, clubPath } from "@/components/club/admin/looks";
import { StageHeader } from "@/components/club/EmptyStage";
import { loadDeskClubs } from "@/modules/admin-desk/application/desk";
import { agoText, clubsToHelp, planText, whereItIs } from "@/modules/admin-desk/domain/desk";
import { firstClubsPlacesLeft, FIRST_CLUBS_PLACES } from "@/modules/saas-billing/application/first-clubs";

import { requireAdminViewer } from "../viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Clubes | Zaltyko por dentro", robots: { index: false, follow: false } };

export default async function AdminClubsPage() {
  const { userId } = await requireAdminViewer();
  const now = new Date();
  const [clubs, left] = await Promise.all([loadDeskClubs(userId), firstClubsPlacesLeft()]);
  const looks = clubLooks(clubs);
  const help = new Set(clubsToHelp(clubs, now).map(({ id }) => id));
  return (
    <>
      <StageHeader of="club" title={clubs.length === 1 ? "Un club" : `${clubs.length} clubes`}>
        {left === null ? null : (
          <p className="mt-2 max-w-[20ch] text-lg leading-snug sm:max-w-[34ch]">
            {left === 1 ? "Queda 1" : `Quedan ${left}`} de las {FIRST_CLUBS_PLACES} plazas con seis meses gratis.
          </p>
        )}
      </StageHeader>
      <AdminClubs
        clubs={clubs.map((club) => ({
          id: club.id,
          name: club.name,
          look: looks.get(club.id)!,
          where: whereItIs(club, now),
          gymnasts: club.athletes,
          plan: planText(club.plan, now),
          seen: agoText(club.lastSeenAt, now),
          needsHelp: help.has(club.id),
          mine: club.mine,
          path: clubPath(club.id),
        }))}
      />
    </>
  );
}
