"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { cn } from "@/lib/utils";
import { CLUB_PAGE_PATH, FOUND, saveClubPageSchema, WHOM, WRITTEN, type OwnClubPage, type Whom } from "@/modules/club-page/domain/club-page";

import { ClubButton, Segmented } from "../controls";
import { Cloth, groupVars } from "../Leotard";
import { fieldClass } from "../schedule/fields";
import { webLook } from "../web/looks";
import { ClubFace } from "./ClubPage";

type Look = "clubs" | "everybody";
const LOOK = webLook("frambuesa", "v");

/** The direction writes the page of its club, decides who finds it and who writes to it, and sees it with the eyes of the others. */
export function ClubPageEditor({
  organizationId,
  page,
  club,
}: {
  organizationId: string;
  page: OwnClubPage;
  club: { name: string; country: string | null; sports: string[]; logoUrl: string | null; trial: string | null };
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState({
    city: page.city, region: page.region ?? "", about: page.about ?? "", website: page.website?.replace("https://", "") ?? "", instagram: page.instagram ?? "", phone: page.phone ?? "", email: page.email ?? "",
    showsPhone: page.showsPhone, showsEmail: page.showsEmail, foundBy: page.foundBy, writtenBy: page.writtenBy,
  });
  const [eyes, setEyes] = useState<Look>("clubs");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ words: string; field?: string } | null>(null);
  const [said, setSaid] = useState("");
  const put = (change: Partial<typeof value>) => {
    setError(null);
    setSaid("");
    setValue((now) => ({ ...now, ...change }));
  };
  const finds = value.foundBy === "everybody" || (value.foundBy === "clubs" && eyes === "clubs");
  const writes = value.writtenBy === "everybody" || (value.writtenBy === "clubs" && eyes === "clubs");
  const fail = (words: string, field?: string) => {
    setError({ words, field });
    setBusy(false);
    const wrong = field ? form.current?.elements.namedItem(field) : null;
    if (wrong instanceof HTMLElement) wrong.focus();
  };
  const save = async () => {
    if (busy) return;
    const read = saveClubPageSchema.safeParse({ organizationId, revision: page.revision, ...value });
    if (!read.success) {
      const wrong = read.error.issues[0]!;
      return fail(wrong.message, String(wrong.path[0] ?? ""));
    }
    setBusy(true);
    setError(null);
    try {
      await clubRequest("/api/v1/owner/club-page", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(read.data) });
      setSaid("Guardado.");
      router.refresh();
    } catch (cause) {
      return fail(errorText(cause));
    }
    setBusy(false);
  };
  const text = (name: "city" | "region" | "website" | "instagram" | "phone" | "email", label: string, max: number, hint?: string, type = "text") => (
    <Text name={name} label={label} hint={hint} type={type} max={max} value={value[name]} wrong={error?.field === name} onChange={(next) => put({ [name]: next })} />
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-10">
      <form
        ref={form}
        noValidate
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-8"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {page.hidden ? <p className="rounded-[18px] bg-club-fill p-4 font-medium">Zaltyko ha retirado esta ficha y nadie más la ve. Escríbenos a hola@zaltyko.com.</p> : null}
        <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <h2 className="text-2xl font-bold">Lo que cuenta</h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {text("city", "Ciudad", 80)}
            {text("region", "Provincia o región", 80)}
          </div>
          <label className="grid gap-1 font-semibold">
            Tu club en unas líneas
            <textarea name="about" rows={4} maxLength={400} value={value.about} onChange={(event) => put({ about: event.target.value })} className={`${fieldClass} py-3`} />
          </label>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {text("website", "Web", 200, "Por ejemplo: tuclub.com")}
            {text("instagram", "Instagram", 80, "Solo el nombre")}
          </div>
          <p className="text-club-soft">
            El nombre, las disciplinas y el logo son los que ya tiene el club. El logo se cambia en{" "}
            <Link href={`/owner/settings?${new URLSearchParams({ organizationId })}`} className="font-semibold underline underline-offset-4">
              Ajustes
            </Link>
            .{club.trial ? " El botón de la clase de prueba sale porque tu enlace para pedirla está encendido." : ""}
          </p>
        </section>
        <Choice title="¿Quién te encuentra?" value={value.foundBy} words={FOUND} onChange={(foundBy) => put({ foundBy })} />
        <Choice title="¿Quién te escribe?" value={value.writtenBy} words={WRITTEN} onChange={(writtenBy) => put({ writtenBy })}>
          <p className="text-club-soft">Los mensajes llegan al correo de la dirección, y quien escribe no ve tu dirección hasta que contestes.</p>
        </Choice>
        <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <h2 className="text-2xl font-bold">Teléfono y correo</h2>
          <p className="text-club-soft">Solo salen si lo marcas, y entonces los ve cualquiera que abra la ficha.</p>
          {text("phone", "Teléfono", 30, undefined, "tel")}
          <Check checked={value.showsPhone} onChange={(showsPhone) => put({ showsPhone })}>
            Enseñar el teléfono
          </Check>
          {text("email", "Correo", 254, undefined, "email")}
          <Check checked={value.showsEmail} onChange={(showsEmail) => put({ showsEmail })}>
            Enseñar el correo
          </Check>
        </section>
        <div className="sticky bottom-[calc(var(--club-tabs-height,0px)+8px)] z-10 grid gap-2 rounded-[18px] bg-club-bg p-3 shadow-[0_0_0_1px_var(--club-line),0_10px_30px_#0a062026]">
          <p role={error ? "alert" : "status"} className={cn("font-semibold empty:hidden", error && "text-club-due")}>
            {error?.words ?? said}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <ClubButton type="submit" disabled={busy}>
              {busy ? "Guardando…" : "Guardar la ficha"}
            </ClubButton>
            {page.slug && !page.hidden ? (
              <ClubButton asChild tone="ghost">
                <Link href={`${CLUB_PAGE_PATH}/${page.slug}`} target="_blank">
                  Abrirla
                </Link>
              </ClubButton>
            ) : null}
          </div>
        </div>
      </form>
      <section aria-labelledby="club-page-eyes" className="order-first min-w-0 lg:sticky lg:top-6 lg:order-none">
        <h2 id="club-page-eyes" className="mb-3 text-2xl font-bold">
          Así la ven
        </h2>
        <Segmented<Look>
          label="Quién mira la ficha"
          value={eyes}
          onChange={setEyes}
          options={[
            { value: "clubs", label: "Otro club" },
            { value: "everybody", label: "Cualquiera" },
          ]}
        />
        <div style={groupVars(LOOK)} className="club-sunny relative isolate mt-3 overflow-clip rounded-[26px] p-6 sm:p-8">
          <Cloth look={LOOK} />
          <div className="relative">
          <ClubFace
            as="h2"
            page={{
              ...club,
              city: value.city.trim() || "Tu ciudad",
              region: value.region.trim() || null,
              about: value.about.trim() || null,
              website: value.website.trim() ? `https://${value.website.trim().replace(/^https?:\/\//i, "")}` : null,
              instagram: value.instagram.trim().replace(/^@/, "") || null,
              phone: value.showsPhone ? value.phone.trim() || null : null,
              email: value.showsEmail ? value.email.trim() || null : null,
            }}
          />
          <p className="mt-6 w-fit rounded-xl bg-[#161a3a] px-4 py-2.5 font-semibold text-white">{writes ? "Te puede escribir" : "No te puede escribir"}</p>
          </div>
        </div>
        <p className="mt-3 font-medium">{finds ? (eyes === "clubs" ? "Te encuentra dentro de Zaltyko." : "Te puede encontrar en Google cuando hayamos comprobado tu club.") : "No te encuentra: solo la abre si le pasas la dirección."}</p>
      </section>
    </div>
  );
}

