import Link from "next/link";
import { notFound } from "next/navigation";

import { ClubButton } from "@/components/club/controls";
import { FamilyFees } from "@/components/club/family/FamilyFees";
import { FamilyHome } from "@/components/club/family/FamilyHome";
import { FamilyShell } from "@/components/club/family/FamilyShell";
import { ClubFees } from "@/components/club/fees/ClubFeesLazy";
import { ClubGymnasts } from "@/components/club/gymnasts/ClubGymnasts";
import { ClubSchedule } from "@/components/club/schedule/ClubScheduleLazy";
import {
  DEMO_FAMILY,
  DEMO_SITE,
  demoAthleteList,
  demoClassChoices,
  demoClock,
  demoClubDay,
  demoClubFees,
  demoClubPending,
  demoClubWeek,
  demoDay,
  demoFamilyFeeList,
  demoFamilyHome,
  demoFeeOwners,
} from "@/modules/demo/demo-club";
import { addDays, DEMO_ORGANIZATION_ID, DEMO_ORGANIZATION_NAME, DEMO_TIMEZONE } from "@/modules/demo/demo-fixtures";
import { FAMILY_AUTOMATIC_COLLECTION_CLOSED } from "@/modules/family-portal/domain/family-portal-presentation";

import { ClubDemoShell } from "./ClubDemoShell";
import { ClubDemoSteps } from "./ClubDemoSteps";
import { DemoToday } from "./DemoTodayLazy";

/** The address of a demo page: what is filtered or open, as in the real screens. */
export type DemoQuery = Record<string, string | string[] | undefined>;
const text = (value: string | string[] | undefined) => (typeof value === "string" && value ? value : undefined);

/** Hoy: the first screen of the demo, with a list waiting to be taken. */
export function ClubDemoToday({ query }: { query: DemoQuery }) {
  const now = new Date();
  const classes = demoClubDay(now);
  const live = classes.find(({ today, startsAt, endsAt }) => {
    const clock = demoClock(now);
    return today && new Date(startsAt) <= clock && new Date(endsAt) > clock;
  });
  return (
    <ClubDemoShell step="hoy">
      {live ? (
        <p className="mb-5 max-w-[720px] rounded-[18px] bg-club-fill px-5 py-4 text-lg leading-snug">
          <b className="font-semibold">Son las cinco y veinte y {live.name} está entrenando.</b> Toca a quien falte y
          pulsa «Guardar lista». Así de rápido es pasar lista.
        </p>
      ) : null}
      <DemoToday
        organizationId={DEMO_ORGANIZATION_ID}
        classes={classes}
        tools={{ notes: true, levels: true, plan: false }}
        openId={text(query.sessionId)}
        readAt={demoClock(now).toISOString()}
        timezone={DEMO_TIMEZONE}
        pending={demoClubPending(now)}
        links={{ schedule: "/owner/calendar", requests: "/owner/requests", fees: "/owner/payments" }}
      />
    </ClubDemoShell>
  );
}

export function ClubDemoGymnasts({ query }: { query: DemoQuery }) {
  return (
    <ClubDemoShell step="gimnastas">
      <ClubGymnasts
        scope={{
          organizationId: DEMO_ORGANIZATION_ID,
          locationId: null,
          coach: false,
          canPlace: true,
          timezones: { [DEMO_SITE.id]: DEMO_TIMEZONE },
          tools: { notes: true, levels: true },
        }}
        initial={demoAthleteList({
          q: text(query.q),
          groupId: text(query.groupId),
          archived: query.status === "archived",
        })}
        sites={[]}
      />
    </ClubDemoShell>
  );
}

export function ClubDemoWeek({ query }: { query: DemoQuery }) {
  const now = new Date();
  const today = demoDay(now);
  const asked = text(query.fecha);
  const day = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : today;
  const from = addDays(day, 1 - (new Date(`${day}T12:00:00Z`).getUTCDay() || 7));
  return (
    <ClubDemoShell step="horario">
      <ClubSchedule
        organizationId={DEMO_ORGANIZATION_ID}
        coach={false}
        locationId={null}
        from={from}
        today={today}
        readAt={demoClock(now).toISOString()}
        classes={demoClubWeek(from, now)}
        sites={[{ ...DEMO_SITE }]}
        choices={demoClassChoices()}
        canCreate
        tellsFamilies
      />
    </ClubDemoShell>
  );
}

export function ClubDemoFees({ query }: { query: DemoQuery }) {
  const now = new Date();
  const groupId = text(query.groupId);
  return (
    <ClubDemoShell step="cobros">
      <ClubFees
        organizationId={DEMO_ORGANIZATION_ID}
        locationId={null}
        sites={[]}
        allSites
        filters={{ groupId, paid: query.ver === "pagadas", pages: 1 }}
        {...demoClubFees(now, { groupId })}
        today={demoDay(now)}
        timezone={DEMO_TIMEZONE}
      />
    </ClubDemoShell>
  );
}

const FamilyNote = () => (
  <p className="mb-5 max-w-[720px] rounded-[18px] bg-club-fill px-5 py-4 leading-snug">
    <b className="font-semibold">Esto es lo que ve una familia</b> cuando el club la invita: solo lo de sus gimnastas.
    Va incluido en el plan Club.
  </p>
);

export function ClubDemoFamily({ athleteId = DEMO_FAMILY[0]! }: { athleteId?: string }) {
  const now = new Date();
  const home = demoFamilyHome(athleteId, now);
  if (!home) notFound();
  return (
    <FamilyShell active="home" title={DEMO_ORGANIZATION_NAME} demo>
      <FamilyNote />
      <FamilyHome home={home} now={demoClock(now)} />
      <ClubDemoSteps current="familia" />
    </FamilyShell>
  );
}

export function ClubDemoFamilyFees() {
  const now = new Date();
  return (
    <FamilyShell active="fees" title={DEMO_ORGANIZATION_NAME} demo>
      <FamilyFees
        academies={[demoFamilyFeeList(now)]}
        owners={demoFeeOwners(now)}
        automaticPayments={{}}
        automaticCollection={{}}
        automaticCollectionModes={FAMILY_AUTOMATIC_COLLECTION_CLOSED}
        sepaCollectsAutomatically={false}
        receiptLinks={{}}
        now={demoClock(now)}
      />
      <ClubDemoSteps current="familia" />
    </FamilyShell>
  );
}

/** Where the links go that the demo does not carry. */
export function ClubDemoMore() {
  return (
    <ClubDemoShell step="familia">
      <h1 className="text-[31px] font-bold lg:text-[40px]">Esto lo tienes en tu club</h1>
      <p className="mt-3 max-w-[640px] text-lg text-club-soft">
        Aquí enseñamos lo de cada tarde: pasar lista, las gimnastas, el horario y las cuotas. El equipo, los maillots de
        cada grupo y los ajustes los pones tú al crear el tuyo. Es gratis hasta 30 gimnastas.
      </p>
      <p className="mt-6 flex flex-wrap gap-2">
        <ClubButton asChild>
          <Link href="/auth/register?role=owner" data-demo-cta="seccion-no-incluida">
            Crear mi club gratis
          </Link>
        </ClubButton>
        <ClubButton asChild tone="soft">
          <Link href="/demo">Volver a la demo</Link>
        </ClubButton>
      </p>
    </ClubDemoShell>
  );
}
