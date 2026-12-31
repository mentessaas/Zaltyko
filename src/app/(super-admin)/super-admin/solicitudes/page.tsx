import type { Metadata } from "next";

import { AdminMessages } from "@/components/club/admin/AdminMessages";
import { EmptyStage, StageHeader } from "@/components/club/EmptyStage";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { loadDeskMessages } from "@/modules/admin-desk/application/desk";
import { mailTo } from "@/modules/admin-desk/domain/desk";
import { answerTo, REASONS } from "@/modules/admin-desk/domain/messages";

import { SuperAdminContactInbox } from "../components/SuperAdminContactInbox";
import { requireAdminViewer } from "../viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mensajes | Zaltyko por dentro", robots: { index: false, follow: false } };

const when = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export default async function AdminMessagesPage() {
  if (!isNewUiEnabled()) return <SuperAdminContactInbox />;
  const { name: me } = await requireAdminViewer();
  const messages = await loadDeskMessages();
  if (!messages.length) {
    return (
      <EmptyStage of="familia" as="h1" title="Nadie ha escrito todavía">
        <p>Lo que escriban en la página de contacto sale aquí, aunque el aviso no llegue a tu correo.</p>
      </EmptyStage>
    );
  }
  const waiting = messages.filter(({ answered }) => !answered).length;
  return (
    <>
      <StageHeader
        of="familia"
        title={waiting ? (waiting === 1 ? "Un mensaje por contestar" : `${waiting} mensajes por contestar`) : "Está todo contestado"}
      />
      <AdminMessages
        messages={messages.map((message) => ({
          id: message.id,
          name: message.name,
          email: message.email,
          about: [message.club, REASONS[message.reason]].filter(Boolean).join(". ") || "Desde la web",
          facts: message.facts,
          text: message.text,
          when: capital(when.format(message.at)),
          answered: message.answered,
          mail: mailTo(message.email, answerTo(message, me)),
        }))}
      />
    </>
  );
}
