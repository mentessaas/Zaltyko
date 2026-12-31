import type { FamilyNoticesAcademy } from "@/modules/family-access/application/family-notice-reads";

import { StageHeader } from "../EmptyStage";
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
          <div className="mb-6 mt-4 lg:mb-8">
            <StageHeader
              of="familia"
              title={unread ? (unread === 1 ? "Tienes un aviso nuevo" : `Tienes ${unread} avisos nuevos`) : "Avisos del club"}
            />
          </div>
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
                question: asked(notice.question),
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
