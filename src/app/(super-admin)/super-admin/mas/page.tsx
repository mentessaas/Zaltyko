import type { Metadata } from "next";
import Link from "next/link";

import { adminGroups } from "@/components/club/admin/sections";
import { ClubIcon } from "@/components/club/ClubIcon";
import { StageHeader } from "@/components/club/EmptyStage";
import { flag as directoryFlag } from "@/lib/directory/contracts";
import { getSuperAdminNavigation } from "@/lib/navigation/registry";

import { requireAdminViewer } from "../viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Más | Zaltyko por dentro", robots: { index: false, follow: false } };

/** What she opens now and then. What reads the old system says so. */
export default async function AdminMorePage() {
  await requireAdminViewer();
  // Its screen answers 404 while it is switched off.
  const items = getSuperAdminNavigation().filter(({ key }) => key !== "directory" || directoryFlag("admin"));
  return (
    <>
      <StageHeader of="horario" title="Lo demás" />
      <div className="mt-8 grid gap-10 lg:mt-10 lg:grid-cols-2 lg:gap-x-14">
        {adminGroups(items).map(({ title, about, items: screens }) => (
          <section key={title} aria-label={title} className="min-w-0">
            <h2 className="text-2xl font-bold">{title}</h2>
            {about ? <p className="mt-1 max-w-[56ch] text-club-soft">{about}</p> : null}
            <ul className="mt-2">
              {screens.map(({ key, label, href }) => (
                <li key={key} className="border-t border-club-line first:border-0">
                  <Link href={href} className="flex min-h-[58px] items-center justify-between gap-3 text-lg font-semibold underline-offset-4 hover:underline">
                    {label}
                    <ClubIcon name="siguiente" className="-rotate-90" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
