"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { ClubPageView } from "@/modules/club-page/domain/club-page";

import { ClubButton } from "../controls";
import { joinNames } from "../gymnasts/facts";
import { fieldClass } from "../schedule/fields";
import { Sheet } from "../web/WebFrame";

/** What a club tells of itself, on its cloth. The preview of the direction draws the same. */
export function ClubFace({ page, as: Heading = "h1" }: { page: Omit<ClubPageView, "slug" | "mayWrite" | "writeInside" | "indexed">; as?: "h1" | "h2" }) {
  // «Málaga, España»: a province often has the name of its town.
  const place = [page.city, page.region === page.city ? null : page.region, page.country].filter(Boolean).join(", ");
  const sports = joinNames(page.sports.map((sport, at) => (at ? sport.toLocaleLowerCase("es") : sport)));
  const links = [
    page.website ? { href: page.website, label: page.website.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") } : null,
    page.instagram ? { href: `https://www.instagram.com/${page.instagram}/`, label: `Instagram: @${page.instagram}` } : null,
    page.phone ? { href: `tel:${page.phone.replace(/[^+\d]/g, "")}`, label: page.phone } : null,
    page.email ? { href: `mailto:${page.email}`, label: page.email } : null,
  ].filter((one) => one !== null);
  return (
    <>
      {page.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- A private link of minutes, already small.
        <img src={page.logoUrl} alt={`Logo de ${page.name}`} className="mb-5 h-24 max-w-[220px] rounded-[18px] bg-white object-contain p-3" />
      ) : null}
      <Heading className="max-w-[18ch] text-balance break-words text-[clamp(36px,7vw,72px)] font-bold !leading-[1.02]">{page.name}</Heading>
      <p className="mt-3 text-xl font-semibold">{place}</p>
      <p className="mt-1 text-lg font-medium">{sports}</p>
      {page.about ? <p className="mt-5 max-w-[46ch] whitespace-pre-line text-lg leading-snug lg:text-xl">{page.about}</p> : null}
      {page.trial ? (
        <p className="mt-6">
          <Link href={page.trial} prefetch={false} target={Heading === "h2" ? "_blank" : undefined} className="inline-flex min-h-[52px] items-center rounded-[16px] bg-[#161a3a] px-5 text-lg font-semibold text-white">
            Pedir una clase de prueba
          </Link>
        </p>
      ) : null}
      {links.length ? (
        <ul className="mt-5 grid justify-items-start gap-1">
          {links.map(({ href, label }) => (
            <li key={href} className="min-w-0 max-w-full">
              <a href={href} target={href.startsWith("https") ? "_blank" : undefined} rel="noopener noreferrer nofollow ugc" className="inline-flex min-h-11 items-center break-all font-semibold underline underline-offset-4">
                {label}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** Writing to a club without seeing its address. */
export function WriteToClub({ slug, club, email = "", name = "" }: { slug: string; club: string; email?: string; name?: string }) {
  const id = useId();
  const [value, setValue] = useState({ name, email, text: "", company: "" });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  if (sent) {
    return (
      <section className="p-5 sm:p-7 lg:p-9" role="status">
        <h2 className="text-2xl font-bold">Enviado</h2>
        <p className="mt-2">
          Le ha llegado a {club}. Te contestarán a {value.email}.
        </p>
      </section>
    );
  }
  const put = (change: Partial<typeof value>) => {
    setError("");
    setValue((now) => ({ ...now, ...change }));
  };
  const send = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await clubRequest("/api/public/club-message", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, ...value }) });
      setSent(true);
    } catch (cause) {
      setError(errorText(cause));
    }
    setBusy(false);
  };
  return (
    <section aria-labelledby={`${id}-title`} className="p-5 sm:p-7 lg:p-9">
      <h2 id={`${id}-title`} className="text-2xl font-bold">
        Escribir a {club}
      </h2>
      <form
        noValidate
        className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label className="grid gap-1 font-semibold">
          Tu nombre
          <input value={value.name} maxLength={120} autoComplete="name" onChange={(event) => put({ name: event.target.value })} className={fieldClass} />
        </label>
        <label className="grid gap-1 font-semibold">
          Tu correo
          <input type="email" value={value.email} maxLength={254} autoComplete="email" onChange={(event) => put({ email: event.target.value })} className={fieldClass} />
        </label>
        <label className="grid gap-1 font-semibold">
          Mensaje
          <textarea rows={5} value={value.text} maxLength={1500} onChange={(event) => put({ text: event.target.value })} className={`${fieldClass} py-3`} />
        </label>
        <input type="text" name="company" value={value.company} onChange={(event) => put({ company: event.target.value })} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
        <p role="alert" className="font-semibold text-club-due empty:hidden">
          {error}
        </p>
        <ClubButton type="submit" className="justify-self-start" disabled={busy}>
          {busy ? "Enviando…" : "Enviar"}
        </ClubButton>
        <p className="text-[15px] text-club-soft">Al club le llegan tu nombre, tu correo y lo que escribas. Zaltyko no guarda el mensaje. No escribas datos de salud.</p>
      </form>
    </section>
  );
}

export function ClubPageBody({ page, signIn, name, email }: { page: ClubPageView; signIn: string | null; name: string; email: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-12">
      <div className="min-w-0 lg:pt-6">
        <ClubFace page={page} />
        <p className="mt-8 text-[15px]">
          ¿Algo no está bien?{" "}
          <Link href="/avisos-de-contenido" className="font-semibold underline underline-offset-4">
            Avísanos
          </Link>
          .
        </p>
      </div>
      {page.mayWrite ? (
        <Sheet>
          <WriteToClub slug={page.slug} club={page.name} name={name} email={email} />
        </Sheet>
      ) : page.writeInside && signIn ? (
        <Sheet>
          <section className="p-5 sm:p-7 lg:p-9">
            <h2 className="text-2xl font-bold">Escribir a {page.name}</h2>
            <p className="mt-2">Le escriben otros clubes y entrenadoras de Zaltyko. Si eres de uno, entra con tu cuenta.</p>
            <ClubButton asChild className="mt-4">
              <Link href={signIn} prefetch={false}>
                Entrar
              </Link>
            </ClubButton>
          </section>
        </Sheet>
      ) : null}
    </div>
  );
}
