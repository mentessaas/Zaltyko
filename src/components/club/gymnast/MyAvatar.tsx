"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { clubRequest, errorText } from "@/lib/club-ui/request";
import { BODIES, withBody } from "@/lib/gymnast-avatar/look";
import { cn } from "@/lib/utils";
import type { StaffAvatar } from "@/modules/gymnast-avatar/domain/staff-avatar";

import { ClubButton, LeotardPicker, Segmented } from "../controls";
import { groupVars } from "../Leotard";
import { belowHer, GymnastStage, staysOnTop } from "./GymnastStage";
import { FIRST_MADE, readKept } from "./kept";
import { anyCoachLook, LookOptions, Part } from "./LookOptions";
import { Remove } from "./Remove";
import { Said } from "./Said";
import { CARD_FAILED, ShareCard, useShareCard } from "./ShareCard";
import { useCloseUp, useGymnast } from "./useGymnast";

const FIRST: StaffAvatar = { look: FIRST_MADE.coach, leotard: { ...FIRST_MADE.leotard, shape: "tracksuit" } };

/** Whoever coaches or runs a club draws themself, in their own account. */
export function MyAvatar({ saved, stored, back }: {
  saved: StaffAvatar | null;
  /** There is something to remove, also when it cannot be drawn any more. */
  stored: boolean;
  back: string;
}) {
  const router = useRouter();
  const [{ look, leotard }, setAll] = useState<StaffAvatar>(saved ?? FIRST);
  const [doing, setDoing] = useState(false);
  const [said, setSaid] = useState("");
  const stage = useGymnast(look, leotard);
  const [near, setNear] = useCloseUp(look);
  const { card, make, clear } = useShareCard(stage);

  // The one made on the public page with this phone is a good beginning.
  useEffect(() => {
    const kept = saved ? null : readKept();
    if (kept?.leotard.shape === "tracksuit") setAll({ look: kept.coach, leotard: kept.leotard });
  }, [saved]);

  const change = (next: Partial<StaffAvatar>, close = false) => {
    setAll({ look, leotard, ...next });
    setNear(close);
    setSaid("");
    clear();
  };
  const send = async (what: "save" | "remove") => {
    if (doing) return;
    setDoing(true);
    setSaid(what === "save" ? "Guardando…" : "Borrando…");
    try {
      await clubRequest("/api/v1/staff/avatar", {
        ...(what === "save"
          ? {
              method: "PUT",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ look, color: leotard.color.id, cut: leotard.cut.id }),
            }
          : { method: "DELETE" }),
      });
      router.push(back);
      router.refresh();
    } catch (error) {
      setSaid(errorText(error));
      setDoing(false);
    }
  };

  return (
    <div style={groupVars(leotard)} className="grid gap-7 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start lg:gap-10">
      <div className={cn("top-0 z-10 -mx-4 lg:sticky lg:top-6 lg:mx-0", !card && staysOnTop)}>
        <GymnastStage stage={stage} leotard={leotard} near={near} onNear={setNear} className="rounded-t-[28px]" />
      </div>

      <div className={cn("grid min-w-0 gap-7", belowHer)}>
        <Part title="¿Mujer u hombre?">
          <Segmented
            label="¿Mujer u hombre?"
            options={BODIES.map(({ id, name }) => ({ value: id, label: name }))}
            value={look.body}
            onChange={(body) => change({ look: withBody(look, body) })}
            className="w-full max-w-[360px] [&>button]:min-h-12 [&>button]:flex-1 [&>button]:text-lg"
          />
        </Part>
        <LookOptions stage={stage} look={look} leotard={leotard} onChange={(next) => change({ look: next }, true)} />
        <Part title="Tu chándal">
          <LeotardPicker look={leotard} onChange={(next) => change({ leotard: next })} />
        </Part>

        <div className="flex flex-wrap gap-2">
          {/* Not `disabled`: the focus would be lost while it is saved. */}
          <ClubButton
            className="min-h-14 flex-1 px-6 text-lg aria-disabled:opacity-55"
            aria-disabled={doing}
            onClick={() => send("save")}
          >
            Guardar
          </ClubButton>
          <ClubButton tone="soft" className="min-h-14" onClick={() => change({ look: anyCoachLook(look.body) })}>
            Sorpréndeme
          </ClubButton>
        </div>
        <Said>{said}</Said>

        {card ? (
          <ShareCard card={card} onFailed={setSaid} />
        ) : (
          <ClubButton
            tone="soft"
            className="min-h-14 justify-self-start"
            disabled={stage.state !== "here"}
            onClick={() => make(look, leotard, (made) => setSaid(made ? "" : CARD_FAILED))}
          >
            Hacer una imagen para compartir
          </ClubButton>
        )}

        <div className="text-[15px] text-club-soft">
          <p>
            Es voluntario. Guardamos en tu cuenta lo que has elegido aquí, sin ninguna foto. Si estás en un club, quien lleva
            su equipo te ve así en la lista; las familias, no. Puedes borrarlo cuando quieras. Más en la{" "}
            <Link href="/politica-privacidad" target="_blank" className="font-semibold underline underline-offset-4">
              política de privacidad
            </Link>
            .
          </p>
          {stored ? <Remove question="¿Borramos tu avatar?" doing={doing} onRemove={() => send("remove")} /> : null}
        </div>
      </div>
    </div>
  );
}
