"use client";

import { useEffect, useMemo, useState } from "react";

import { initials } from "@/lib/club-ui/design";
import type { Who } from "@/lib/gymnast-avatar/gymnast";
import type { StaffAvatar } from "@/modules/gymnast-avatar/domain/staff-avatar";

import { ClubIcon } from "../ClubIcon";
import { clothOf, loadAvatarFiles, whoIs } from "./useGymnast";

interface Person { key: string; name: string; avatar?: StaffAvatar }

/** The faces of a team, drawn once. Null when nobody has made theirs: then there is no room for them. */
export function useFaces(people: readonly Person[]): Record<string, string> | null {
  const drawn = JSON.stringify(people.flatMap(({ key, avatar }) => (avatar ? [{ key, avatar }] : [])));
  const [faces, setFaces] = useState<Record<string, string>>({});
  useEffect(() => {
    const all = JSON.parse(drawn) as Array<{ key: string; avatar: StaffAvatar }>;
    if (!all.length) return;
    let gone = false;
    const draw = async (who: Who) => {
      const theirs = all.filter(({ avatar }) => whoIs(avatar.look) === who);
      if (!theirs.length || gone) return;
      const [{ createAvatar }, files] = await Promise.all([import("@/lib/gymnast-avatar/gymnast"), loadAvatarFiles(who)]);
      if (gone) return;
      const one = createAvatar(files, { calm: true, who });
      try {
        for (const { key, avatar } of theirs) {
          // The page goes on between one and the next.
          await new Promise((done) => setTimeout(done, 16));
          if (gone) return;
          one.wear(avatar.look, clothOf(avatar.leotard));
          const face = one.picture(144, 144, { pose: "quieta", closeUp: 0.86, yaw: 0.2 });
          setFaces((had) => ({ ...had, [key]: face }));
        }
      } finally {
        one.dispose();
      }
    };
    // One body after the other. If one cannot come, the initials are still there.
    void draw("woman")
      .catch(() => undefined)
      .then(() => draw("man"))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [drawn]);
  return useMemo(() => (drawn === "[]" ? null : faces), [drawn, faces]);
}

/** The name is beside it: this is not read aloud. */
export function TeamFace({ person: { name, avatar }, face }: { person: Person; face?: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-14 w-14 shrink-0 place-items-center overflow-clip rounded-full bg-club-fill font-semibold"
      style={avatar && { background: `color-mix(in srgb, ${avatar.leotard.color.light}, #fff 38%)`, color: "#161a3a" }}
    >
      {face ? (
        // Drawn here, a moment ago: there is nothing to fetch or to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={face} alt="" className="block h-full w-full" />
      ) : (
        // Somebody of the team whose name nobody has written yet has no initials.
        initials(name) || <ClubIcon name="cuenta" className="h-7 w-7" />
      )}
    </span>
  );
}
