import Link from "next/link";

import { ClubIcon } from "@/components/club/ClubIcon";
import { CoachLibrary } from "@/components/club/coach/CoachLibrary";
import { ClubButton } from "@/components/club/controls";
import { Cloth, groupVars } from "@/components/club/Leotard";
import { ClassPlan } from "@/components/club/plan/ClassPlan";
import { GroupSeason } from "@/components/club/season/GroupSeason";
import { classDay, clock } from "@/components/club/today/day";
import { BusinessWeek } from "@/components/club/week/BusinessWeek";
import { DiplomaPrintButton } from "@/components/skill-levels/DiplomaPrintButton";
import { SkillDiploma } from "@/components/skill-levels/SkillDiploma";
import { DEMO_SITE, demoClock, groupId } from "@/modules/demo/demo-club";
import { DEMO_ORGANIZATION_ID } from "@/modules/demo/demo-fixtures";
import { DEMO_DISCIPLINES } from "@/modules/demo/demo-library";
import { DEMO_SEASON_GROUPS, demoBusinessWeek, demoClassPlan, demoDiploma, demoSeason } from "@/modules/demo/demo-more";

import { ClubDemoShell } from "./ClubDemoShell";
import { GuideButton } from "./GuideButton";
import type { DemoQuery } from "./screens";

const text = (value: string | string[] | undefined) => (typeof value === "string" && value ? value : undefined);
const CLUB = { organizationId: DEMO_ORGANIZATION_ID, locationId: DEMO_SITE.id } as const;

export function ClubDemoBusinessWeek() {
  return (
    <ClubDemoShell step="semana">
      <BusinessWeek week={demoBusinessWeek()} />
    </ClubDemoShell>
  );
}

/** It is made and no club has it yet: whoever trains says if it is right. */
const Trying = ({ group, page }: { group: string; page: "temporada" | "clase" }) => (
  <aside className="mb-5 rounded-[22px] bg-club-fill p-5">
    <p className="max-w-[720px] leading-snug">
      <b className="font-semibold">En pruebas: todavía no está en los clubes.</b> Queremos que lo miren entrenadoras antes de abrirlo. Si
      algo no lo harías así, dínoslo:{" "}
      <a href="mailto:hola@zaltyko.com?subject=La%20temporada%20de%20Zaltyko" className="font-semibold underline underline-offset-4">
        hola@zaltyko.com
      </a>
    </p>
    <ul aria-label="Elige un grupo" className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 py-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {DEMO_SEASON_GROUPS.map(({ id, name }) => (
        <li key={id} className="shrink-0">
          <Link
            href={`/demo/${page}?groupId=${id}`}
            aria-current={id === group ? "page" : undefined}
            className="inline-flex min-h-11 items-center rounded-[14px] bg-club-bg px-4 font-semibold aria-[current=page]:bg-club-ink aria-[current=page]:text-club-bg"
          >
            {name}
          </Link>
        </li>
      ))}
    </ul>
  </aside>
);

export function ClubDemoSeason({ query }: { query: DemoQuery }) {
  const season = demoSeason(text(query.groupId));
  const address = `/owner/attendance/temporada?${new URLSearchParams({ groupId: season.group.id })}`;
  return (
    <ClubDemoShell step="temporada">
      <Trying group={season.group.id} page="temporada" />
      <GroupSeason
        key={season.group.id}
        {...CLUB}
        {...season}
        showing={query.ver === "ejercicios" ? "routines" : "year"}
        pages={{ year: address, routines: `${address}&ver=ejercicios` }}
        library={{ animations: false }}
        back={{ href: "/owner/club", label: "Todo lo que hace" }}
      />
    </ClubDemoShell>
  );
}

export function ClubDemoClass({ query }: { query: DemoQuery }) {
  const { lesson, item, view, disciplines, builder, season } = demoClassPlan({ sessionId: text(query.sessionId), group: text(query.groupId) });
  const here = `/owner/attendance/plan?${new URLSearchParams({ sessionId: lesson.id })}`;
  return (
    <ClubDemoShell guide="clase">
      <Trying group={season.group} page="clase" />
      <ClassPlan
        key={lesson.id}
        {...CLUB}
        name={item.name}
        look={item.look}
        when={`${classDay(item, demoClock())}, ${clock(item.startsAt, item.timezone)} a ${clock(item.endsAt, item.timezone)}, ${item.place}, con ${item.coachNames[0]}`}
        view={view}
        disciplines={disciplines}
        library={DEMO_DISCIPLINES}
        animations={false}
        builder={builder}
        season={{ groupName: season.groupName, href: `/owner/attendance/temporada?${new URLSearchParams({ groupId: season.group })}`, ready: true, day: season.day, country: "ES" }}
        mine={[]}
        copied={null}
        here={here}
        back="/owner"
      />
    </ClubDemoShell>
  );
}

