"use client";

import { useTheme } from "next-themes";
import { useState } from "react";

import { AttendanceDots, GroupPanel, RollCall, type AttendanceMark } from "@/components/club/attendance";
import { ClassBlock } from "@/components/club/ClassBlock";
import { ClubButton, GroupChip, LeotardPicker, Segmented } from "@/components/club/controls";
import { Leotard } from "@/components/club/Leotard";
import { LEOTARD_COLORS, LEOTARD_CUTS, resolveLeotards } from "@/lib/club-ui/design";

// Every name here is invented.
const GROUPS = [
  { id: "g1", name: "Base 1", color: "#d11a57", cut: "v", from: "16:15", coach: "Marta", worn: true },
  { id: "g2", name: "Base 3", color: "#08754a", cut: "diag", from: "17:30", coach: "Marta", worn: false },
  { id: "g3", name: "Rítmica mini", color: "#6a3bd6", cut: "wave", from: "17:45", coach: "Nerea", worn: false },
  { id: "g4", name: "Rítmica conjunto", color: "#c94600", cut: "sun", from: "19:00", coach: "Nerea", worn: false },
  { id: "g5", name: "Nivel 5", color: "#8c1a3c", cut: "gems", from: "19:15", coach: "Iván", worn: false },
  { id: "g6", name: "Masculina base", color: "#0868b8", cut: "band", variant: "artistic_male", from: "16:30", coach: "Iván", worn: true },
];
const GYMNASTS = [
  "Abril Cano", "Blanca Rey", "Candela Vidal", "Claudia Sanz", "Elena Mora", "Irene Prat",
  "Julia Cruz", "Lucía Vega", "Lucía Gil", "Martina Soto", "Noa Campos", "Valeria Díaz",
].map((name, i) => ({ id: `a${i}`, name, trial: i === 11 }));
// The hard case: a full hall, compound and repeated names.
const FULL_HALL = Array.from({ length: 40 }, (_, i) => ({
  id: `b${i}`,
  name: [
    "Lucía de la Fuente", "Lucía del Río", "María José Ruiz", "María del Mar Soto", "Maximiliana Etxeberria",
    "Noa", "Ángela Fernández-Villaverde", "Inés Prat",
  ][i % 8] + (i < 8 ? "" : ` ${"ABCDE"[Math.floor(i / 8)]}.`),
}));
const HISTORY: (AttendanceMark | null)[] = ["present", "present", "absent", "present", "late", null, "excused", "present"];
const initialLooks = resolveLeotards(GROUPS);

export function ClubShowcase() {
  const { resolvedTheme, setTheme } = useTheme();
  const [looks, setLooks] = useState(initialLooks);
  const [open, setOpen] = useState("g2");
  const [filter, setFilter] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>({});
  const [saved, setSaved] = useState(false);
  const [full, setFull] = useState(false);
  const [view, setView] = useState<"owe" | "paid">("owe");
  const group = GROUPS.find(({ id }) => id === open)!;
  const look = looks.get(open)!;

  return (
    <main className="mx-auto grid max-w-[1280px] gap-12 px-4 py-8 lg:px-7">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-[31px] font-bold lg:text-[40px]">Piezas de la interfaz nueva</h1>
        <div className="flex gap-2">
          <ClubButton tone="soft" aria-pressed={full} onClick={() => setFull(!full)}>
            Clase de 40
          </ClubButton>
          <ClubButton tone="soft" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
            Día o noche
          </ClubButton>
        </div>
      </div>

      <GroupPanel look={look} name={group.name} facts={[`Desde las ${group.from}`, "Tapiz grande", `con ${group.coach}`]} live={!group.worn}>
        <RollCall
          look={look}
          gymnasts={full ? FULL_HALL : GYMNASTS}
          marks={marks}
          onMark={(id, mark) => setMarks((all) => ({ ...all, [id]: mark }))}
          onSave={() => setSaved(true)}
          saved={saved}
        />
      </GroupPanel>

      <section className="grid gap-4">
        <h2 className="text-2xl font-bold">La tarde</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {GROUPS.map(({ id, name, from, coach, worn }) => (
            <ClassBlock
              key={id}
              look={looks.get(id)!}
              name={name}
              detail={`${from}, ${coach}`}
              worn={worn}
              current={id === open}
              onClick={() => setOpen(id)}
              className="h-20"
            />
          ))}
        </div>
      </section>

      <section className="grid gap-4">
        <h2 className="text-2xl font-bold">Filtrar por grupo</h2>
        <div className="flex flex-wrap gap-2">
          <GroupChip name="Todas" pressed={filter === null} onClick={() => setFilter(null)} />
          {GROUPS.map(({ id, name }, i) => (
            <GroupChip key={id} name={name} look={looks.get(id)} detail={8 + i} pressed={filter === id} onClick={() => setFilter(id)} />
          ))}
        </div>
        <Segmented
          label="Mostrar"
          className="justify-self-start"
          options={[{ value: "owe", label: "Deben (6)" }, { value: "paid", label: "Pagadas (56)" }]}
          value={view}
          onChange={setView}
        />
        <p className="flex flex-wrap items-center gap-4">
          <AttendanceDots marks={HISTORY} />
          <AttendanceDots marks={[]} />
        </p>
      </section>

      <section className="grid gap-4">
        <h2 className="text-2xl font-bold">El maillot de {group.name}</h2>
        <LeotardPicker look={look} onChange={(next) => setLooks((all) => new Map(all).set(open, next))} />
      </section>

      <section className="grid gap-4">
        <h2 className="text-2xl font-bold">Botones</h2>
        <div className="flex flex-wrap items-center gap-2">
          <ClubButton>Ya ha pagado</ClubButton>
          <ClubButton tone="soft">Recordar</ClubButton>
          <ClubButton tone="ghost">Cancelar</ClubButton>
          <ClubButton tone="danger">Quitar la clase</ClubButton>
          <ClubButton disabled>Guardando…</ClubButton>
        </div>
      </section>

      <section className="grid gap-4">
        <h2 className="text-2xl font-bold">Todos los maillots</h2>
        <ul className="flex flex-wrap gap-3">
          {(["leotard", "singlet"] as const).flatMap((shape) =>
            LEOTARD_CUTS.map((cut, i) => (
              <li key={`${shape}-${cut.id}`} className="grid justify-items-center gap-1 text-sm">
                <Leotard look={{ color: LEOTARD_COLORS[i], cut, shape }} name="Noa Campos" className="w-16" />
                {LEOTARD_COLORS[i].name}
              </li>
            )),
          )}
        </ul>
      </section>
    </main>
  );
}
