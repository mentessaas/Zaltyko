"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";

import type { CampSummary } from "@/modules/camps/application/camps";
import type { Camp, CampInput, ClubSignup } from "@/modules/camps/domain/camp";
import type { CampProposal } from "@/modules/camps/domain/proposal";
import { money } from "@/modules/business-week/domain/words";
import { fullDay, spanText } from "@/modules/group-season/domain/words-of-days";

import { ClubDialog } from "../ClubDialog";
import { ClubNotice } from "../ClubNotice";
import { ClubButton } from "../controls";
import { groupVars, Leotard } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { useSend } from "../use-send";
import { CampForm } from "./CampForm";
import { SPORT_LOOKS } from "./pieces";

const toInput = ({ id: _id, currency: _currency, status: _status, token: _token, version: _version, ...camp }: Camp): CampInput => camp;
const families = (n: number) => (n === 1 ? "una familia" : `${n} familias`);

/** One camp for the club: how it goes, what to decide, who comes and what to change. */
export function CampPanel({ organizationId, camp, signups, summary, proposal, today, sportName, url }: { organizationId: string; camp: Camp; signups: ClubSignup[]; summary: CampSummary; proposal: CampProposal; today: string; sportName: string; url: string }) {
  const router = useRouter();
  const [open, setOpen] = useState<"change" | "cancel" | { remove: ClubSignup } | null>(null);
  const [said, setSaid] = useState("");
  const status = useRef<HTMLParagraphElement>(null);
  const { held, busy, error, setError, send } = useSend();
  const { count, due, over } = summary;
  const off = camp.status === "cancelled";
  const query = new URLSearchParams({ organizationId });
  const path = `/api/v1/owner/camps/${camp.id}`;
  const cash = (cents: number) => money(cents, camp.currency);
  const after = (text: (told: number) => string) => ({ told }: { told: number }) => {
    setOpen(null);
    setSaid(text(told));
    router.refresh();
    requestAnimationFrame(() => status.current?.focus({ preventScroll: true }));
  };
  const command = (action: "go" | "cancel", text: (told: number) => string) => send<{ told: number }>({ url: path, body: { organizationId, version: camp.version, action }, name: `camp-${action}` }, after(text), () => router.refresh());
  const signup = (one: ClubSignup, action: "paid" | "unpaid" | "remove" | "erase", text: string) => send<{ told: number }>({ url: `${path}/signups/${one.id}`, body: { organizationId, action }, name: `camp-signup-${action}` }, after(() => text), () => router.refresh());
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid(what);
    } catch {
      setSaid("No se ha podido copiar. Mantén pulsado el texto y cópialo.");
    }
  };

  const title = off ? "Cancelado" : over ? `Vinieron ${count.in}` : camp.status === "going" ? `Se hace: ${count.in === 1 ? "viene" : "vienen"} ${count.in}` : count.missing ? (due ? `No se ha llegado: hay ${count.in} de ${camp.minimum}` : count.missing === 1 ? "Falta 1 para que salga" : `Faltan ${count.missing} para que salga`) : count.left ? "Ya llega al mínimo" : "Está lleno";
  const invite = `${spanText(camp.startsOn, camp.endsOn)} hacemos «${camp.name}», de ${sportName}. ${count.left ? "Hay sitio" : "Está lleno, pero hay lista de espera"}${camp.outsiders ? " y puede venir también quien no es del club" : ""}. Apúntate aquí: ${url}`;
  const rows = (state: ClubSignup["state"]) => signups.filter((one) => one.state === state);
  const list = rows("in").map((one) => `${one.name} (${one.birthYear}). ${one.contact}${one.phone ? `, ${one.phone}` : ""}`).join("\n");
  const erased = signups.some(({ name, state }) => name === null && state === "in");
  const box = "grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[22px] bg-club-bg p-5 shadow-[0_0_0_1px_var(--club-line)]";

  const people = (heading: string, all: ClubSignup[], extra?: (one: ClubSignup) => ReactNode) => all.length ? (
    <section aria-label={heading} className="grid gap-1">
      <h2 className="text-xl font-bold">{heading}</h2>
      <ul>
        {all.map((one) => (
          <li key={one.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-club-line py-3 first:border-0">
            <div className="min-w-[180px] flex-1">
              <b className="block break-words font-semibold">{one.name}, de {one.birthYear}</b>
              <span className="block break-words text-club-soft">
                {one.contact}. <a href={`mailto:${one.email}`} className="underline underline-offset-4">{one.email}</a>
                {one.phone ? <>. <a href={`tel:${one.phone.replace(/[^+\d]/gu, "")}`} className="underline underline-offset-4">{one.phone}</a></> : null}
                {one.ours ? "" : ". No es del club"}
              </span>
            </div>
            {extra?.(one)}
          </li>
        ))}
      </ul>
    </section>
  ) : null;
  const canChange = !off && !over;
  const pays = (one: ClubSignup) => camp.priceCents ? (
    <ClubButton tone="soft" disabled={held} aria-label={`${one.paidOn ? "Quitar el pago de" : "Ya ha pagado"} ${one.name}`} onClick={() => signup(one, one.paidOn ? "unpaid" : "paid", one.paidOn ? "Quitado." : "Apuntado.")}>{one.paidOn ? "Pagado. Deshacer" : "Ya ha pagado"}</ClubButton>
  ) : null;
  const takeOut = (one: ClubSignup) => canChange ? <ClubButton tone="ghost" disabled={held} aria-label={`Quitar a ${one.name}`} onClick={() => { setError(""); setOpen({ remove: one }); }}>Quitar</ClubButton> : null;

  return (
    <div className="mx-auto grid max-w-[860px] grid-cols-[minmax(0,1fr)] gap-5">
      <Link href={`/owner/campus?${query}`} className="min-h-11 justify-self-start py-2 font-semibold underline underline-offset-4">Todos los campus</Link>
      <section style={groupVars(SPORT_LOOKS[camp.sport])} className={box}>
        <div className="flex items-center gap-3.5">
          <Leotard look={SPORT_LOOKS[camp.sport]} className="w-12" />
          <div className="min-w-0">
            <p className="break-words font-semibold">{camp.name}</p>
            <h1 className="text-[30px] font-bold leading-tight">{title}</h1>
          </div>
        </div>
        <p className="text-club-soft first-letter:uppercase">{sportName}. {spanText(camp.startsOn, camp.endsOn)}, de {camp.opensAt.replace(/^0/, "")} a {camp.closesAt.replace(/^0/, "")}. {camp.priceCents ? cash(camp.priceCents) : "Gratis"}.</p>
        {off ? null : (
          <>
            <div role="img" aria-label={`${count.in} de ${camp.places} plazas. Mínimo, ${camp.minimum}`} className="relative h-[18px] rounded-full bg-club-fill-2">
              <span className="absolute inset-y-0 left-0 rounded-full bg-group" style={{ width: `${(count.in / camp.places) * 100}%` }} />
              <span className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded bg-club-ink" style={{ left: `${(camp.minimum / camp.places) * 100}%` }} />
            </div>
            <p>
              Hay {count.in}. El mínimo es {camp.minimum} y caben {camp.places}.{count.waiting ? ` En la lista de espera, ${count.waiting}.` : ""}
              {camp.status === "open" && !over ? (due ? " Hoy toca decidir." : ` Decides el ${fullDay(camp.decideOn)}.`) : ""}
            </p>
            {camp.priceCents ? (
              <p className="rounded-[18px] bg-club-fill p-4">
                {count.result === null ? <>Entran <b className="font-bold">{cash(count.income)}</b>.</> : count.result >= 0 ? <>Ahora te quedan <b className="font-bold">{cash(count.result)}</b>.</> : <>Ahora faltan <b className="font-bold">{cash(-count.result)}</b> para cubrir lo que te cuesta.</>}
                <span className="block text-club-soft">Han pagado {count.paid} de {count.in}.{count.result === null ? "" : ` Entran ${cash(count.income)} y te cuesta ${cash(camp.costCents!)}.`}</span>
              </p>
            ) : null}
          </>
        )}
        {count.owed ? <p className="font-semibold text-club-due">Hay que devolver {cash(count.owed * camp.priceCents)}: {count.owed === 1 ? "una persona había pagado y ya no viene" : `${count.owed} personas habían pagado y ya no vienen`}.</p> : null}
        {off && count.paid ? <p className="font-semibold text-club-due">Hay que devolver {cash(count.paid * camp.priceCents)} a quien ya había pagado.</p> : null}
        {canChange ? (
          <p className="flex flex-wrap gap-2">
            {camp.status === "open" && count.in ? <ClubButton tone={count.missing ? "soft" : "go"} disabled={held} onClick={() => command("go", (told) => `Hecho. Se lo decimos a ${families(told)}.`)}>{count.missing ? `Hacerlo igual con ${count.in}` : "Decir que se hace"}</ClubButton> : null}
            <ClubButton tone="soft" disabled={held} onClick={() => { setError(""); setOpen("change"); }}>Cambiar algo</ClubButton>
            <ClubButton tone="ghost" disabled={held} onClick={() => { setError(""); setOpen("cancel"); }}>Cancelarlo</ClubButton>
          </p>
        ) : null}
        {error && !open ? <p role="alert" className="font-semibold text-club-due">{error}</p> : null}
      </section>

      {canChange && today < camp.startsOn ? (
        <section className={box}>
          <h2 className="text-xl font-bold">Dalo a conocer</h2>
          <label className="grid gap-1.5 font-semibold">La página para apuntarse<input readOnly value={url} onFocus={(event) => event.target.select()} className={fieldClass} /></label>
          <p className="break-words rounded-[18px] bg-club-fill p-4">{invite}</p>
          <p className="flex flex-wrap gap-2">
            <ClubButton onClick={() => copy(invite, "Mensaje copiado. Pégalo en el grupo.")}>Copiar el mensaje</ClubButton>
            <ClubButton tone="soft" asChild><a href={url} target="_blank" rel="noopener">Ver la página</a></ClubButton>
          </p>
        </section>
      ) : null}

      <section className={box}>
        {erased ? <p>Han pasado treinta días y hemos borrado los nombres. Vinieron {count.in}.</p> : signups.length ? (
          <>
            {people(off ? "Tenían plaza" : "Tienen plaza", rows("in"), (one) => <>{pays(one)}{takeOut(one)}</>)}
            {list && !off ? <ClubButton tone="soft" className="justify-self-start" onClick={() => copy(list, "Lista copiada, para quien entrena.")}>Copiar la lista</ClubButton> : null}
            {people("En la lista de espera", rows("waiting"), takeOut)}
            {people("No han confirmado su correo", rows("sent"), takeOut)}
            {people("Pagaron y ya no vienen", rows("out").filter(({ paidOn }) => paidOn), (one) => <ClubButton tone="soft" disabled={held} onClick={() => signup(one, "unpaid", "Apuntado como devuelto.")}>Ya lo he devuelto</ClubButton>)}
            {people("Ya no vienen", rows("out").filter(({ paidOn, name }) => !paidOn && name), (one) => <ClubButton tone="ghost" disabled={held} aria-label={`Borrar los datos de ${one.name}`} onClick={() => signup(one, "erase", "Borrado.")}>Borrar sus datos</ClubButton>)}
          </>
        ) : <p>Todavía no se ha apuntado nadie. Cuando alguien se apunte, saldrá aquí.</p>}
      </section>

      <ClubDialog open={open === "change"} onClose={() => setOpen(null)} label="Cambiar el campus" keep className="m-auto max-h-[calc(100dvh-24px)] w-[min(760px,calc(100vw-24px))]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 p-4 sm:p-6">
          <h2 className="text-[28px] font-bold">Cambiar algo</h2>
          {count.in + count.waiting ? <p className="text-club-soft">Si cambias los días, las horas, el sitio o el precio, se lo decimos a {families(count.in + count.waiting)}.</p> : null}
          <CampForm key={camp.version} sport={camp.sport} proposal={proposal} camp={toInput(camp)} currency={camp.currency} today={today} busy={held && busy} error={error} label="Guardar" onCancel={() => setOpen(null)}
            onSave={(next) => send<{ told: number }>({ url: path, body: { organizationId, version: camp.version, action: "change", camp: next }, name: "camp-change" }, after((told) => (told ? `Guardado. Se lo decimos a ${families(told)}.` : "Guardado.")))} />
        </div>
      </ClubDialog>
      <ClubDialog open={open !== null && open !== "change"} onClose={() => setOpen(null)} label="Confirmar" className="m-auto w-[min(480px,calc(100vw-24px))]">
        <div className="grid gap-4 p-5">
          <h2 className="text-2xl font-bold">{open === "cancel" ? `¿Cancelamos «${camp.name}»?` : open && open !== "change" ? `¿Quitamos a ${open.remove.name}?` : ""}</h2>
          <p>{open === "cancel" ? `${count.in + count.waiting ? `Escribimos a ${families(count.in + count.waiting)} para que no vengan.` : "No hay nadie apuntado."} No se puede deshacer.` : "Su familia recibe un correo, y su plaza pasa a quien va primero en la lista de espera."}</p>
          {error ? <p role="alert" className="font-semibold text-club-due">{error}</p> : null}
          <p className="flex flex-wrap gap-2">
            <ClubButton tone="danger" disabled={held && busy} onClick={() => (open === "cancel" ? command("cancel", (told) => (told ? `Cancelado. Se lo decimos a ${families(told)}.` : "Cancelado.")) : open && open !== "change" ? signup(open.remove, "remove", open.remove.state === "in" && count.waiting ? "Hecho. Su plaza es ahora de quien iba primero en la lista." : open.remove.state === "in" ? "Hecho. Su plaza queda libre." : "Hecho.") : undefined)}>{busy ? "Un momento…" : open === "cancel" ? "Cancelarlo" : "Quitar"}</ClubButton>
            <ClubButton tone="ghost" disabled={held && busy} onClick={() => setOpen(null)}>Dejarlo como está</ClubButton>
          </p>
        </div>
      </ClubDialog>
      <ClubNotice ref={status} onClose={() => setSaid("")}>{said}</ClubNotice>
    </div>
  );
}
