"use client";

import Link from "next/link";
import { useState } from "react";

import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { clubRequest, commandKey, errorText } from "@/lib/club-ui/request";
import type { HomeGroup } from "@/modules/owner-dashboard/application/club-home";

import { EmptyStage } from "../EmptyStage";
import { ClubIcon } from "../ClubIcon";
import { ClubButton, LeotardPicker } from "../controls";
import { Cloth, groupVars, Leotard } from "../Leotard";

interface WardrobeProps {
  organizationId: string;
  groups: HomeGroup[];
  canDress: boolean;
  /** The group being dressed; the first one while none is chosen. */
  open: string | null;
  onOpen: (groupId: string) => void;
  /** Missing for who cannot create one now. */
  onAdd?: () => void;
  /** The season of a group, and whether it has one. Null for a group that cannot have it. */
  seasonOf?: (group: HomeGroup) => { href: string; ready: boolean } | null;
  /** What was saved is still on its way back from the server. */
  refreshing: boolean;
  onSaved: (text: string) => void;
  /** Reads the groups again: some of them may have been saved. */
  onFailed: () => void;
}

const same = (one: LeotardLook, other: LeotardLook) => one.color.id === other.color.id && one.cut.id === other.cut.id;

/**
 * The leotard of each group. One nobody chose is only a proposal, and choosing
 * for a group could move the proposals of the others: so saving keeps what is
 * on screen for all of them. Only what differs from the server is sent.
 */
export function Wardrobe({
  organizationId,
  groups,
  canDress,
  open,
  onOpen,
  onAdd,
  seasonOf,
  refreshing,
  onSaved,
  onFailed,
}: WardrobeProps) {
  const [chosen, setChosen] = useState<ReadonlyMap<string, LeotardLook>>(new Map());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const busy = saving || refreshing;

  const lookOf = ({ groupId, look }: HomeGroup) => chosen.get(groupId) ?? look;
  const current = groups.find(({ groupId }) => groupId === open) ?? groups[0];
  const changed = groups.filter((group) => !same(lookOf(group), group.look));
  const pending = changed.length ? groups.filter((group) => !group.chosen || changed.includes(group)) : [];

  async function save() {
    if (busy) return;
    setSaving(true);
    setError("");
    try {
      for (const group of pending) {
        const { color, cut } = lookOf(group);
        await clubRequest(`/api/v1/owner/groups/${group.groupId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json", "idempotency-key": commandKey("club-leotard") },
          body: JSON.stringify({ organizationId, leotard: { color: color.base, cut: cut.id } }),
        });
      }
      onSaved(
        changed.length === 1
          ? `${changed[0]!.name} ya tiene su maillot.`
          : `Guardados los maillots de ${changed.length} grupos.`
      );
    } catch (cause) {
      setError(errorText(cause));
      onFailed();
    } finally {
      setSaving(false);
    }
  }

  const add = onAdd ? (
    <button
      type="button"
      onClick={onAdd}
      className="grid content-start justify-items-center gap-1.5 rounded-2xl border-2 border-dashed border-club-line px-1.5 py-2.5 text-center text-sm font-semibold leading-tight hover:bg-club-fill"
    >
      <span className="grid h-[45px] place-items-center">
        <ClubIcon name="mas" />
      </span>
      Nuevo grupo
    </button>
  ) : null;

  if (!current) {
    return (
      <EmptyStage
        of="club"
        title="Viste a tu primer grupo"
        actions={onAdd ? <ClubButton onClick={onAdd}>Crear un grupo</ClubButton> : null}
      >
        <p>Todavía no hay grupos. Al crear el primero le damos un maillot para reconocerlo.</p>
      </EmptyStage>
    );
  }
  const look = lookOf(current);
  const season = seasonOf?.(current);
  const twin = groups.find((group) => group !== current && same(lookOf(group), look));
  return (
    <section aria-label="Maillots de los grupos">
      <h2 className="text-2xl font-bold">Los maillots del club</h2>
      <p className="mb-4 mt-1.5 text-club-soft">
        Cada grupo se reconoce por el suyo en el horario, las listas y los cobros.
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)] overflow-clip rounded-[26px] shadow-[inset_0_0_0_1px_var(--club-line)] lg:grid-cols-[340px_minmax(0,1fr)]">
        <div
          style={groupVars(look)}
          // On a phone it stays in sight while she chooses further down.
          className="club-edge isolate flex items-center gap-4 overflow-clip bg-group p-3 text-club-paper max-lg:sticky max-lg:top-0 max-lg:z-10 lg:relative lg:grid lg:content-center lg:justify-items-center lg:gap-3 lg:p-6 lg:text-center"
        >
          <Cloth look={look} />
          <span className="relative shrink-0 rounded-[18px] bg-club-paper px-3 py-2.5 lg:rounded-[26px] lg:px-6 lg:py-5">
            <Leotard look={look} className="w-[52px] lg:w-[148px]" />
          </span>
          <p className="relative min-w-0" aria-live="polite">
            <b className="block break-words font-club-display text-2xl font-bold leading-tight">{current.name}</b>
            {look.color.name}, {look.cut.name.toLowerCase()}
            {twin ? <span className="block font-semibold">Es igual que el de {twin.name}</span> : null}
          </p>
        </div>
        <div className="grid content-start gap-6 p-4 sm:p-6">
          <div role="group" aria-label="Grupo" className="grid grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-1.5">
            {groups.map((group) => (
              <button
                key={group.groupId}
                type="button"
                aria-pressed={group === current}
                onClick={() => onOpen(group.groupId)}
                className="grid content-start justify-items-center gap-1.5 rounded-2xl bg-club-fill px-1.5 py-2.5 text-center text-sm font-semibold leading-tight aria-pressed:shadow-[inset_0_0_0_3px_var(--club-ink)]"
              >
                <Leotard look={lookOf(group)} />
                <span className="max-w-full break-words">{group.name}</span>
              </button>
            ))}
            {add}
          </div>
          {canDress ? (
            <LeotardPicker
              look={look}
              onChange={(next) => {
                setError("");
                setChosen((all) => new Map(all).set(current.groupId, next));
              }}
            />
          ) : null}
          {season ? (
            <ClubButton asChild tone="soft" className="justify-self-start">
              <Link href={season.href}>{season.ready ? `La temporada de ${current.name}` : `Preparar la temporada de ${current.name}`}</Link>
            </ClubButton>
          ) : null}
          {changed.length ? (
            // Always under the thumb, as the button of the list.
            <div className="sticky bottom-[var(--club-tabs-height,0px)] -mx-[15px] -mb-[15px] flex flex-wrap items-center gap-2 rounded-b-[25px] border-t border-club-line bg-club-bg p-[15px] sm:-mx-[23px] sm:-mb-[23px] sm:px-[23px] lg:static lg:m-0 lg:border-0 lg:p-0">
              {error ? (
                <p role="alert" className="basis-full font-semibold text-club-due">
                  {error}
                </p>
              ) : null}
              <ClubButton onClick={() => void save()} disabled={busy}>
                {busy
                  ? "Guardando…"
                  : changed.length === 1
                    ? `Guardar el de ${changed[0]!.name}`
                    : `Guardar los ${changed.length} maillots`}
              </ClubButton>
              <ClubButton
                tone="ghost"
                disabled={busy}
                onClick={() => {
                  setError("");
                  setChosen(new Map());
                }}
              >
                Deshacer
              </ClubButton>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
