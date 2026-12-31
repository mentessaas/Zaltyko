"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";

import { ClubButton, Segmented } from "../controls";

export interface MessageLine {
  id: string;
  name: string;
  email: string;
  about: string;
  facts: string | null;
  text: string;
  when: string;
  answered: boolean;
  mail: string;
}

type Which = "waiting" | "answered";

/** What people wrote on the contact page, the ones waiting first. The answer goes from her own mail. */
export function AdminMessages({ messages }: { messages: readonly MessageLine[] }) {
  const waiting = messages.filter(({ answered }) => !answered);
  const [which, setWhich] = useState<Which>(waiting.length ? "waiting" : "answered");
  const shown = which === "waiting" ? waiting : messages.filter(({ answered }) => answered);
  return (
    <>
      <div className="mt-5">
        <Segmented
          label="Qué mensajes"
          value={which}
          onChange={setWhich}
          options={[
            { value: "waiting", label: "Por contestar" },
            { value: "answered", label: "Contestados" },
          ]}
        />
      </div>
      {shown.length ? (
        <ul className="mt-5 grid gap-3 lg:max-w-[860px]">
          {shown.map((message) => (
            <Message key={message.id} message={message} />
          ))}
        </ul>
      ) : (
        <p className="mt-5 rounded-[18px] bg-club-fill p-5 text-lg">
          {which === "waiting" ? "Todo contestado." : "Todavía no has contestado ninguno."}
        </p>
      )}
    </>
  );
}

function Message({ message }: { message: MessageLine }) {
  const router = useRouter();
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { id, name, email, about, facts, text, when, answered, mail } = message;
  const note = async (value: boolean) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await clubRequest(`/api/super-admin/contact-requests/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answered: value }),
      });
      router.refresh();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="min-w-0 rounded-[22px] bg-club-fill p-5 lg:p-6">
      <h2 className="break-words text-xl font-bold leading-tight">{name}</h2>
      <p className="mt-1 break-words text-club-soft">
        {about}. {when}
      </p>
      {facts ? <p className="mt-2 break-words font-semibold">{facts}</p> : null}
      <p className="mt-3 max-w-[62ch] whitespace-pre-line break-words text-lg leading-snug">{text}</p>
      <p className="mt-3 break-all text-club-soft">{email}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {answered ? (
          <ClubButton tone="ghost" disabled={busy} onClick={() => void note(false)}>
            Volver a dejarlo por contestar
          </ClubButton>
        ) : (
          <>
            {opened ? (
              <ClubButton disabled={busy} onClick={() => void note(true)}>
                {busy ? "Un momento…" : "Ya le he contestado"}
              </ClubButton>
            ) : (
              <ClubButton asChild>
                <a href={mail} onClick={() => setOpened(true)}>
                  Contestar en mi correo
                </a>
              </ClubButton>
            )}
            {opened ? null : (
              <ClubButton tone="ghost" disabled={busy} onClick={() => void note(true)}>
                No hace falta contestar
              </ClubButton>
            )}
          </>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-3 font-semibold text-club-due">
          {error}
        </p>
      ) : null}
    </li>
  );
}
