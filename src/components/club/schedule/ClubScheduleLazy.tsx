"use client";

import dynamic from "next/dynamic";

/** Its code only travels when it is shown, as `ClubTodayLazy`. Goes away with the switch. */
export const ClubSchedule = dynamic(() => import("./ClubSchedule").then((module) => module.ClubSchedule));
