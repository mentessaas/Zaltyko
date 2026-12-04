"use client";

import { useEffect, useRef, useState } from "react";

import { ownerUi } from "@/components/owner-dashboard/owner-ui";
import { comVelocity, flightStats, speed as velocitySpeed, spinRate } from "./biomechanics";
import { ELEMENT_LIBRARY_3D_BODY_URLS } from "./config";
import { elementAnimation3dSchema, type ElementAnimation3DClip } from "./types";
import type { ElementAnimation3DViewer, ElementAnimation3DView } from "./viewer";

const VIEWS: { key: ElementAnimation3DView; label: string }[] = [
  { key: "side", label: "Lateral" },
  { key: "three", label: "3/4" },
  { key: "front", label: "Frontal" },
  { key: "top", label: "Arriba" },
];
const SPEEDS = [
  { value: 1, label: "1×" },
  { value: 0.5, label: "½×" },
  { value: 0.25, label: "¼×" },
];
const ATTRIBUTION = "Animaciones propias de Zaltyko, calculadas a partir de la técnica del elemento. No reproducen los dibujos del Código de Puntuación.";
const CMU_ATTRIBUTION = "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.";

function phaseIndexAt(clip: ElementAnimation3DClip, time: number): number {
  let index = 0;
  while (index + 1 < clip.phases.length && clip.phases[index + 1]!.t <= time + 1e-6) index += 1;
  return index;
}

