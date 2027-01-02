import { sql } from "drizzle-orm";

import { db } from "@/db";
import { sendOnce } from "@/lib/email/send-once";
import { logger } from "@/lib/logger";
import { getAppUrl } from "@/lib/env";
import { withoutPersonalData } from "@/modules/shared/infrastructure/without-personal-data";

import { CAMP_NAMES_DAYS, OUT_DAYS, UNCONFIRMED_DAYS } from "../domain/camp";
import { campMail, type CampMail } from "../domain/mails";
import { clockOf, forgetMails, NOBODY } from "./read";
import { readPlace } from "./signups";
import { areCampsOffered } from "./storage";

const siteUrl = () => getAppUrl().replace(/\/$/, "");
export const campUrl = (token: string) => `${siteUrl()}/campus/${token}`;
export const placeUrl = (key: string) => `${siteUrl()}/campus/plaza/${key}`;

/** After this, what a message says is old. */
const MAIL_DAYS = 2;
const MOST_MAILS = 200;

/** Sends what a place has to say, if there is anything. It never throws: what does not go out now goes with the next round. */
export async function deliverCampMail(signupId: string, now = new Date()): Promise<boolean> {
  try {
    return await withoutPersonalData("Escribir a quien va al campus", async () => {
      const { rows } = await db.execute(sql`select key, mail, version, contact_email as "to", organization_id::text as "organizationId" from zaltyko.camp_signups where id = ${signupId}::uuid and mail is not null and contact_email is not null`);
      const due = rows[0] as { key: string; mail: CampMail; version: number; to: string; organizationId: string } | undefined;
      const view = due && (await readPlace(due.key, now));
      if (!due || !view) return false;
      // Nobody is asked to confirm what is no longer possible.
      if (due.mail === "prove" && view.camp.closed) {
        await db.execute(sql`update zaltyko.camp_signups set mail = null where id = ${signupId}::uuid and mail = 'prove'`);
        return false;
      }
      const sent = await sendOnce({ key: `camp:${signupId}:${due.mail}:${due.version}`, soon: true, purpose: "transactional", to: due.to, template: `camp-${due.mail}`,
        // With it, closing the club takes these emails out of the log too.
        metadata: { organizationId: due.organizationId }, ...campMail(due.mail, view, placeUrl(due.key)) });
      // Only what was sent: meanwhile there may be something else to say.
      if (sent) await db.execute(sql`update zaltyko.camp_signups set mail = null where id = ${signupId}::uuid and version = ${due.version} and mail = ${due.mail}`);
      return sent;
    });
  } catch (error) {
    logger.error("camps.mail_failed", undefined, { name: error instanceof Error ? error.name : "unknown" });
    return false;
  }
}
export async function deliverCampMails(ids: readonly string[]): Promise<void> {
  for (const id of ids) await deliverCampMail(id);
}

/** The messages that did not go out. */
export async function runCampMails(now = new Date()): Promise<{ off: boolean; sent: number }> {
  if (!(await areCampsOffered())) return { off: true, sent: 0 };
  const { rows } = await db.execute(sql`select id::text as id from zaltyko.camp_signups where mail is not null and updated_at > ${now.toISOString()}::timestamptz - make_interval(days => ${MAIL_DAYS}::int) order by updated_at limit ${MOST_MAILS}`);
  let sent = 0;
  for (const { id } of rows as Array<{ id: string }>) if (await deliverCampMail(id, now)) sent += 1;
  return { off: false, sent };
}

/**
 * The daily run: thirty days after a camp ends, or after it is called off, the names go away and with them the log of the emails. How many went
 * and who had paid stays, without names. Before that, whoever never confirmed is taken away, and whoever is out is forgotten. It looks at the tables and not at the switch: turning the camps off does not keep anybody's name.
 */
export async function eraseCampNames(now = new Date()): Promise<{ camps: number; signups: number }> {
  const { rows } = await db.execute(sql`select to_regclass('zaltyko.camp_signups') is not null as installed`);
  if ((rows[0] as { installed?: unknown } | undefined)?.installed !== true) return { camps: 0, signups: 0 };
  return withoutPersonalData("Borrar los nombres de los campus", () => db.transaction(async (tx) => {
    const old = (days: number) => sql`${now.toISOString()}::timestamptz - make_interval(days => ${days}::int)`;
    const never = (await tx.execute(sql`delete from zaltyko.camp_signups where id in (select id from zaltyko.camp_signups where state = 'sent' and created_at < ${old(UNCONFIRMED_DAYS)} limit 1000) returning id::text as id`)).rows as Array<{ id: string }>;
    const out = (await tx.execute(sql`
      update zaltyko.camp_signups set ${NOBODY} where id in (select id from zaltyko.camp_signups where state = 'out' and paid_on is null and given_name is not null and updated_at < ${old(OUT_DAYS)} limit 1000) returning id::text as id
    `)).rows as Array<{ id: string }>;
    await forgetMails(tx, [...never, ...out].map(({ id }) => id));
    const early = never.length + out.length;
    const due = (await tx.execute(sql`
      select camp.id::text as id from zaltyko.camps as camp where camp.names_erased_at is null
        and ((camp.status = 'cancelled' and camp.updated_at < ${now.toISOString()}::timestamptz - make_interval(days => ${CAMP_NAMES_DAYS}::int))
          or (${now.toISOString()}::timestamptz at time zone ${clockOf(sql`camp.organization_id`)})::date > camp.ends_on + ${sql.raw(String(CAMP_NAMES_DAYS))})
      order by camp.ends_on, camp.id limit 100 for update of camp skip locked
    `)).rows as Array<{ id: string }>;
    if (!due.length) return { camps: 0, signups: early };
    const ids = sql.join(due.map(({ id }) => sql`${id}::uuid`), sql`, `);
    const gone = (await tx.execute(sql`
      update zaltyko.camp_signups set ${NOBODY}
      where camp_id in (${ids}) and given_name is not null returning id::text as id
    `)).rows as Array<{ id: string }>;
    await forgetMails(tx, gone.map(({ id }) => id));
    await tx.execute(sql`update zaltyko.camps set names_erased_at = now() where id in (${ids})`);
    return { camps: due.length, signups: early + gone.length };
  }));
}
