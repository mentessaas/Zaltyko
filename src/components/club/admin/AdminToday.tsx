import Link from "next/link";

import type { Leotard as Look } from "@/lib/club-ui/design";
import {
  agoText,
  clubsToHelp,
  type DeskClub,
  helpMessage,
  mailTo,
  whereItIs,
} from "@/modules/admin-desk/domain/desk";
import type { DeskWeek } from "@/modules/admin-desk/application/desk";
import { FIRST_CLUBS_PLACES } from "@/modules/saas-billing/domain/first-clubs-offer";

import { ClubButton } from "../controls";
import { EmptyStage } from "../EmptyStage";
import { Cloth, groupVars, Leotard } from "../Leotard";
import { AskClub } from "./AskClub";
import { ClubPath } from "./ClubPath";
import { clubLooks, clubPath } from "./looks";

interface AdminTodayProps {
  clubs: readonly DeskClub[];
  week: DeskWeek;
  /** Of the first fifty. Null when it could not be counted. */
  placesLeft: number | null;
  me: string | null;
  now: Date;
}

const WEEK = 7 * 86_400_000;
const many = (total: number, one: string, more: string) => `${total} ${total === 1 ? one : more}`;

/** «Hoy» of whoever runs Zaltyko: the one club to write to, and at a glance how the others are doing. */
export function AdminToday({ clubs, week, placesLeft, me, now }: AdminTodayProps) {
  const looks = clubLooks(clubs);
  const others = clubs.filter(({ mine }) => !mine);
  const waiting = clubsToHelp(clubs, now);
  const [first, ...rest] = waiting;
  const fresh = others.filter(({ createdAt }) => now.getTime() - createdAt.getTime() < WEEK).length;
  const lists = others.reduce((sum, { listsLast7Days }) => sum + listsLast7Days, 0);
  const facts = [
    { value: fresh, name: fresh === 1 ? "club nuevo" : "clubes nuevos", href: "/super-admin/clubes" },
    { value: lists, name: lists === 1 ? "lista pasada" : "listas pasadas", href: "/super-admin/uso" },
    {
      value: week.accountsWithoutClub,
      name: week.accountsWithoutClub === 1 ? "cuenta que no abrió club" : "cuentas que no abrieron club",
      href: "/super-admin/users",
    },
    { value: week.messages, name: week.messages === 1 ? "mensaje por contestar" : "mensajes por contestar", href: "/super-admin/solicitudes" },
  ];
  return (
    <>
      {first ? (
        <Ask club={first} look={looks.get(first.id)!} me={me} now={now} more={rest.length} />
      ) : (
        <EmptyStage
          of="hoy"
          as="h1"
          title={others.length ? "Hoy no te necesita nadie" : "Todavía no ha entrado ningún club"}
          actions={
            <ClubButton asChild>
              <Link href={others.length ? "/super-admin/clubes" : "/apuntate"}>{others.length ? "Ver los clubes" : "Ver la oferta"}</Link>
            </ClubButton>
          }
        >
          <p>
            {others.length
              ? "Cuando un club se quede a medias dos días, saldrá aquí con el mensaje ya escrito."
              : placesLeft === null
                ? "En cuanto se abra uno que no sea tuyo, lo verás aquí."
                : `Quedan ${placesLeft} de las ${FIRST_CLUBS_PLACES} plazas con seis meses gratis. En cuanto se abra un club que no sea tuyo, lo verás aquí.`}
          </p>
        </EmptyStage>
      )}

      {week.mailsFailed ? (
        <p role="status" className="mt-4 rounded-[18px] bg-club-fill p-4 font-semibold text-club-due">
          {many(week.mailsFailed, "correo no ha salido", "correos no han salido")} esta semana.
          {week.lastMailFailed ? <span className="block font-normal text-club-ink">El último, «{week.lastMailFailed}».</span> : null}
        </p>
      ) : null}

      <section aria-labelledby="desk-week" className="mt-10 lg:mt-14">
        <h2 id="desk-week" className="text-2xl font-bold">
          Los últimos siete días
        </h2>
        <ul className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-2.5">
          {facts.map(({ value, name, href }) => (
            <li key={name} className="grid">
              <Link href={href} className="grid min-h-[104px] content-between gap-2 rounded-[18px] bg-club-fill p-4 hover:bg-club-fill-2">
                <b className="font-club-display text-[31px] font-bold leading-none tabular-nums">{value}</b>{" "}
                <span className="leading-tight text-club-soft">{name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="desk-path" className="mt-12 lg:mt-16">
        <h2 id="desk-path" className="text-2xl font-bold">
          Hasta dónde ha llegado cada club
        </h2>
        <p className="mb-5 mt-1 text-club-soft">
          {others.length ? "Los que pasan lista cada semana se quedan." : "De momento, solo los tuyos."}
        </p>
        <ClubPath clubs={others.length ? others : clubs} looks={looks} />
      </section>
    </>
  );
}

function Ask({ club, look, me, now, more }: { club: DeskClub; look: Look; me: string | null; now: Date; more: number }) {
  const message = helpMessage(club, me, now);
  return (
    <section
      style={groupVars(look)}
      aria-labelledby="desk-ask"
      className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] lg:rounded-[30px] lg:p-10"
    >
      <Cloth look={look} />
      <div className="relative">
        <div className="flex items-start gap-4">
          <span className="grid w-[76px] shrink-0 place-items-center rounded-[18px] bg-club-paper p-2.5 lg:w-[104px]">
            <Leotard look={look} name={club.name} className="w-full" />
          </span>
          <div className="min-w-0">
            <h1 id="desk-ask" className="text-balance break-words text-[31px] font-bold !leading-[1.05] lg:text-[44px]">
              Escribe a {club.name}
            </h1>
            <p className="mt-2 text-lg leading-snug">
              {whereItIs(club, now)}. La última vez que entró fue {agoText(club.lastSeenAt, now)}.
            </p>
          </div>
        </div>
        <AskClub key={club.id} organizationId={club.id} mail={mailTo(club.owner.email!, message)} {...message} />
        <p className="mt-4 flex flex-wrap gap-x-5">
          <Link href={clubPath(club.id)} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
            Ver su ficha
          </Link>
          {more ? <span className="inline-flex min-h-11 items-center">Después, {more === 1 ? "otro club" : `otros ${more}`}</span> : null}
        </p>
      </div>
    </section>
  );
}
