"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { ownerUi } from "@/components/owner-dashboard/owner-ui";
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
// The shared secondary button has no pressed look; without one the chosen view and speed cannot be told apart.
const TOGGLE_BUTTON = `${ownerUi.secondaryButton} aria-pressed:border-z-brand-500 aria-pressed:bg-z-brand-50 aria-pressed:text-z-brand-700`;
const ATTRIBUTION = "Animaciones propias de Zaltyko, calculadas a partir de la técnica del elemento. No reproducen los dibujos del Código de Puntuación.";
const CMU_ATTRIBUTION = "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.";

function phaseAt(clip: ElementAnimation3DClip, time: number) {
  let index = 0;
  while (index + 1 < clip.phases.length && clip.phases[index + 1]!.t <= time + 1e-6) index += 1;
  return clip.phases[index]!;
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
  const [speed, setSpeed] = useState(0.5);
  const [view, setView] = useState<ElementAnimation3DView>("side");
  const [trail, setTrail] = useState(true);
  const [follow, setFollow] = useState(true);
  const controlsRef = useRef({ time, view, follow, trail });
  controlsRef.current = { time, view, follow, trail };
  const visibleRef = useRef(false);
  visibleRef.current = visible && tabVisible;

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
        const initialTime = reduce ? parsed.data.phases[Math.floor(parsed.data.phases.length / 2)]!.t : 0;
        setReducedMotion(reduce);
        setPlaying(!reduce);
        setTime(initialTime);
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
      setTime((current) => {
        const next = current + elapsed / 1000 * speed;
        return next > clip.duration ? 0 : next;
      });
      request = window.requestAnimationFrame(tick);
    };
    request = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(request);
  }, [clip, viewerReady, playing, speed, visible, tabVisible, viewerFailed]);

  const currentPhase = useMemo(() => clip ? phaseAt(clip, time) : null, [clip, time]);

  if (!loaded || !clip) return null;
  const fallback = viewerFailed ? "La animación no se puede mostrar en este dispositivo." : null;

  return (
    <section ref={section} className="grid gap-3" aria-label="Animación 3D propia del elemento">
      {!viewerFailed ? (
        <div className={`${ownerUi.cardFlush} p-2 text-z-ink`}>
          <div
            ref={canvasHost}
            className="relative aspect-video min-h-56 w-full overflow-hidden rounded-lg touch-none"
            aria-label="Vista 3D de la gimnasta. Arrastra para girar y pellizca para acercar."
          />
        </div>
      ) : null}

      {!viewerFailed ? (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Vistas de la animación">
            {VIEWS.map((option) => (
              <button key={option.key} type="button" className={TOGGLE_BUTTON} aria-pressed={view === option.key} onClick={() => setView(option.key)}>
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={ownerUi.primaryButton} onClick={() => setPlaying((current) => !current)}>
              {playing ? "Pausa" : "Reproducir"}
            </button>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Velocidad">
              {SPEEDS.map((option) => (
                <button key={option.value} type="button" className={TOGGLE_BUTTON} aria-pressed={speed === option.value} onClick={() => setSpeed(option.value)}>
                  {option.label}
                </button>
              ))}
            </div>
            <button type="button" className={TOGGLE_BUTTON} aria-pressed={trail} onClick={() => setTrail((current) => !current)}>
              Trayectoria
            </button>
            <button type="button" className={TOGGLE_BUTTON} aria-pressed={follow} onClick={() => setFollow((current) => !current)}>
              Seguir a la gimnasta
            </button>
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
                setPlaying(false);
                setTime(Number(event.currentTarget.value));
              }}
            />
          </label>
        </div>
      ) : null}

      <div className={`${ownerUi.card} grid content-start gap-2`}>
        <div aria-live="polite" aria-atomic="true">
          <h3 className={ownerUi.label}>{currentPhase?.name}</h3>
          <p className={ownerUi.help}>{currentPhase?.cue}</p>
        </div>
        <h4 className={ownerUi.smallLabel}>Fases del elemento</h4>
        <ol className="grid list-decimal gap-2 pl-5 text-sm text-z-ink">
          {clip.phases.map((phase) => (
            <li key={`${phase.t}:${phase.name}`}>
              <span className="font-medium">{phase.name}</span>
              <span className="block text-z-soft">{phase.cue}</span>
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
