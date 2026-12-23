"use client";

import dynamic from "next/dynamic";

/** Its code only travels when it is shown, as `ClubTodayLazy`. Goes away with the switch. */
export const EntryShell = dynamic(() => import("./EntryShell").then((module) => module.EntryShell));
