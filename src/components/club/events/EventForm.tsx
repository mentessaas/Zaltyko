"use client";

import {
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";
import { clubRequest, errorText } from "@/lib/club-ui/request";
import {
  CATEGORIES_MAX,
  createEventSchema,
  EVENT_KINDS,
  updateEventSchema,
  type EventKind,
  type EventPoster,
} from "@/modules/club-events/domain/club-event";

import {
  apparatusOf,
  CALL_HEADINGS,
  withoutEmptyHeadings,
  DISCIPLINES,
  type EventDiscipline,
} from "@/modules/club-events/domain/competition";

import {
  presetsFor,
  type CategoryPreset,
  type PresetList,
} from "@/modules/club-events/domain/category-presets";

import { CLOSED, type Openness } from "@/modules/club-events/domain/open-event";

import { ClubDialog } from "../ClubDialog";
import { ClubIcon } from "../ClubIcon";
import { ClubButton } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { OpennessFields } from "./OpenPieces";
import { EVENT_LOOKS } from "./words";

interface CategoryDraft {
  key: string;
  id?: string;
  name: string;
  from: string;
  to: string;
  places: string;
  /** «Salto, Paralelas, Barra, Suelo». */
  programme: string;
  ranked: boolean;
}

const text = (value: number | null) => (value === null ? "" : String(value));
/** «12», «12,50»: what she writes, in cents. Something else is not a price. */
const cents = (value: string) => {
  const plain = value.replace(/\s|€|\$/g, "").replace(",", ".");
  if (!plain) return null;
  return /^\d{1,6}(\.\d{1,2})?$/.test(plain)
    ? Math.round(Number(plain) * 100) || null
    : Number.NaN;
};
const whole = (value: string) =>
  value.trim()
    ? /^\d{1,4}$/.test(value.trim())
      ? Number(value)
      : Number.NaN
    : null;
/** The name of the only category, until she says otherwise. */
const ONLY = "Categoría única";
const linesOf = (written: string) =>
  written
    .split(",")
    .map((line) => line.trim())
    .filter(Boolean);
/** The first one is there already: a friendly may have no categories at all. */
const newCategory = (name = ""): CategoryDraft => ({
  key: crypto.randomUUID(),
  name,
  from: "",
  to: "",
  places: "",
  programme: "",
  ranked: true,
});

/** Creating an event or changing it. Only what a poster says; the gymnasts come later, from each club. */
export function EventForm({
  organizationId,
  currency,
  country,
  disciplines,
  today,

  event,
  opens = false,
  onClose,
  onSaved,
}: {
  organizationId: string;
  currency: string;
  /** Of the club: the lists of its federation and how each apparatus is called there. */
  country: string | null;
  /** What the club trains, the first one chosen. */
  disciplines: readonly EventDiscipline[];
  today: string;

  /** The one that is being changed; null, a new one. */
  event: {
    id: string;
    revision: number;
    poster: EventPoster;
    clubs: number;
  } | null;
  /** A new one says who sees it and who may go. */
  opens?: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const before = event?.poster;
  const request = useRef(crypto.randomUUID());
  const [kind, setKind] = useState<EventKind>(before?.kind ?? "friendly");
  const [discipline, setDiscipline] = useState<EventDiscipline | null>(
    before ? before.discipline : (disciplines[0] ?? null)
  );
  const [title, setTitle] = useState(before?.title ?? "");
  const [startsOn, setStartsOn] = useState(before?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(before?.endsOn ?? "");
  const [startsAt, setStartsAt] = useState(before?.startsAt ?? "");
  const [place, setPlace] = useState(before?.place ?? "");
  const [closesOn, setClosesOn] = useState(before?.closesOn ?? "");
  const [price, setPrice] = useState(
    before?.priceCents ? String(before.priceCents / 100).replace(".", ",") : ""
  );
  const [teamPrice, setTeamPrice] = useState(
    before?.teamPriceCents
      ? String(before.teamPriceCents / 100).replace(".", ",")
      : ""
  );
  const [places, setPlaces] = useState(text(before?.places ?? null));
  const [clubPlaces, setClubPlaces] = useState(
    text(before?.clubPlaces ?? null)
  );
  const [asksJudge, setAsksJudge] = useState(before?.asksJudge ?? false);
  const [details, setDetails] = useState(before?.details ?? "");
  const [contact, setContact] = useState(before?.contact ?? "");
  const [categories, setCategories] = useState<CategoryDraft[]>(
    () =>
      before?.categories.map((one) => ({
        key: one.id,
        id: one.id,
        name: one.name,
        from: text(one.bornFrom),
        to: text(one.bornTo),
        places: text(one.places),
        programme: one.programme.join(", "),
        ranked: one.ranked,
      })) ?? [newCategory(ONLY)]
  );
  const [openness, setOpenness] = useState<Openness>(CLOSED);
  const [busy, setBusy] = useState(false);
  /** What is wrong, and in which field: she is taken to it, also when it was closed. */
  const [error, setError] = useState<{
    words: string;
    field: string | null;
  } | null>(null);
  const alert = useRef<HTMLParagraphElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const look = EVENT_LOOKS[kind];
  const heading = event ? "Cambiar el evento" : "Un evento nuevo";

  const fail = (words: string, field: string | null = null) => {
    setError({ words, field });
    setBusy(false);
    requestAnimationFrame(() => {
      const wrong = field ? form.current?.elements.namedItem(field) : null;
      if (!(wrong instanceof HTMLElement)) return alert.current?.focus();
      const closed = wrong.closest("details");
      if (closed) closed.open = true;
      wrong.focus();
      wrong.scrollIntoView?.({ block: "center" });
    });
  };
  const field = (name: string) => ({
    name,
    "aria-invalid": error?.field === name || undefined,
  });
  const put = (key: string, change: Partial<CategoryDraft>) =>
    setCategories((now) =>
      now.map((one) => (one.key === key ? { ...one, ...change } : one))
    );

  const save = async () => {
    if (busy) return;
    if (Number.isNaN(cents(price)))
      return fail("El precio va así: 12 o 12,50.", "priceCents");
    if (discipline === "gr" && Number.isNaN(cents(teamPrice)))
      return fail("El precio va así: 12 o 12,50.", "teamPriceCents");
    const wrongNumber = [
      ["places", places],
      ["clubPlaces", clubPlaces],
      ...categories.flatMap((one, index) => [
        [`categories.${index}.bornFrom`, one.from],
        [`categories.${index}.bornTo`, one.to],
        [`categories.${index}.places`, one.places],
      ]),
    ].find(([, value]) => Number.isNaN(whole(value!)));
    if (wrongNumber) return fail("Aquí van solo números.", wrongNumber[0]);
    const poster = {
      organizationId,
      kind,
      discipline,
      title,
      startsOn,
      endsOn: endsOn || startsOn,
      startsAt: startsAt || null,
      place,
      closesOn,
      priceCents: cents(price),
      teamPriceCents: discipline === "gr" ? cents(teamPrice) : null,
      places: whole(places),
      clubPlaces: whole(clubPlaces),
      asksJudge,
      details: withoutEmptyHeadings(details) || null,
      contact: contact || null,
      categories: categories.map((one) => ({
        ...(one.id ? { id: one.id } : {}),
        name: one.name,
        bornFrom: whole(one.from),
        bornTo: whole(one.to),
        places: whole(one.places),
        programme: linesOf(one.programme),
        ranked: one.ranked,
      })),
    };
    if (opens && !openness.forClubs && !openness.forPeople)
      return fail("Elige quién puede ir.");
    const read = event
      ? updateEventSchema.safeParse({ ...poster, revision: event.revision })
      : createEventSchema.safeParse({
          ...poster,
          clientRequestId: request.current,
        });
    if (!read.success) {
      const { issues } = read.error;
      const said =
        issues.find(
          ({ message }) =>
            !/^(Invalid|Too |Unrecognized|Expected)/.test(message)
        ) ?? issues[0]!;
      return fail(
        said === issues[0] &&
          /^(Invalid|Too |Unrecognized|Expected)/.test(said.message)
          ? "Ese número no puede ser. Míralo."
          : said.message,
        said.path.join(".")
      );
    }
    setBusy(true);
    setError(null);
    try {
      const done = await clubRequest<{ id?: string }>(
        event ? `/api/v1/owner/events/${event.id}` : "/api/v1/owner/events",
        {
          method: event ? "PUT" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            opens && !event ? { ...read.data, openness } : read.data
          ),
        }
      );
      onSaved(event?.id ?? done.id!);
    } catch (cause) {
      fail(errorText(cause));
    }
  };

  return (
    <ClubDialog
      open
      keep
      label={heading}
      onClose={onClose}
      className="w-[min(760px,calc(100%-24px))]"
    >
      <form
        ref={form}
        noValidate
        onChange={() => setError(null)}
        onSubmit={(submitted) => {
          submitted.preventDefault();
          void save();
        }}
      >
        <div
          style={groupVars(look)}
          className="relative isolate flex items-start justify-between gap-3 overflow-clip bg-group p-5 text-club-paper [--club-focus:#ffffff] sm:p-7"
        >
          <Cloth look={look} />
          <h2 className="relative text-[28px] font-bold leading-tight lg:text-[34px]">
            {heading}
          </h2>
          <ClubButton tone="onGroup" className="relative" onClick={onClose}>
            Cerrar
          </ClubButton>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 p-5 sm:p-7">
          <Part title="¿Qué es?">
            <div
              role="group"
              aria-label="¿Qué es?"
              className="flex flex-wrap gap-1.5"
            >
              {(Object.keys(EVENT_KINDS) as EventKind[]).map((one) => (
                <button
                  key={one}
                  type="button"
                  aria-pressed={one === kind}
                  onClick={() => setKind(one)}
                  className="min-h-12 rounded-[14px] bg-club-fill px-4 font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                >
                  {EVENT_KINDS[one]}
                </button>
              ))}
            </div>
            <div
              role="group"
              aria-label="¿De qué?"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  ...(Object.keys(DISCIPLINES) as EventDiscipline[]),
                  null,
                ] as const
              ).map((one) => (
                <button
                  key={one ?? "all"}
                  type="button"
                  aria-pressed={one === discipline}
                  onClick={() => setDiscipline(one)}
                  className="min-h-11 rounded-[14px] bg-club-fill px-3.5 text-[15px] font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                >
                  {one ? DISCIPLINES[one] : "De todo un poco"}
                </button>
              ))}
            </div>
            <Field
              {...field("title")}
              label="Cómo se llama"
              value={title}
              onChange={setTitle}
              maxLength={120}
            />
          </Part>
          <Part title="¿Cuándo y dónde?">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
              <Field
                {...field("startsOn")}
                label="Día"
                type="date"
                min={event ? undefined : today}
                value={startsOn}
                onChange={(value) => {
                  setStartsOn(value);
                  if (!endsOn || endsOn < value || endsOn === startsOn)
                    setEndsOn(value);
                }}
              />
              <Field
                {...field("closesOn")}
                label="Se apuntan hasta el"
                type="date"
                max={startsOn || undefined}
                value={closesOn}
                onChange={setClosesOn}
              />
            </div>
            <Field
              {...field("place")}
              label="Dónde es"
              value={place}
              onChange={setPlace}
              maxLength={200}
              hint="El pabellón y la calle, para que lleguen."
            />
          </Part>
          {opens && !event ? (
            <OpennessFields value={openness} onChange={setOpenness} />
          ) : null}
          <div className="grid gap-2">
            <Fold
              title="Hora, o más de un día"
              open={Boolean(
                before && (before.startsAt || before.endsOn !== before.startsOn)
              )}
            >
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
                <Field
                  {...field("startsAt")}
                  label="Hora a la que empieza"
                  type="time"
                  value={startsAt}
                  onChange={setStartsAt}
                />
                <Field
                  {...field("endsOn")}
                  label="Último día"
                  type="date"
                  min={startsOn || undefined}
                  value={endsOn}
                  onChange={setEndsOn}
                />
              </div>
            </Fold>
            <Fold
              title={
                categories.length > 1
                  ? `${categories.length} categorías`
                  : "Categorías y aparatos"
              }
              open={Boolean(
                before &&
                (before.categories.length > 1 ||
                  before.categories.some(
                    (one) =>
                      one.bornFrom ||
                      one.bornTo ||
                      one.places ||
                      one.programme.length
                  ))
              )}
            >
              <p className="text-club-soft">
                Con los años de nacimiento, Zaltyko pone a cada gimnasta en la
                suya. Si pones aparatos, luego puedes escribir las notas. Lo que
                no necesites, déjalo vacío.
              </p>
              <Presets
                lists={presetsFor(country, discipline, startsOn)}
                chosen={categories.map(({ name }) => name)}
                onToggle={(preset) =>
                  setCategories((now) => {
                    if (now.some(({ name }) => name === preset.name))
                      return now.length > 1
                        ? now.filter(({ name }) => name !== preset.name)
                        : [newCategory(ONLY)];
                    // The one that was there to begin with goes, if nobody has touched it.
                    const kept = now.filter(
                      (one) =>
                        one.id ||
                        one.name !== ONLY ||
                        one.from ||
                        one.to ||
                        one.places ||
                        one.programme
                    );
                    return [
                      ...kept,
                      {
                        ...newCategory(preset.name),
                        from: text(preset.bornFrom),
                        to: text(preset.bornTo),
                        programme: preset.programme.join(", "),
                      },
                    ];
                  })
                }
              />
              <ul className="grid gap-3">
                {categories.map((one, index) => (
                  <li
                    key={one.key}
                    className="grid gap-2 rounded-[18px] bg-club-bg p-4 shadow-[inset_0_0_0_1px_var(--club-line)]"
                  >
                    <Field
                      {...field(`categories.${index}.name`)}
                      label="Nombre"
                      value={one.name}
                      onChange={(name) => put(one.key, { name })}
                      maxLength={80}
                    />
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                      <Field
                        {...field(`categories.${index}.bornFrom`)}
                        label="Año, desde"
                        inputMode="numeric"
                        value={one.from}
                        onChange={(from) => put(one.key, { from })}
                        maxLength={4}
                      />
                      <Field
                        {...field(`categories.${index}.bornTo`)}
                        label="Hasta"
                        inputMode="numeric"
                        value={one.to}
                        onChange={(to) => put(one.key, { to })}
                        maxLength={4}
                      />
                      <Field
                        {...field(`categories.${index}.places`)}
                        label="Plazas"
                        inputMode="numeric"
                        value={one.places}
                        onChange={(value) => put(one.key, { places: value })}
                        maxLength={4}
                      />
                      {categories.length > 1 ? (
                        <ClubButton
                          tone="soft"
                          className="self-end"
                          aria-label={`Quitar ${one.name || `la categoría ${index + 1}`}`}
                          onClick={() =>
                            setCategories((now) =>
                              now.filter(({ key }) => key !== one.key)
                            )
                          }
                        >
                          Quitar
                        </ClubButton>
                      ) : null}
                    </div>
                    <Field
                      {...field(`categories.${index}.programme`)}
                      label="Qué se puntúa, separado por comas"
                      value={one.programme}
                      onChange={(programme) => put(one.key, { programme })}
                      maxLength={400}
                    />
                    {one.programme.trim() ? (
                      <Check
                        checked={one.ranked}
                        onChange={(ranked) => put(one.key, { ranked })}
                      >
                        Dar puestos, no solo notas
                      </Check>
                    ) : null}
                    {discipline ? (
                      <div
                        role="group"
                        aria-label={`Aparatos de ${one.name || "esta categoría"}`}
                        className="flex flex-wrap gap-1.5"
                      >
                        {apparatusOf(discipline, country).map((name) => {
                          const lines = linesOf(one.programme);
                          const on = lines.some(
                            (line) =>
                              line.toLocaleLowerCase("es") ===
                              name.toLocaleLowerCase("es")
                          );
                          return (
                            <button
                              key={name}
                              type="button"
                              aria-pressed={on}
                              onClick={() =>
                                put(one.key, {
                                  programme: (on
                                    ? lines.filter(
                                        (line) =>
                                          line.toLocaleLowerCase("es") !==
                                          name.toLocaleLowerCase("es")
                                      )
                                    : [...lines, name]
                                  ).join(", "),
                                })
                              }
                              className="min-h-11 rounded-[14px] bg-club-fill px-3.5 text-[15px] font-semibold hover:bg-club-fill-2 aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                            >
                              {name}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              {categories.length < CATEGORIES_MAX ? (
                <ClubButton
                  tone="soft"
                  className="justify-self-start"
                  onClick={() =>
                    setCategories((now) => [...now, newCategory()])
                  }
                >
                  Añadir otra categoría
                </ClubButton>
              ) : null}
            </Fold>
            <Fold
              title="Precio, plazas y contacto"
              open={Boolean(
                before &&
                (before.priceCents ||
                  before.teamPriceCents ||
                  before.places ||
                  before.clubPlaces ||
                  before.asksJudge ||
                  before.contact ||
                  before.details)
              )}
            >
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
                <Field
                  {...field("priceCents")}
                  label={`Precio por gimnasta (${currency === "EUR" ? "€" : currency})`}
                  inputMode="decimal"
                  value={price}
                  onChange={setPrice}
                  maxLength={9}
                  hint="Te lo pagan a ti, no por Zaltyko."
                />
                {discipline === "gr" ? (
                  <Field
                    {...field("teamPriceCents")}
                    label={`Precio por conjunto (${currency === "EUR" ? "€" : currency})`}
                    inputMode="decimal"
                    value={teamPrice}
                    onChange={setTeamPrice}
                    maxLength={9}
                    hint="Vacío: paga cada gimnasta."
                  />
                ) : null}
                <Field
                  {...field("places")}
                  label="Plazas en total"
                  inputMode="numeric"
                  value={places}
                  onChange={setPlaces}
                  maxLength={4}
                />
                <Field
                  {...field("clubPlaces")}
                  label="Como mucho, por club"
                  inputMode="numeric"
                  value={clubPlaces}
                  onChange={setClubPlaces}
                  maxLength={3}
                />
              </div>
              <Field
                {...field("contact")}
                label="Con quién hablar"
                value={contact}
                onChange={setContact}
                maxLength={120}
                hint="Un nombre y un teléfono o un correo. Lo ve quien tenga el enlace, y ahí te pide información."
              />
              <Check checked={asksJudge} onChange={setAsksJudge}>
                Cada club trae a alguien para puntuar
              </Check>
              <Details value={details} onChange={setDetails} />
            </Fold>
          </div>
        </div>
        <div className="sticky bottom-0 grid gap-2 border-t border-club-line bg-club-bg px-5 py-3 sm:px-7">
          <p
            ref={alert}
            role="alert"
            tabIndex={-1}
            className="font-semibold text-club-due outline-none empty:hidden"
          >
            {error?.words}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <ClubButton type="submit" disabled={busy}>
              {busy
                ? "Guardando…"
                : event
                  ? "Guardar los cambios"
                  : "Crear el evento"}
            </ClubButton>
            {event?.clubs ? (
              <p className="min-w-0 flex-1 basis-52 text-[15px] leading-snug text-club-soft">
                Los clubes apuntados verán si cambias el nombre, los días, la
                hora, el sitio, el plazo o el precio.
              </p>
            ) : null}
          </div>
        </div>
      </form>
    </ClubDialog>
  );
}

function Part({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div>
        <h3 className="text-xl font-semibold">{title}</h3>
        {hint ? <p className="mt-1 text-club-soft">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** What most events do not need, closed until she wants it. */
function Fold({
  title,
  open,
  children,
}: {
  title: string;
  open: boolean;
  children: ReactNode;
}) {
  return (
    <details
      open={open || undefined}
      className="group rounded-[18px] shadow-[inset_0_0_0_1px_var(--club-line)]"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-lg font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ClubIcon
          name="siguiente"
          className="text-club-soft group-open:rotate-180"
        />
      </summary>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 px-4 pb-4 pt-1">
        {children}
      </div>
    </details>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  ...input
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={cn(
          fieldClass,
          "aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--club-due)]"
        )}
        {...input}
      />
      {hint ? (
        <p
          id={`${id}-hint`}
          className="text-[15px] leading-snug text-club-soft"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** The categories of the federation, with their years and what each one does, to choose with a press. */
function Presets({
  lists,
  chosen,
  onToggle,
}: {
  lists: PresetList[];
  chosen: string[];
  onToggle: (preset: CategoryPreset) => void;
}) {
  const id = useId();
  const [which, setWhich] = useState("");
  const list = lists.find(({ label }) => label === which);
  if (!lists.length) return null;
  return (
    <div className="rounded-[18px] bg-club-fill p-4">
      <div className="grid gap-2 [--club-fill:var(--club-bg)]">
        <label htmlFor={id} className="font-semibold">
          Traer categorías de la federación
        </label>
        <select
          id={id}
          value={which}
          onChange={(changed) => setWhich(changed.target.value)}
          className={fieldClass}
        >
          <option value="">Elige una competición</option>
          {lists.map(({ label }) => (
            <option key={label}>{label}</option>
          ))}
        </select>
        {list ? (
          <>
            <div
              role="group"
              aria-label={`Categorías: ${list.label}`}
              className="flex flex-wrap gap-1.5"
            >
              {list.categories.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  aria-pressed={chosen.includes(preset.name)}
                  onClick={() => onToggle(preset)}
                  className="min-h-11 rounded-[14px] bg-club-fill px-3.5 text-[15px] font-semibold aria-pressed:bg-club-ink aria-pressed:text-club-bg"
                >
                  {preset.name}
                </button>
              ))}
            </div>
            <p className="text-[15px] text-club-soft">
              De la {list.source}. Puedes cambiar lo que quieras después.
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 font-medium">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-6 w-6 shrink-0 accent-[var(--club-go)]"
      />
      {children}
    </label>
  );
}

function Details({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-semibold">
        Más cosas que tengan que saber
      </label>
      <textarea
        id={id}
        rows={4}
        maxLength={1500}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${fieldClass} py-3`}
      />
      {value.trim() ? null : (
        <ClubButton
          tone="soft"
          className="justify-self-start"
          onClick={() => onChange(CALL_HEADINGS)}
        >
          Poner los apartados de una convocatoria
        </ClubButton>
      )}
    </div>
  );
}
