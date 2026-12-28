"use client";

import dynamic from "next/dynamic";

/** Its code only travels when it is shown, as `ClubTodayLazy`. Goes away with the switch. */
export const ClubFees = dynamic(() => import("./ClubFees").then((module) => module.ClubFees));
export const GroupFees = dynamic(() => import("./GroupFees").then((module) => module.GroupFees));
export const MonthFees = dynamic(() => import("./MonthFees").then((module) => module.MonthFees));
export const ExtraCharge = dynamic(() => import("./ExtraCharge").then((module) => module.ExtraCharge));
