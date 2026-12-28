"use client";

import dynamic from "next/dynamic";

/** Its code only travels when it is shown. */
export const Licences = dynamic(() => import("./Licences").then((module) => module.Licences));
