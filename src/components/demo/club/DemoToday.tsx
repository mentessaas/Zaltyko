"use client";

import type { ComponentProps } from "react";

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

export function DemoToday(props: Omit<ComponentProps<typeof ClubToday>, "practice">) {
  return <ClubToday {...props} practice={keepOnScreen} />;
}
