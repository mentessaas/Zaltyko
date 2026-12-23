"use client";

import { type ComponentProps, useCallback, useState } from "react";

import { ClubToday } from "@/components/club/today/ClubToday";

type Save = NonNullable<ComponentProps<typeof ClubToday>["practice"]>;

/** The list can be taken for real: it stays on the screen and goes nowhere. */
const keepOnScreen: Save = async ({ organizationId, sessionId, entries }) => ({
  kind: "saved",
  replaced: [],
  confirmed: entries.map(({ enrollmentId, status }) => ({
    key: `${sessionId}:${enrollmentId}`,
    opId: enrollmentId,
    source: "owner",
    userId: "demo",
    academyId: organizationId,
    sessionId,
    athleteId: enrollmentId,
    status,
    seenRecordedAt: null,
    state: "pending",
    attempts: 1,
    markedAt: new Date().toISOString(),
    serverRecordedAt: new Date().toISOString(),
  })),
});

/** The class on the floor waits for its list: that is the first thing to try. */
export function DemoToday({
  live,
  ...props
}: Omit<ComponentProps<typeof ClubToday>, "practice"> & { live: string | null }) {
  const [done, setDone] = useState(false);
  const save = useCallback<Save>(async (list) => {
    setDone(true);
    return keepOnScreen(list);
  }, []);
  return (
    <>
      {live ? (
        <p role="status" className="mb-5 max-w-[720px] rounded-[18px] bg-club-fill px-5 py-4 text-lg leading-snug">
          {done ? (
            <>
              <b className="font-semibold">Eso es todo: lista pasada.</b> En tu club, cada entrenadora lo hace desde su
              móvil, también sin cobertura, y tú ves aquí quién ha venido.
            </>
          ) : (
            <>
              Zaltyko lleva las listas, el horario y las cuotas de tu club de gimnasia.{" "}
              <b className="font-semibold">Pruébalo: son las cinco y veinte y {live} está entrenando.</b> Toca a quien
              falte y pulsa «Guardar lista».
            </>
          )}
        </p>
      ) : null}
      <ClubToday {...props} practice={save} />
    </>
  );
}
