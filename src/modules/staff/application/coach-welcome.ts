import { sql } from "drizzle-orm";

import { db } from "@/db";
import { escapeHtml } from "@/lib/email/escape-html";
import { sendEmailWithLogging } from "@/lib/email/email-service";
import { button, emailFrame, heading, note, paragraph, SENT_WITH, steps } from "@/lib/email/frame";
import { getAppUrl } from "@/lib/env";
import { logger } from "@/lib/logger";
import { coachHomeHref } from "@/modules/owner-dashboard/domain/coach-access";

/** The words of each button are the ones on her screen (components/club/help/answers.ts). */
export function coachWelcomeEmail(input: { club: string; name: string | null; url: string }) {
  const subject = `Ya estás en el equipo de ${input.club}`.slice(0, 160);
  const hello = `Hola${input.name ? ` ${input.name}` : ""},`;
  const lead = "Desde hoy pasas lista desde el móvil. Tus clases te salen en Hoy; si todavía no ves ninguna, es que el club aún no te las ha puesto.";
  const list = ["En Hoy, abre la clase.", "Todo el grupo empieza como que viene: toca solo a quien falta. Si avisó o llegó tarde, márcalo junto a su nombre.", "Pulsa «Guardar lista»."];
  const good = ["Si no hay cobertura, pasa lista igual: se queda en tu móvil y se envía sola.", "Al guardar la lista, toca a una gimnasta para apuntar una nota o lo que ha conseguido.", "No ves las cuotas de las familias: eso lo lleva la dirección."];
  const small = "¿Falta una clase o una sede? Díselo a la dirección del club, que es quien lo cambia.";
  return {
    subject,
    text: [hello, lead, `Tu primera lista:\n${list.map((line, at) => `${at + 1}. ${line}`).join("\n")}`, `Ver mis clases: ${input.url}`, `Bueno saberlo:\n${good.map((line) => `- ${line}`).join("\n")}`, small].join("\n\n"),
    html: emailFrame({
      subject, from: input.club, title: "Ya estás en el equipo", cloth: "frambuesa", preheader: "Así se pasa tu primera lista.",
      body: `${paragraph(hello)}${paragraph(lead)}${heading("Tu primera lista")}${steps(list)}${button("Ver mis clases", input.url)}${heading("Bueno saberlo")}${good.map((line) => paragraph(`· ${line}`)).join("")}${note(small)}`,
      footer: escapeHtml(SENT_WITH),
    }),
  };
}

/** Once for each coach and club, when she accepts. She is in already: a failure here is only written down. */
export async function welcomeCoach(memberId: string): Promise<boolean> {
  try {
    const { rows } = await db.execute(sql`
      select club.id::text as id, club.name as club, u.email,
        coalesce(
          (select person.given_name from zaltyko.staff_profiles as profile
             join zaltyko.people as person on person.organization_id = profile.organization_id and person.id = profile.person_id
            where profile.organization_id = club.id and profile.member_id = member.id order by profile.created_at limit 1),
          to_jsonb(u) -> 'raw_user_meta_data' ->> 'full_name'
        ) as name
      from zaltyko.organization_members as member
      join zaltyko.organizations as club on club.id = member.organization_id and club.status in ('trial', 'active')
      join auth.users as u on u.id = member.user_id
      where member.id = ${memberId}::uuid and member.role = 'coach' and member.status = 'active' and u.email is not null
    `);
    const coach = rows[0] as { id: string; club: string; email: string; name: string | null } | undefined;
    if (!coach) return false;
    const url = `${getAppUrl().replace(/\/+$/, "")}${coachHomeHref({ organizationId: coach.id })}`;
    const message = coachWelcomeEmail({ club: coach.club, name: coach.name?.trim().split(/\s+/)[0] || null, url });
    return await sendEmailWithLogging({
      to: coach.email, ...message, template: "coach-welcome", tenantId: coach.id,
      dedupeKey: `coach-welcome:${memberId}`, metadata: { kind: "coach_welcome" },
    });
  } catch (error) {
    logger.error("staff.coach_welcome_failed", error, { memberId });
    return false;
  }
}