export function ClubDemoLibrary() {
  return (
    <ClubDemoShell guide="biblioteca">
      <p className="mb-5 max-w-[720px] text-lg leading-snug">
        Una muestra de la biblioteca: en tu club hay cientos más, cada uno con su valor y lo que hay que mirar.
      </p>
      <CoachLibrary as="h1" disciplines={DEMO_DISCIPLINES} animations={false} club={CLUB} />
    </ClubDemoShell>
  );
}

export function ClubDemoDiploma() {
  return (
    <ClubDemoShell>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(28px,4vw,44px)] font-bold leading-none">Pasa de nivel y se lleva su diploma</h1>
        <DiplomaPrintButton />
      </div>
      <SkillDiploma diploma={demoDiploma()} />
    </ClubDemoShell>
  );
}

const MORE = [
  { href: "/demo/semana", at: 4, title: "Tu semana", line: "Una cosa que hacer por tu club, con el mensaje ya escrito." },
  { href: "/demo/temporada", at: 3, title: "La temporada", line: "Qué entrena cada grupo hasta su competición, semana a semana.", trying: true },
  { href: `/demo/clase?groupId=${groupId(2)}`, at: 1, title: "Prepárame la clase", line: "La clase de hoy, montada con lo que toca y el material que tienes.", trying: true },
  { href: "/demo/biblioteca", at: 5, title: "Biblioteca de elementos", line: "Qué es cada elemento, cuánto vale y qué lo define." },
  { href: "/demo/diploma", at: 2, title: "Niveles y diplomas", line: "Pasa de nivel y se imprime su diploma." },
  { href: "/demo/familia", at: 0, title: "Lo que ve la familia", line: "Sus clases, sus cuotas y los avisos del club." },
] as const;

/** Everything else there is, one door for each; the links that the demo does not carry also end here. */
export function ClubDemoMore() {
  return (
    <ClubDemoShell>
      <h1 className="text-[clamp(32px,5vw,56px)] font-bold leading-none">Todo lo que hace</h1>
      <p className="mt-3 max-w-[640px] text-lg leading-snug">
        Ábrelo y tócalo: es el mismo Zaltyko, con un club inventado.{" "}
        <Link href="/conoce" className="font-semibold underline underline-offset-4">Qué es y quién lo hace</Link>
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {MORE.map(({ href, at, title, line, ...one }) => {
          const { look } = DEMO_SEASON_GROUPS[at]!;
          return (
            <li key={href}>
              <Link
                href={href}
                style={groupVars(look)}
                className="club-edge relative isolate flex h-full min-h-[170px] flex-col overflow-clip rounded-[26px] bg-group p-5 text-club-paper [--club-focus:#ffffff]"
              >
                <Cloth look={look} />
                {"trying" in one ? <span className="relative mb-2 w-fit rounded-[10px] bg-club-paper px-2.5 py-1 text-[15px] font-semibold text-club-paper-ink">En pruebas</span> : null}
                <b className="relative mt-auto font-club-display text-[26px] font-bold leading-tight">{title}</b>
                <span className="relative mt-1 leading-snug">{line}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <h2 className="mt-9 text-2xl font-bold">Y además, en tu club</h2>
      <div className="mt-3 flex flex-wrap gap-x-3">
        <GuideButton id="campus" named />
        <GuideButton id="prueba" named />
      </div>
      <ul className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {[
          "Cobra también la matrícula, las licencias o el maillot",
          "Avisos a las familias, y su «hoy no va»",
          "Campus de vacaciones, con su página para apuntarse",
          "Clases de prueba que la familia reserva sola",
          "Tu equipo, con sustituciones",
          "Trae tu lista desde Excel o WhatsApp",
          "Pasar lista sin cobertura",
        ].map((one) => (
          <li key={one} className="flex gap-2.5 leading-snug">
            <ClubIcon name="hecho" className="mt-0.5 h-5 w-5 shrink-0" />
            {one}
          </li>
        ))}
      </ul>
      <p className="mt-7">
        <ClubButton asChild>
          <Link href="/auth/register?role=owner" data-demo-cta="seccion-no-incluida">
            Crear mi club gratis
          </Link>
        </ClubButton>
      </p>
    </ClubDemoShell>
  );
}
