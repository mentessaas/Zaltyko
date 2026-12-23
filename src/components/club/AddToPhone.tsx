"use client";

import { useEffect, useState } from "react";

import { useInstallPrompt } from "@/hooks/useInstallPrompt";
import {
  detectPlatform,
  HINT_STORAGE_KEY,
  parseHintState,
  recordDismissal,
  recordInstallOutcome,
  recordVisit,
  shouldShowHint,
  type HintState,
  type InstallPlatform,
} from "@/lib/pwa/install-hint";

import { ClubIcon } from "./ClubIcon";
import { ClubButton } from "./controls";

const read = (): HintState => {
  try {
    return parseHintState(window.localStorage.getItem(HINT_STORAGE_KEY));
  } catch {
    return parseHintState(null);
  }
};
const write = (state: HintState) => {
  try {
    window.localStorage.setItem(HINT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private browsing: it is not remembered.
  }
  return state;
};

/** How to put Zaltyko on the home screen of this phone. */
export function PhoneSteps({ platform }: { platform: InstallPlatform }) {
  if (platform === "ios-other") {
    return (
      <p>
        En iPhone y iPad se hace desde <b className="font-semibold">Safari</b>. Abre zaltyko.com en Safari, toca el
        botón de compartir y elige «Añadir a pantalla de inicio».
      </p>
    );
  }
  if (platform === "ios-safari") {
    return (
      <ol className="grid list-decimal gap-1 pl-5">
        <li>
          Toca el botón de compartir de Safari: un cuadrado con una flecha hacia arriba. Si no lo ves, toca antes los
          tres puntos.
        </li>
        <li>Elige «Añadir a pantalla de inicio» y toca «Añadir».</li>
      </ol>
    );
  }
  if (platform === "android") {
    return (
      <ol className="grid list-decimal gap-1 pl-5">
        <li>Toca el menú del navegador: los tres puntos de arriba.</li>
        <li>Elige «Añadir a pantalla de inicio» o «Instalar aplicación».</li>
      </ol>
    );
  }
  return (
    <p>
      Se hace desde el móvil: abre allí zaltyko.com, entra con tu cuenta y busca «Añadir a pantalla de inicio» en el
      botón de compartir (iPhone) o en el menú de los tres puntos (Android).
    </p>
  );
}

/** The phone in her hand. Known only in the browser. */
export function usePlatform(): InstallPlatform {
  const [platform, setPlatform] = useState<InstallPlatform>("other");
  useEffect(() => setPlatform(detectPlatform(navigator.userAgent, navigator.maxTouchPoints)), []);
  return platform;
}

/**
 * Offers to put Zaltyko on the home screen, in the page and never over it: it
 * must not cover the bar that saves a list. When it is offered and how long a
 * "no" lasts is the same as always (`lib/pwa/install-hint`).
 */
export function AddToPhone({ why }: { why: string }) {
  const platform = usePlatform();
  const { installPrompt, isInstalled, promptInstall } = useInstallPrompt();
  const [state, setState] = useState<HintState | null>(null);
  const [steps, setSteps] = useState(false);
  useEffect(() => setState(write(recordVisit(read(), new Date()))), []);

  const visible =
    state &&
    shouldShowHint(state, {
      platform,
      standalone: isInstalled,
      canPromptInstall: installPrompt !== null,
      now: new Date(),
    });
  if (!visible) return null;
  return (
    <section aria-labelledby="club-phone" className="mt-9 rounded-[22px] bg-club-fill p-5 lg:px-7">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3.5">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-club-bg">
          <ClubIcon name="movil" />
        </span>
        <div className="min-w-[210px] flex-1">
          <h2 id="club-phone" className="text-xl font-bold">
            Pon Zaltyko en tu móvil
          </h2>
          <p className="mt-0.5 text-club-soft">{why}</p>
        </div>
        {steps ? (
          <div role="status" className="basis-full">
            <PhoneSteps platform={platform} />
          </div>
        ) : null}
        <p className="flex flex-wrap gap-1.5">
          {steps ? null : (
            <ClubButton
              className="bg-club-ink text-club-bg"
              onClick={async () => {
                if (platform !== "android") return setSteps(true);
                const outcome = await promptInstall();
                setState(write(recordInstallOutcome(read(), outcome, new Date())));
              }}
            >
              {platform === "android" ? "Añadir" : "Ver cómo"}
            </ClubButton>
          )}
          <ClubButton tone="ghost" onClick={() => setState(write(recordDismissal(read(), new Date())))}>
            {steps ? "Hecho" : "Ahora no"}
          </ClubButton>
        </p>
      </div>
    </section>
  );
}
