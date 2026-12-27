import { cn } from "@/lib/utils";
import { decimal } from "@/modules/group-season/domain/macro/words";
import { nextVault, type VaultChoice as Vault } from "@/modules/group-season/domain/routines/start";

import { DScore, Raises } from "./RoutineSide";

/** The vault: it has no routine, and its D is what it is worth. */
export function VaultChoice({ vaults, now, note, onVault }: { vaults: readonly Vault[]; now: Vault; note: string; onVault?: (vault: Vault) => void }) {
  const most = Math.max(...vaults.map(({ d }) => d));
  const next = nextVault(vaults, now);
  return (
    <div className="mt-5 grid gap-x-9 gap-y-7 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div role="radiogroup" aria-label="El salto" className="grid content-start gap-1.5">
        {vaults.map((vault) => (
          <button
            key={vault.id}
            type="button"
            role="radio"
            aria-checked={vault.id === now.id}
            data-mark={`vault ${vault.id}`}
            disabled={!onVault || vaults.length < 2}
            onClick={() => onVault?.(vault)}
            className="group relative grid min-h-[58px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 overflow-hidden rounded-[14px] bg-club-fill px-4 pb-3.5 pt-2 text-left leading-snug aria-checked:bg-club-ink aria-checked:text-club-bg print:hidden print:aria-checked:grid"
          >
            <span>
              <b className="block font-semibold">{vault.name}</b>
              <span className="text-sm text-club-soft group-aria-checked:text-current">{vault.note}</span>
            </span>
            <b className="font-club-display text-[22px] font-bold tabular-nums">{decimal(vault.d)}</b>
            <span style={{ width: `${(100 * vault.d) / most}%` }} className={cn("absolute bottom-0 left-0 h-[5px] bg-[--step-3]", vault.id === now.id && "bg-[--group-light]")} />
          </button>
        ))}
      </div>
      <div className="grid content-start gap-7">
        <DScore d={now.d} parts={[[now.name, now.d]]}>
          <p className="mt-3 text-club-soft">{note}</p>
        </DScore>
        {vaults.length > 1 ? (
          <Raises
            none={now.d === most ? "Es el de más valor de la lista." : "Lo que vale más ya cambia de entrada o da un mortal: eso lo decides tú."}
            raises={
              next
                ? [{ key: next.id, gain: next.d - now.d, text: <b className="font-semibold">{next.name}</b>, why: "El siguiente por valor, con la misma entrada", ...(onVault ? { onTry: () => onVault(next) } : {}) }]
                : []
            }
          />
        ) : null}
      </div>
    </div>
  );
}
