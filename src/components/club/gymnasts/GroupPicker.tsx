import type { AthleteList } from "@/modules/owner-directory/application/list-athletes";

import { ClubIcon } from "../ClubIcon";
import { Leotard } from "../Leotard";

interface GroupPickerProps {
  groups: ReadonlyArray<Pick<AthleteList["groups"][number], "groupId" | "name" | "look">>;
  /** Several when more than one may be chosen. */
  value: string | null | readonly string[];
  onChange: (groupId: string) => void;
  /** Says what the choice is for; read aloud. */
  labelledBy: string;
}

/** Choosing a group by its leotard. */
export function GroupPicker({ groups, value, onChange, labelledBy }: GroupPickerProps) {
  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      className="grid grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-1.5"
    >
      {groups.map((group) => (
        <button
          key={group.groupId}
          type="button"
          aria-pressed={Array.isArray(value) ? value.includes(group.groupId) : group.groupId === value}
          onClick={() => onChange(group.groupId)}
          className="grid justify-items-center gap-1.5 rounded-2xl bg-club-fill px-1.5 py-2.5 text-center text-sm font-semibold leading-tight aria-pressed:shadow-[inset_0_0_0_3px_var(--club-ink)]"
        >
          {group.look ? <Leotard look={group.look} /> : <ClubIcon name="gimnastas" className="h-10 w-10" />}
          <span className="max-w-full break-words">{group.name}</span>
        </button>
      ))}
    </div>
  );
}
