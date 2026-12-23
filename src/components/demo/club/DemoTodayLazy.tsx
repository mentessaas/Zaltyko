"use client";

import dynamic from "next/dynamic";

/** With the switch off, `/demo` does not carry the new screen. Goes away with the switch. */
export const DemoToday = dynamic(() => import("./DemoToday").then((module) => module.DemoToday));
