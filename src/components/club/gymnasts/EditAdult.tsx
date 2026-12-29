"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import type { OwnerGuardianContacts, UpdatedOwnerGuardianContacts } from "@/modules/families/application/owner-guardian-contacts";
import { normalizeOwnerGuardianContact, readWrittenPhone } from "@/modules/families/domain/guardian-contact-normalization";

import { ClubButton } from "../controls";
import { fieldClass } from "../schedule/fields";
import { useSend } from "../use-send";

const KINDS = ["phone", "email"] as const;
type Contacts = OwnerGuardianContacts["contacts"];

/** What she wrote, as it is kept; null when it is not whole. */
function read(kind: (typeof KINDS)[number], written: string, country: string | null): string | null {
  if (kind === "phone") return readWrittenPhone(written, country);
  const mail = normalizeOwnerGuardianContact("email", written);
  return mail.success ? mail.value : null;
}

/** Another phone or another e-mail for somebody of her family. Each one is saved by itself: the first may be in and the second not. */
export function EditAdult({
  organizationId,
  locationId,
  adult,
  country,
  onSaved,
}: {
  organizationId: string;
  locationId: string;
  adult: { guardianId: string; name: string };
  /** Where the club is: telephones are written there without a prefix. */
  country: string | null;
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [contacts, setContacts] = useState<Contacts | null>(null);
  const [now, setNow] = useState({ phone: "", email: "" });
  const [failed, setFailed] = useState("");
  const [missing, setMissing] = useState("");
  const { busy, again, held, error, setError, send } = useSend();
  const opener = useRef<HTMLButtonElement>(null);
  const phone = useRef<HTMLInputElement>(null);
  /** One of the two is in: the record has to be read again however this ends. */
  const stored = useRef(false);
  const url = `/api/v1/owner/guardians/${encodeURIComponent(adult.guardianId)}/contacts`;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    clubRequest<OwnerGuardianContacts>(`${url}?${new URLSearchParams({ organizationId, locationId })}`, { signal: controller.signal })
      .then(({ contacts: found }) => {
        setContacts(found);
        setNow({ phone: found.phone?.value ?? "", email: found.email?.value ?? "" });
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setFailed(errorText(cause));
      });
    return () => controller.abort();
  }, [open, url, organizationId, locationId]);

  const ready = contacts !== null;
  useEffect(() => {
    if (ready) phone.current?.focus();
  }, [ready]);

  const leave = () => {
    if (stored.current) onSaved();
    stored.current = false;
    setOpen(false);
    setContacts(null);
    setFailed("");
    setMissing("");
    setError("");
    requestAnimationFrame(() => opener.current?.focus());
  };
  /** Saves the first that is different, and then looks again. */
  const save = (of: Contacts) => {
    const kind = KINDS.find((one) => now[one].trim() !== (of[one]?.value ?? ""));
    if (!kind) return leave();
    if (!now[kind].trim()) return setMissing(kind === "phone" ? "El teléfono no se puede dejar vacío: escribe otro." : "El correo no se puede dejar vacío: escribe otro.");
    const value = read(kind, now[kind], country);
    if (!value) return setMissing(kind === "phone" ? "Ese teléfono no está completo. Si es de otro país, escríbelo con su prefijo." : "Ese correo no está bien escrito.");
    const before = of[kind];
    if (value === before?.value) {
      // The same one, written in another way.
      setNow((all) => ({ ...all, [kind]: value }));
      return setPending(of);
    }
    void send<UpdatedOwnerGuardianContacts>(
      {
        url,
        method: "PATCH",
        body: { organizationId, locationId, kind, expectedContactId: before?.contactId ?? null, expectedValue: before?.value ?? null, expectedUpdatedAt: before?.updatedAt ?? null, value },
        name: "club-adult-edit",
      },
      ({ contacts: saved }) => {
        stored.current = true;
        setContacts(saved);
        // What the server keeps may be written in another way.
        setNow((all) => ({ ...all, [kind]: saved[kind]?.value ?? "" }));
        const other = KINDS.find((one) => one !== kind)!;
        if (now[other].trim() === (saved[other]?.value ?? "")) leave();
        else setPending(saved);
      }
    );
  };
  /** The second of the two waits until the first has finished. */
  const [pending, setPending] = useState<Contacts | null>(null);
  useEffect(() => {
    if (!pending || busy) return;
    setPending(null);
    save(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, busy]);

  if (!open) {
    return (
      <button
        ref={opener}
        type="button"
        aria-label={`Cambiar el teléfono o el correo de ${adult.name}`}
        onClick={() => setOpen(true)}
        className="-my-1 inline-flex min-h-11 items-center justify-self-start font-semibold text-club-soft underline-offset-4 hover:text-club-ink hover:underline"
      >
        Cambiar teléfono o correo
      </button>
    );
  }
  const field = (id: keyof typeof now, label: string, extra: object) => (
    <label className="grid gap-1.5 font-semibold">
      {label}
      <input
        {...extra}
        value={now[id]}
        disabled={held}
        autoComplete="off"
        onChange={({ target }) => {
          setNow((all) => ({ ...all, [id]: target.value }));
          setMissing("");
        }}
        className={fieldClass}
      />
    </label>
  );
  const problem = missing || error || failed;
  const half = stored.current && problem ? " Lo otro ya está guardado." : "";
  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        if (contacts) save(contacts);
      }}
      className="grid gap-3 rounded-2xl p-4 shadow-[inset_0_0_0_2px_var(--club-line)]"
    >
      {contacts ? (
        <>
          {field("phone", "Teléfono", { ref: phone, type: "tel", inputMode: "tel", maxLength: 60 })}
          {field("email", "Correo", { type: "email", maxLength: 254 })}
        </>
      ) : failed ? null : (
        <p role="status" className="text-club-soft">
          Abriendo sus datos…
        </p>
      )}
      {problem ? (
        <p role="alert" className="font-semibold text-club-due">
          {problem}
          {half}
        </p>
      ) : null}
      <p className="flex flex-wrap gap-2">
        {contacts ? (
          <ClubButton type="submit" aria-disabled={busy}>
            {busy ? "Guardando…" : again ? "Volver a intentarlo" : "Guardar"}
          </ClubButton>
        ) : null}
        <ClubButton tone="ghost" disabled={held} onClick={leave}>
          Cancelar
        </ClubButton>
      </p>
    </form>
  );
}