function formatNumber(value: number, digits: number): string {
  return value.toLocaleString("es-ES", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function timeText(time: number): string {
  return `${time.toFixed(2)} s`;
}

export function ElementAnimation3D({ elementId, edition, elementKey, organizationId, locationId }: {
  elementId: string;
  edition: string;
  elementKey: string;
  organizationId: string;
  locationId: string;
}) {
  const section = useRef<HTMLElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<ElementAnimation3DViewer | null>(null);
  const [clip, setClip] = useState<ElementAnimation3DClip | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [viewerReady, setViewerReady] = useState(false);
  const [viewerFailed, setViewerFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  const [seen, setSeen] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [level, setLevel] = useState<"coach" | "student">("coach");
  const [stepMode, setStepMode] = useState(false);
  const [keyPoints, setKeyPoints] = useState(true);
  const [biomechanics, setBiomechanics] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const [view, setView] = useState<ElementAnimation3DView>("side");
  const [trail, setTrail] = useState(true);
  const [follow, setFollow] = useState(true);
  const timeRef = useRef(0);
  const stopAtRef = useRef<number | null>(null);
  const controlsRef = useRef({ time, view, follow, trail });
  controlsRef.current = { time, view, follow, trail };
  const visibleRef = useRef(false);
  visibleRef.current = visible && tabVisible;

  const applyTime = (value: number) => {
    timeRef.current = value;
    setTime(value);
  };
  const goToPhase = (requestedIndex: number) => {
    if (!clip) return;
    const index = Math.max(0, Math.min(requestedIndex, clip.phases.length - 1));
    const phase = clip.phases[index]!;
    const target = phase.key ?? phase.t;
    setStepMode(true);
    if (reducedMotion || target <= phase.t) {
      stopAtRef.current = null;
      setPlaying(false);
      applyTime(target);
    } else {
      stopAtRef.current = target;
      applyTime(phase.t);
      setPlaying(true);
    }
  };

  useEffect(() => {
    let live = true;
    const query = new URLSearchParams({ organizationId, locationId });
    void fetch(`/api/v1/owner/element-library/${encodeURIComponent(elementId)}/animation3d?${query}`, { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((result: unknown) => {
        if (!live) return;
        const candidate = result && typeof result === "object" && "data" in result ? result.data : null;
        const parsed = elementAnimation3dSchema.safeParse(candidate);
        if (!parsed.success || parsed.data.edition !== edition || parsed.data.elementKey !== elementKey) {
          setLoaded(true);
          return;
        }
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        // With reduced motion nothing plays: show the instant that best explains the middle phase.
        const middle = parsed.data.phases[Math.floor(parsed.data.phases.length / 2)]!;
        const initialTime = reduce ? middle.key ?? middle.t : 0;
        setReducedMotion(reduce);
        setPlaying(!reduce);
        applyTime(initialTime);
        setClip(parsed.data);
        setLoaded(true);
      })
      .catch(() => { if (live) setLoaded(true); });
    return () => { live = false; };
  }, [elementId, edition, elementKey, organizationId, locationId]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setReducedMotion(query.matches);
      if (query.matches) setPlaying(false);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const target = section.current;
    if (!target) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) setSeen(true);
    }, { threshold: 0.1 });
    observer.observe(target);
    return () => observer.disconnect();
  }, [clip, viewerFailed]);

  useEffect(() => {
    const update = () => setTabVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!clip || !canvasHost.current || !seen || viewerFailed) return;
    let active = true;
    let viewer: ElementAnimation3DViewer | null = null;
    setViewerReady(false);
    void import("./viewer")
      .then(({ createViewer }) => createViewer(canvasHost.current!, clip, ELEMENT_LIBRARY_3D_BODY_URLS[clip.body ?? "f"]))
      .then((created) => {
        if (!active) {
          created.dispose();
          return;
        }
        viewer = created;
        viewerRef.current = created;
        setViewerReady(true);
        created.setTime(controlsRef.current.time);
        created.setView(controlsRef.current.view);
        created.setFollow(controlsRef.current.follow);
        created.setTrail(controlsRef.current.trail);
        created.setActive(visibleRef.current);
        created.render();
      })
      .catch(() => {
        if (active) {
          setViewerFailed(true);
          setViewerReady(false);
        }
      });
    return () => {
      active = false;
      viewerRef.current = null;
      viewer?.dispose();
    };
    // The viewer is mounted once per clip; control changes are sent through the refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip, seen, viewerFailed]);

  useEffect(() => { viewerRef.current?.setTime(time); }, [time]);
  useEffect(() => { viewerRef.current?.setView(view); }, [view]);
  useEffect(() => { viewerRef.current?.setFollow(follow); }, [follow]);
  useEffect(() => { viewerRef.current?.setTrail(trail); }, [trail]);
  const phaseIndex = clip ? phaseIndexAt(clip, time) : 0;
  const currentPhase = clip?.phases[phaseIndex] ?? null;
  useEffect(() => {
    viewerRef.current?.setTeaching({ focus: keyPoints ? currentPhase?.focus ?? [] : [], angle: keyPoints ? currentPhase?.angle ?? null : null });
  }, [phaseIndex, keyPoints, viewerReady, clip]);
  useEffect(() => { viewerRef.current?.setBiomechanics(biomechanics); }, [biomechanics, viewerReady]);
  useEffect(() => { viewerRef.current?.resize(); }, [visible, tabVisible]);
  useEffect(() => { viewerRef.current?.setActive(visible && tabVisible); }, [visible, tabVisible]);

  useEffect(() => {
    if (!clip || !viewerReady || !playing || !visible || !tabVisible || !viewerRef.current) return;
    let request = 0;
    let previous = 0;
    const tick = (now: number) => {
      if (!previous) previous = now;
      const elapsed = Math.min(now - previous, 100);
      previous = now;
      let next = timeRef.current + elapsed / 1000 * speed;
      const stopAt = stopAtRef.current;
      if (stopAt !== null && next >= stopAt) {
        stopAtRef.current = null;
        applyTime(stopAt);
        setPlaying(false);
        return;
      }
      if (next > clip.duration) next = 0;
      applyTime(next);
      request = window.requestAnimationFrame(tick);
    };
    request = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(request);
  }, [clip, viewerReady, playing, speed, visible, tabVisible, viewerFailed]);

  if (!loaded || !clip) return null;
  const fallback = viewerFailed ? "La animación no se puede mostrar en este dispositivo." : null;
  const displayedPhase = viewerFailed ? clip.phases[0]! : currentPhase;
  const displayedPhaseIndex = viewerFailed ? 0 : phaseIndex;
  const cue = level === "student" ? displayedPhase?.student ?? displayedPhase?.cue : displayedPhase?.cue;
  const statsFlight = flightStats(clip)[0];
  const turningRate = spinRate(clip, time);
  const metresPerSecond = velocitySpeed(comVelocity(clip, time));
  const renderPhaseRows = () => {
    const rows = level === "coach"
      ? [
          ["Por qué", displayedPhase?.why],
          ["Error típico", displayedPhase?.error],
          ["Corrección", displayedPhase?.fix],
        ] as const
      : [["Por qué", displayedPhase?.why]] as const;
    return (
      <>
        <div>
          <div className={ownerUi.smallLabel}>Qué hacer</div>
          <p className="text-sm text-z-ink">{cue}</p>
        </div>
        {rows.map(([label, value]) => value ? (
          <div key={label}>
            <div className={ownerUi.smallLabel}>{label}</div>
            <p className={ownerUi.help}>{value}</p>
          </div>
        ) : null)}
      </>
    );
  };

  return (
    <section ref={section} className="grid gap-3" aria-label="Animación 3D propia del elemento">
      {!viewerFailed ? (
        <div className={`${ownerUi.cardFlush} p-2 text-z-ink`}>
          <div
            ref={canvasHost}
            className="relative aspect-[4/3] w-full overflow-hidden rounded-lg touch-none sm:aspect-video"
            aria-label="Vista 3D de la gimnasta. Arrastra para girar y pellizca para acercar."
          />
        </div>
      ) : null}

      {!viewerFailed ? (
        <>
          {stepMode ? (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={ownerUi.secondaryButton} disabled={phaseIndex === 0} onClick={() => goToPhase(phaseIndex - 1)}>Anterior</button>
              <span className={ownerUi.help}>Fase {phaseIndex + 1} de {clip.phases.length}</span>
              <button type="button" className={ownerUi.secondaryButton} disabled={phaseIndex === clip.phases.length - 1} onClick={() => goToPhase(phaseIndex + 1)}>Siguiente</button>
              <button type="button" className={ownerUi.secondaryButton} onClick={() => goToPhase(phaseIndex)}>Repetir fase</button>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={ownerUi.primaryButton} onClick={() => {
              if (!playing) stopAtRef.current = null;
              setPlaying(!playing);
            }}>
              {playing ? "Pausa" : "Reproducir"}
            </button>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Velocidad">
              {SPEEDS.map((option) => (
                <button key={option.value} type="button" className={ownerUi.toggleButton} aria-pressed={speed === option.value} onClick={() => setSpeed(option.value)}>
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <label className="grid gap-1" htmlFor={`${elementId}-animation3d-time`}>
            <span className={ownerUi.smallLabel}>Tiempo: {timeText(time)}</span>
            <input
              id={`${elementId}-animation3d-time`}
              className="w-full accent-z-brand-500"
              type="range"
              min={0}
              max={clip.duration}
              step={0.01}
              value={Math.min(time, clip.duration)}
              aria-label="Tiempo de la animación"
              aria-valuetext={timeText(time)}
              onChange={(event) => {
                stopAtRef.current = null;
                setPlaying(false);
                applyTime(Number(event.currentTarget.value));
              }}
            />
          </label>
        </>
      ) : null}

      {/* The explanation sits right under the time controls so it stays next to the figure on a phone. */}
      <div className={`${ownerUi.card} grid content-start gap-2`}>
        <div aria-live="polite" aria-atomic="true">
          <h3 className={ownerUi.label}>{displayedPhase?.name}</h3>
          <p className="text-sm text-z-ink">{cue}</p>
        </div>
        <p className={ownerUi.help}>Fase {displayedPhaseIndex + 1} de {clip.phases.length}</p>
        <div className="grid gap-2">{renderPhaseRows()}</div>
      </div>

      {!viewerFailed ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Modo">
            <button type="button" className={ownerUi.toggleButton} aria-pressed={!stepMode} onClick={() => {
              stopAtRef.current = null;
              setStepMode(false);
              setPlaying(!reducedMotion);
            }}>Animación completa</button>
            <button type="button" className={ownerUi.toggleButton} aria-pressed={stepMode} onClick={() => goToPhase(phaseIndex)}>Paso a paso</button>
          </div>
        </>
      ) : null}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Nivel">
        <button type="button" className={ownerUi.toggleButton} aria-pressed={level === "coach"} onClick={() => setLevel("coach")}>Entrenador</button>
        <button type="button" className={ownerUi.toggleButton} aria-pressed={level === "student"} onClick={() => setLevel("student")}>Alumno</button>
      </div>

      {!viewerFailed ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Vistas de la animación">
              {VIEWS.map((option) => (
                <button key={option.key} type="button" className={ownerUi.toggleButton} aria-pressed={view === option.key} onClick={() => setView(option.key)}>
                  {option.label}
                </button>
              ))}
            </div>
            <button type="button" className={ownerUi.toggleButton} aria-pressed={follow} onClick={() => setFollow((current) => !current)}>Seguir a la gimnasta</button>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Mostrar">
            <button type="button" className={ownerUi.toggleButton} aria-pressed={trail} onClick={() => setTrail((current) => !current)}>Trayectoria</button>
            <button type="button" className={ownerUi.toggleButton} aria-pressed={keyPoints} onClick={() => setKeyPoints((current) => !current)}>Puntos clave</button>
            <button type="button" className={ownerUi.toggleButton} aria-pressed={biomechanics} onClick={() => setBiomechanics((current) => !current)}>Biomecánica</button>
          </div>
        </>
      ) : null}

      {biomechanics ? (
        <section className={`${ownerUi.card} grid gap-2`} aria-label="Biomecánica">
          <h4 className={ownerUi.label}>Biomecánica</h4>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              ["Giro", `${formatNumber(turningRate, 1)} vueltas/s`],
              ["Velocidad", `${formatNumber(metresPerSecond, 1)} m/s`],
              ...(statsFlight ? [
                ["Altura de vuelo", `${Math.round(statsFlight.rise * 100)} cm`],
                ["Tiempo en el aire", `${formatNumber(statsFlight.airTime, 2)} s`],
                ["Velocidad al despegar", `${formatNumber(statsFlight.takeoffSpeed, 1)} m/s`],
              ] : []),
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-z-line bg-white p-3">
                <dt className={ownerUi.smallLabel}>{label}</dt>
                <dd className="text-lg font-semibold tabular-nums text-z-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <p className={ownerUi.help}>Cifras calculadas por Zaltyko para esta animación. Sirven para comparar fases, no para medir a una gimnasta real.</p>
        </section>
      ) : null}

      <div className={`${ownerUi.card} grid content-start gap-2`}>
        <h4 className={ownerUi.smallLabel}>Fases del elemento</h4>
        <ol className="grid list-decimal gap-2 pl-5 text-sm text-z-ink">
          {clip.phases.map((phase, index) => (
            <li key={`${phase.t}:${phase.name}`}>
              {viewerFailed ? (
                <>
                  <span className="font-medium">{phase.name}</span>
                  <span className="block text-z-soft">{level === "student" ? phase.student ?? phase.cue : phase.cue}</span>
                </>
              ) : (
                <button type="button" className="w-full rounded-md px-2 py-1 text-left hover:bg-z-canvas aria-[current=step]:bg-z-brand-50" aria-current={index === phaseIndex ? "step" : undefined} onClick={() => goToPhase(index)}>
                  <span className="font-medium">{phase.name}</span>
                  <span className="block text-z-soft">{level === "student" ? phase.student ?? phase.cue : phase.cue}</span>
                </button>
              )}
            </li>
          ))}
        </ol>
      </div>

      {fallback ? <p className={ownerUi.help}>{fallback}</p> : null}

      {reducedMotion ? <p className={ownerUi.help}>La animación empieza pausada porque está activada la opción de reducir movimiento.</p> : null}
      <p className={ownerUi.help}>{ATTRIBUTION}</p>
      {clip.source === "captura-cmu" ? <p className={ownerUi.help}>{CMU_ATTRIBUTION}</p> : null}
    </section>
  );
}
