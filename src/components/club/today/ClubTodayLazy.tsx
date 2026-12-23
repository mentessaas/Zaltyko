"use client";

import dynamic from "next/dynamic";

/**
 * Painted on the server as always, but its code only travels when it is shown:
 * with the switch off, `/owner` does not carry it. Goes away with the switch.
 */
export const ClubToday = dynamic(() => import("./ClubToday").then((module) => module.ClubToday));
