import { isAssistantOffered } from "@/modules/assistant/application/menu";
import { getOwnerNoticesBundle } from "@/modules/family-access/application/family-notices";
import { QUESTION_MAX_DAYS, TIME_TO_ANSWER_MS } from "@/modules/family-answers/domain/family-answers";
import { localIsoDate } from "@/modules/family-portal/domain/local-date";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";

import { ClubShell } from "../ClubShell";
import { agoName, dayName, dayOf, hourOf } from "../family/words";
import { ClubNotices } from "./ClubNotices";

const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Writing to the families, and what they said. Server-only: `scope` is the one the page already checked for this person. */
export async function ClubNoticesScreen({ scope, userId }: { scope: OwnerScope; userId: string }) {
  const organizationId = scope.organization.id;
  const site = scope.locations.find(({ id }) => id === scope.selectedLocationId) ?? scope.locations[0]!;
  const now = new Date();
  const [bundle, looks, assistant] = await Promise.all([
    getOwnerNoticesBundle({
      organizationId,
      locationId: site.id,
      actor: { userId, memberId: scope.member.id },
    }),
    getAcademyLooks(organizationId),
    isAssistantOffered(scope.member, organizationId),
  ]);
  const timezone = site.timezone ?? "Europe/Madrid";
  const today = localIsoDate(now, timezone);
  // At night there is no time left to answer today.
  const first = localIsoDate(new Date(now.getTime() + TIME_TO_ANSWER_MS), timezone);
  const several = scope.locations.length > 1;
  return (
    <ClubShell
      member={scope.member}
      organizationId={organizationId}
      organizationName={scope.organization.name}
      locationId={scope.selectedLocationId}
    >
      <ClubNotices
        organizationId={organizationId}
        assistant={assistant}
        sites={scope.locations.map(({ id, name }) => ({ id, name }))}
        groups={bundle.groups.map(({ id, name, locationId }) => ({
          id,
          name,
          locationId,
          look: looks.get(id),
        }))}
        classes={bundle.classes.map(({ id, name, locationId }) => ({
          id,
          name,
          locationId,
        }))}
        days={{
          first,
          usual: addDays(today, 3),
          last: addDays(today, QUESTION_MAX_DAYS),
        }}
        sent={bundle.notices.map((notice) => ({
          id: notice.id,
          title: notice.title,
          body: notice.body,
          to: notice.targetName ?? (several ? `Toda la sede ${notice.locationName}` : "Todo el club"),
          when: `${agoName(notice.createdAt, timezone, now).toLowerCase()} a las ${hourOf(notice.createdAt, timezone)}`,
          locationId: notice.locationId,
          read: notice.recipients.filter(({ readAt }) => readAt).length,
          people: notice.recipients.filter(({ emailStatus }) => emailStatus !== "skipped_no_account").length,
          look: looks.get(
            bundle.groups.find(({ name, locationId }) => name === notice.targetName && locationId === notice.locationId)
              ?.id ?? ""
          ),
          question: notice.question
            ? {
                ...notice.question,
                lastDay: dayName(dayOf(notice.question.closesAt, notice.question.timezone)),
                remindTomorrow:
                  notice.question.open &&
                  !notice.question.canRemind &&
                  Date.parse(notice.question.closesAt) - now.getTime() > 86_400_000,
              }
            : null,
        }))}
      />
    </ClubShell>
  );
}
