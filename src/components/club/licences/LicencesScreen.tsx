import { sql } from "drizzle-orm";

import { db } from "@/db";
import { canTellFamilies, type LicenceBook } from "@/modules/licences/application/licences";
import type { OwnerScope } from "@/modules/owner-dashboard/application/owner-scope";
import { getAcademyLooks } from "@/modules/owner-directory/application/looks";

import { ClubShell } from "../ClubShell";
import { Licences } from "./LicencesLazy";

/** Who has a federation licence this year. Server-only: `scope` and `book` are the ones the page already checked. */
export async function LicencesScreen({ scope, book, preparing }: { scope: OwnerScope; book: LicenceBook; preparing: boolean }) {
  const [looks, groups, canTell] = await Promise.all([
    getAcademyLooks(scope.organization.id),
    db.execute(sql`select id::text, name from zaltyko.groups where organization_id = ${scope.organization.id}::uuid and status = 'active' order by lower(name), id limit 300`),
    canTellFamilies().catch(() => false),
  ]);
  return (
    <ClubShell member={scope.member} organizationId={scope.organization.id} organizationName={scope.organization.name} locationId={scope.selectedLocationId}>
      <Licences
        organizationId={scope.organization.id}
        book={book}
        groups={(groups.rows as Array<{ id: string; name: string }>).flatMap(({ id, name }) => {
          const look = looks.get(id);
          return look ? [{ groupId: id, name, look }] : [];
        })}
        canTell={canTell}
        preparing={preparing}
      />
    </ClubShell>
  );
}
