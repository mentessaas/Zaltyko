"use client";

import dynamic from "next/dynamic";

/** Their code only travels when they are shown, as `ClubTodayLazy`. Goes away with the switch. */
export const ClubStep = dynamic(() => import("./ClubStep").then((module) => module.ClubStep));
export const ListStep = dynamic(() => import("./ListStep").then((module) => module.ListStep));
export const WeekStep = dynamic(() => import("./WeekStep").then((module) => module.WeekStep));
export const SetupFrame = dynamic(() => import("./SetupFrame").then((module) => module.SetupFrame));
