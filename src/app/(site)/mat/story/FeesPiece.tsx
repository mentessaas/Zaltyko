"use client";

import { useStory } from "./StoryProvider";
import { overdueFees, overdueTotalEur } from "./story-state";
import { AppHead, TabletFrame } from "./devices";

export function FeesPiece(): JSX.Element {
  const { state, dispatch } = useStory();
  const due = overdueFees(state);
  const amount = overdueTotalEur(state);
  return (
    <TabletFrame className="w-full max-w-[560px]">
      <AppHead title="Cuotas de diciembre" sub="Ejemplo con datos ficticios" />
      <div
        aria-live="polite"
        className={`score flex items-center gap-4 border-b-[3px] border-mat-night bg-white px-5 py-4 ${due.length ? "" : ""}`}
      >
        <p
          className={`font-display text-[5.5rem] font-black leading-[0.9] tabular [font-stretch:64%] ${due.length ? "text-signal-ink" : "text-mat"}`}
        >
          {due.length}
        </p>
        <p className="font-bold leading-tight">
          {due.length === 1 ? "cuota vencida" : "cuotas vencidas"}
          <span className="mt-1 block text-sm font-medium text-ramp-500">
            {due.length ? `${amount} € sin cobrar` : "Diciembre está cobrado"}
          </span>
        </p>
      </div>
      <ul className="">
        {state.fees.map((fee) => (
          <li
            key={fee.id}
            className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto] border-b border-chalk-line bg-white px-[18px] py-[13px]"
          >
            <div className="min-w-0">
              <p className="font-semibold leading-tight">{fee.family}</p>
              <p className="text-[0.8125rem] text-ramp-500">{fee.gymnasts}</p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center justify-start gap-2.5 sm:justify-end">
              <span className="font-bold tabular">{fee.amountEur} €</span>
              <span
                className={`inline-flex h-[26px] items-center rounded-sm px-2 text-xs font-extrabold uppercase tracking-wide ${fee.paid ? "bg-mat-wash text-mat-deep" : "bg-signal-wash text-signal-ink"}`}
              >
                {fee.paid ? "Pagada" : "Pendiente"}
              </span>
              <button
                type="button"
                onClick={() => dispatch({ type: "toggle_fee", feeId: fee.id })}
                className="inline-flex min-h-11 items-center rounded-md border-2 border-mat bg-white px-[14px] text-sm font-extrabold text-mat hover:bg-mat-wash"
              >
                {fee.paid ? "Deshacer" : "Registrar pago recibido"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="bg-chalk px-[18px] py-2.5 text-xs font-semibold text-ramp-500">
        Tú registras cada pago que recibes: transferencia, efectivo o tarjeta en
        el local.
      </p>
    </TabletFrame>
  );
}
