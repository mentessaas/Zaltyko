"use client";

import Link from "next/link";
import { useOwnerPlanPolicy } from "./owner-plan-usage-store";
import { ownerTone } from "./owner-ui";

// Comprobando: polvo (información). Comprobación fallida: error recuperable en
// señal. Solo lectura confirmada por el plan: aviso en ocre (no es un fallo).
const CHECKING_CLASS = `mt-5 ${ownerTone.noticeNeutral}`;
const ERROR_CLASS = `mt-5 ${ownerTone.noticeError}`;
const WARNING_CLASS = `mt-5 ${ownerTone.noticeWarning}`;

export function OwnerOperationalReadOnlyNotice({
  organizationId,
  enabled = true,
  subscriptionLinks = true,
  attendanceOpen = false,
}: {
  organizationId: string;
  enabled?: boolean;
  /** False for coaches (P1 #8): they cannot open Plan, so no link to it. */
  subscriptionLinks?: boolean;
  /** Taking the list never stops for the plan: says so where lists are taken. */
  attendanceOpen?: boolean;
}) {
  const policy = useOwnerPlanPolicy(organizationId, enabled);
  if (!subscriptionLinks) return <StaffReadOnlyNotice policy={policy} />;
  if (policy.status === "loading") {
    return (
      <p
        role="status"
        className={CHECKING_CLASS}
      >
        Estamos comprobando los límites de tu plan. Los cambios nuevos esperan hasta confirmarlo. {" "}
        <Link
          className="font-bold underline underline-offset-2"
          href={`/owner/subscription?organizationId=${encodeURIComponent(organizationId)}#regularizar`}
        >
          Consultar uso y plan
        </Link>
        .
      </p>
    );
  }

  if (policy.status === "error") {
    return (
      <div
        role="status"
        className={ERROR_CLASS}
      >
        <p>
          No pudimos comprobar los límites de tu plan. Mira el uso antes de hacer cambios. {" "}
          <Link
            className="font-bold underline underline-offset-2"
            href={`/owner/subscription?organizationId=${encodeURIComponent(organizationId)}#regularizar`}
          >
            Ver uso y ajustar
          </Link>
          .
        </p>
        <button
          type="button"
          className="mt-2 min-h-11 font-bold underline underline-offset-2"
          onClick={() =>
            window.dispatchEvent(new Event("zaltyko:plan-usage-changed"))
          }
        >
          Volver a comprobar límites
        </button>
      </div>
    );
  }

  if (policy.status !== "ready" || !policy.readOnly) return null;

  return (
    <p
      role="status"
      className={WARNING_CLASS}
    >
      La academia está en solo lectura porque supera los límites del plan. Los
      datos y el historial se conservan
      {attendanceOpen ? " y puedes seguir pasando lista" : ""}. Para volver a
      operar, archiva el excedente o contrata un plan suficiente en{" "}
      <Link
        className="font-bold underline underline-offset-2"
        href={`/owner/subscription?organizationId=${encodeURIComponent(organizationId)}#regularizar`}
      >
        Uso del plan
      </Link>
      .
    </p>
  );
}

/** Coach wording: same states, no commercial links, points to the club lead. */
function StaffReadOnlyNotice({
  policy,
}: {
  policy: ReturnType<typeof useOwnerPlanPolicy>;
}) {
  if (policy.status === "loading") {
    return (
      <p
        role="status"
        className={CHECKING_CLASS}
      >
        Comprobando si la academia puede registrar cambios. Mientras tanto,
        puedes pasar lista.
      </p>
    );
  }

  if (policy.status === "error") {
    return (
      <div
        role="status"
        className={ERROR_CLASS}
      >
        <p>
          No se pudo comprobar si la academia puede registrar cambios. Vuelve a
          intentarlo; si sigue fallando, avisa a la persona responsable del
          club.
        </p>
        <button
          type="button"
          className="mt-2 min-h-11 font-bold underline underline-offset-2"
          onClick={() =>
            window.dispatchEvent(new Event("zaltyko:plan-usage-changed"))
          }
        >
          Volver a comprobar
        </button>
      </div>
    );
  }

  if (policy.status !== "ready" || !policy.readOnly) return null;

  return (
    <p
      role="status"
      className={WARNING_CLASS}
    >
      Puedes pasar lista, pero no guardar otros cambios, porque la academia
      supera los límites de su plan. Los datos se conservan. Avisa a la
      persona responsable del club.
    </p>
  );
}
