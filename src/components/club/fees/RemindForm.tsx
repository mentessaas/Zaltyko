"use client";

import { useEffect, useRef, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { DispatchResult, ReminderPreview } from "@/modules/payment-reminders/application/dispatch";

import { cn } from "@/lib/utils";

import { ClubButton } from "../controls";
import { joinNames } from "../gymnasts/facts";

interface RemindFormProps {
  organizationId: string;
  locationId: string | null;
  /** Of what can be reminded by e-mail; empty when it cannot. */
  chargeIds: string[];
  /** The message ready in WhatsApp, for who has a telephone. */
  whatsapp?: { href: string; text: string } | null;
  /** Who pays. The address stays half hidden, as in the rest of the panel. */
  name: string;
  settingsHref: string;
  onCancel: () => void;
  onSent: (who: string) => void;
}

/** The exact message, before it is sent. The text belongs to the club: it is changed once, for everybody. */
export function RemindForm({
  organizationId,
  locationId,
  chargeIds,
  whatsapp = null,
  name,
  settingsHref,
  onCancel,
  onSent,
}: RemindFormProps) {
  const byMail = chargeIds.length > 0;
  const [preview, setPreview] = useState<ReminderPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const body = JSON.stringify({
    organizationId,
    ...(locationId ? { locationId } : {}),
    selection: { kind: "charges", chargeIds },
  });

  useEffect(() => {
    if (!byMail) return;
    const controller = new AbortController();
    clubRequest<ReminderPreview>("/api/v1/owner/billing/payment-reminders/preview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: controller.signal,
    })
      .then((found) => {
        if (found.samples.length) setPreview(found);
        else setError("Ahora no se le puede recordar.");
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(errorText(cause));
      });
    return () => controller.abort();
  }, [body, attempt, byMail]);
  useEffect(() => {
    if (!preview) return;
    box.current?.focus({ preventScroll: true });
    box.current?.parentElement?.scrollIntoView({ block: "nearest" });
  }, [preview]);

  async function send() {
    if (busy || !preview) return;
    setBusy(true);
    setError("");
    try {
      const result = await clubRequest<DispatchResult>("/api/v1/owner/billing/payment-reminders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
      if (result.sent > 0 && result.failed === 0)
        return onSent(preview.samples.length > 1 ? joinNames(preview.samples.map(({ recipient }) => recipient)) : name);
      setError(
        result.sent > 0
          ? "Se ha enviado una parte. Vuelve a intentarlo dentro de un rato para el resto."
          : "No se ha podido enviar. Vuelve a intentarlo dentro de un rato."
      );
    } catch (cause) {
      setError(errorText(cause));
    }
    setBusy(false);
  }

  return (
    <div className="mt-3 grid scroll-mb-[calc(var(--club-tabs-height,0px)+12px)] lg:ml-auto lg:max-w-[620px] grid-cols-[minmax(0,1fr)] gap-4 rounded-[20px] bg-club-fill p-4 lg:p-5">
      {preview ? (
        <div ref={box} tabIndex={-1} className="grid gap-2 outline-none">
          {/* Two people who pay get one email each. */}
          {preview.samples.map((sample) => (
            <div key={sample.recipient} className="grid gap-2">
              <p className="text-club-soft">
                Correo para {preview.samples.length > 1 ? sample.recipient : `${name}, ${sample.recipient}`}
              </p>
              <p className="font-semibold">{sample.subject}</p>
              <p
                tabIndex={0}
                className="max-h-[260px] overflow-auto whitespace-pre-line rounded-[14px] bg-club-bg p-3.5"
              >
                {sample.text}
              </p>
            </div>
          ))}
        </div>
      ) : error || !byMail ? null : (
        <p role="status" className="text-club-soft">
          Preparando el mensaje…
        </p>
      )}
      {whatsapp ? (
        <div className={cn("grid justify-items-start gap-2", byMail && "order-last border-t border-club-line pt-4")}>
          <p className="text-club-soft">{byMail ? "O por WhatsApp, desde tu teléfono" : `WhatsApp para ${name}`}</p>
          <p className="w-full break-words rounded-[14px] bg-club-bg p-3.5">{whatsapp.text}</p>
          <ClubButton asChild tone={byMail ? "soft" : "go"} className={byMail ? "bg-club-bg" : undefined}>
            <a href={whatsapp.href} target="_blank" rel="noopener noreferrer">
              Abrirlo en WhatsApp
            </a>
          </ClubButton>
          <p className="text-[15px] text-club-soft">Lo envías tú: aquí no quedará apuntado.</p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="font-semibold text-club-due">
          {error}
        </p>
      ) : null}
      <p className="flex flex-wrap items-center gap-2">
        {preview ? (
          <ClubButton disabled={busy} onClick={() => void send()}>
            {busy ? "Enviando…" : "Enviar por correo"}
          </ClubButton>
        ) : error && byMail ? (
          <ClubButton
            tone="soft"
            className="bg-club-bg"
            onClick={() => {
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            Volver a intentarlo
          </ClubButton>
        ) : null}
        <ClubButton tone="ghost" onClick={onCancel}>
          Cancelar
        </ClubButton>
        {byMail ? <a
          href={settingsHref}
          className="ml-auto inline-flex min-h-11 items-center font-semibold text-club-soft underline-offset-4 hover:underline"
        >
          Cambiar el mensaje
        </a> : null}
      </p>
    </div>
  );
}
