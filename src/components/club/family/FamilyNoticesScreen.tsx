import type { FamilyNoticesAcademy } from "@/modules/family-access/application/family-notice-reads";

import { FamilyNotices } from "./FamilyNotices";
import { FamilyShell } from "./FamilyShell";
import { NoFamily } from "./NoFamily";
import { agoName, asked, hourOf, noticeTitle } from "./words";

interface FamilyNoticesScreenProps {
  user: { id: string; email: string | null };
  academies: FamilyNoticesAcademy[];
}

/** Server-only: the dates are written here, with the calendar of each club. */
export function FamilyNoticesScreen({ user, academies }: FamilyNoticesScreenProps) {
  const now = new Date();
  const unread = academies.flatMap(({ notices }) => notices).filter(({ readAt }) => !readAt).length;
  return (
    <FamilyShell
      active="notices"
      title={academies.length === 1 ? academies[0]!.organizationName : null}
      email={user.email}
    >
      {academies.length ? (
        <>
          <h1 className="mb-4 mt-4 text-[31px] font-bold lg:text-[40px]">
            {unread ? (unread === 1 ? "Tienes un aviso nuevo" : `Tienes ${unread} avisos nuevos`) : "Avisos del club"}
          </h1>
          <FamilyNotices
            academies={academies.map(({ organizationId, organizationName, timezone, preferences, notices }) => ({
              organizationId,
              organizationName,
              preferences,
              notices: notices.map((notice) => ({
                id: notice.id,
                title: noticeTitle(notice),
                body: notice.body,
                readAt: notice.readAt,
                when: `${agoName(notice.createdAt, timezone, now)}, ${hourOf(notice.createdAt, timezone)}`,
                question: asked(notice.question, timezone),
              })),
            }))}
          />
        </>
      ) : (
        <NoFamily email={user.email} />
      )}
    </FamilyShell>
  );
}
