import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { AskClub } from "@/components/club/admin/AskClub";
import { clubLooks } from "@/components/club/admin/looks";
import { Cloth, groupVars, Leotard } from "@/components/club/Leotard";
import { loadDeskClubs } from "@/modules/admin-desk/application/desk";
import { agoText, helpMessage, mailTo, planText, stepOf, STEPS, whereItIs } from "@/modules/admin-desk/domain/desk";
import { listCheckedClubs } from "@/modules/coach-account/application/coach-profile";

import { ClubCheck } from "../../fundadores/ClubCheck";
import { FounderPlanForm } from "../../fundadores/FounderPlanForm";
import { requireAdminViewer } from "../../viewer";
import { MineToggle } from "./MineToggle";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Un club | Zaltyko por dentro", robots: { index: false, follow: false } };

const countries = new Intl.DisplayNames(["es"], { type: "region" });
const day = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });

/** All that is known of a club, in one place: who runs it, how far it has got, its plan and whether it was checked. */
export default async function AdminClubPage({ params }: { params: Promise<{ organizationId: string }> }) {
  const [{ userId, name: me }, { organizationId }] = await Promise.all([requireAdminViewer(), params]);
  const now = new Date();
  const [clubs, checked] = await Promise.all([loadDeskClubs(userId), listCheckedClubs()]);
  const club = clubs.find(({ id }) => id === organizationId);
  if (!club) notFound();
  const look = clubLooks(clubs).get(club.id)!;
  const step = stepOf(club);
  const { owner } = club;
  const message = helpMessage(club, me, now);
  const figures = [
    [club.athletes, club.athletes === 1 ? "gimnasta" : "gimnastas"],
    [club.classes, club.classes === 1 ? "clase a la semana" : "clases a la semana"],
    [club.lists, club.lists === 1 ? "lista pasada" : "listas pasadas"],
    [club.coaches, club.coaches === 1 ? "entrenadora" : "entrenadoras"],
    [club.families, club.families === 1 ? "familia con acceso" : "familias con acceso"],
  ] as const;
  return (
    <>
      <Link href="/super-admin/clubes" className="mb-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
        Todos los clubes
      </Link>
      <header
        style={groupVars(look)}
        className="club-edge relative isolate overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff] lg:rounded-[30px] lg:p-10"
      >
        <Cloth look={look} />
        <div className="relative flex items-start gap-4">
          <span className="grid w-[76px] shrink-0 place-items-center rounded-[18px] bg-club-paper p-2.5 lg:w-[104px]">
            <Leotard look={look} name={club.name} className="w-full" />
          </span>
          <div className="min-w-0">
            <h1 className="text-balance break-words text-[31px] font-bold !leading-[1.05] lg:text-[44px]">{club.name}</h1>
            <p className="mt-2 text-lg leading-snug">{whereItIs(club, now)}</p>
            <p className="mt-1">
              {countries.of(club.countryCode)}, desde el {day.format(club.createdAt)}. Entró {agoText(club.lastSeenAt, now)}.
            </p>
          </div>
        </div>
        <ol className="relative mt-6 grid grid-cols-5 gap-1.5" aria-label="Hasta dónde ha llegado">
          {STEPS.map(({ id, name }, index) => (
            <li key={id} aria-current={index === step ? "step" : undefined} className="grid content-start gap-1.5">
              <span className={index <= step ? "h-2.5 rounded-full bg-club-paper" : "h-2.5 rounded-full bg-[#ffffff40]"} />
              <span className={index === step ? "text-sm font-semibold leading-tight" : "sr-only text-sm leading-tight lg:not-sr-only"}>{name}</span>
            </li>
          ))}
        </ol>
      </header>

      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {figures.map(([value, name]) => (
          <li key={name} className="grid content-between gap-1 rounded-[18px] bg-club-fill p-4 last:col-span-2 lg:last:col-span-1">
            <b className="font-club-display text-2xl font-bold tabular-nums">{value}</b>
            <span className="leading-tight text-club-soft">{name}</span>
          </li>
        ))}
      </ul>

      <div className="mt-10 grid gap-10 lg:grid-cols-2 lg:gap-x-14">
        <Part title="Quién lo lleva">
          <p className="break-words text-lg font-semibold">{owner.name ?? "No ha puesto su nombre"}</p>
          <p className="flex flex-wrap gap-x-5">
            {owner.email ? <Contact href={`mailto:${owner.email}`}>{owner.email}</Contact> : <span>Sin correo</span>}
            {owner.phone ? <Contact href={`tel:${owner.phone.replace(/[^+\d]/g, "")}`}>{owner.phone}</Contact> : null}
          </p>
          {club.note && (club.note.state === "written" || club.note.state === "later") ? (
            <p className="mt-1 text-club-soft">
              {capital(agoText(club.note.at, now))} {club.note.state === "written" ? "le escribiste" : "lo dejaste para otra semana"}.
            </p>
          ) : null}
        </Part>
        <Part title="Su plan">
          <p className="mb-4 text-lg font-semibold">{planText(club.plan, now)}</p>
          <FounderPlanForm organizationId={club.id} organizationName={club.name} />
        </Part>
        {checked ? (
          <Part title="Si lo has comprobado">
            <ClubCheck organizationId={club.id} name={club.name} checkedName={checked.get(club.id) ?? null} />
            <p className="mt-3 max-w-[62ch] text-club-soft">
              Llama al teléfono que sale en su web o en la lista de su federación, nunca al que pusieron al darse de alta.
            </p>
          </Part>
        ) : null}
        <Part title={club.mine ? "Es tuyo" : "¿Es tuyo?"}>
          <p className="mb-4 max-w-[62ch]">
            {club.mine ? "No cuenta con los clubes que han entrado solos, ni saldrá en Hoy." : "Si lo abriste tú para probar, dilo y dejará de contar con los demás."}
          </p>
          <MineToggle organizationId={club.id} mine={club.mine} />
        </Part>
      </div>

      {owner.email && !club.mine && step < 4 ? (
        <section aria-labelledby="write" className="mt-10 rounded-[26px] bg-club-fill p-5 lg:p-8">
          <h2 id="write" className="text-2xl font-bold">
            Escribirle
          </h2>
          <AskClub inRecord organizationId={club.id} mail={mailTo(owner.email, message)} {...message} />
        </section>
      ) : null}
    </>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="min-w-0">
    <h2 className="mb-2 text-2xl font-bold">{title}</h2>
    {children}
  </section>
);

const Contact = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="inline-flex min-h-11 min-w-0 items-center break-all font-semibold underline underline-offset-4">
    {children}
  </a>
);