function Choice({ title, value, words, onChange, children }: { title: string; value: Whom; words: Record<Whom, string>; onChange: (value: Whom) => void; children?: React.ReactNode }) {
  const name = useId();
  return (
    <fieldset className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      <legend className="mb-3 font-club-display text-2xl font-bold">{title}</legend>
      {(Object.keys(WHOM) as Whom[]).map((one) => (
        <label key={one} className={cn("flex min-h-14 cursor-pointer items-start gap-3 rounded-[16px] bg-club-fill px-4 py-3 hover:bg-club-fill-2", one === value && "shadow-[inset_0_0_0_2.5px_var(--club-ink)]")}>
          <input type="radio" name={name} checked={one === value} onChange={() => onChange(one)} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-ink)]" />
          <span className="min-w-0">
            <b className="block font-semibold">{WHOM[one]}</b>
            <span className="text-club-soft">{words[one]}</span>
          </span>
        </label>
      ))}
      {children}
    </fieldset>
  );
}

function Text({ name, label, hint, value, wrong, max, type, onChange }: { name: string; label: string; hint?: string; value: string; wrong: boolean; max: number; type: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        maxLength={max}
        aria-invalid={wrong || undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(fieldClass, "aria-[invalid=true]:shadow-[inset_0_0_0_2px_var(--club-due)]")}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-[15px] text-club-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 font-medium">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-6 w-6 shrink-0 accent-[var(--club-go)]" />
      {children}
    </label>
  );
}
