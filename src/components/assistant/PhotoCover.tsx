"use client";

import { useRef, useState, type PointerEvent } from "react";

import { ClubButton } from "@/components/club/controls";
import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE } from "@/modules/assistant/domain/photo";

/**
 * The photo never leaves as it was: it is drawn again here, smaller and without
 * the place and the date the phone writes inside, and she covers what is not a
 * name or a group. What goes is what is on the screen.
 */
export function PhotoCover({ onReady, disabled }: { onReady: (base64: string | null) => void; disabled: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<ImageBitmap | null>(null);
  const boxes = useRef<Array<[number, number, number, number]>>([]);
  const from = useRef<[number, number] | null>(null);
  const [has, setHas] = useState(false);
  const [covered, setCovered] = useState(false);
  const [error, setError] = useState("");

  function draw(extra?: [number, number, number, number]) {
    const area = canvas.current?.getContext("2d");
    if (!area || !picture.current) return;
    area.drawImage(picture.current, 0, 0, area.canvas.width, area.canvas.height);
    area.fillStyle = "#000";
    for (const box of extra ? [...boxes.current, extra] : boxes.current) area.fillRect(...box);
  }
  /** What she says about the photo is about the one she sees: touching it asks again. */
  function changed() {
    setCovered(false);
    onReady(null);
  }
  async function choose(file: File | undefined) {
    setError("");
    changed();
    boxes.current = [];
    picture.current?.close();
    picture.current = null;
    setHas(false);
    if (!file) return;
    try {
      picture.current = await createImageBitmap(file);
    } catch {
      return setError("Esa foto no se puede abrir. Prueba con una captura de pantalla.");
    }
    const { width, height } = picture.current;
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(width, height));
    canvas.current!.width = Math.max(1, Math.round(width * scale));
    canvas.current!.height = Math.max(1, Math.round(height * scale));
    setHas(true);
    draw();
  }
  const at = (event: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    return [((event.clientX - left) / width) * event.currentTarget.width, ((event.clientY - top) / height) * event.currentTarget.height];
  };
  const box = (event: PointerEvent<HTMLCanvasElement>): [number, number, number, number] => {
    const [x, y] = at(event);
    const [x0, y0] = from.current!;
    return [Math.min(x, x0), Math.min(y, y0), Math.abs(x - x0), Math.abs(y - y0)];
  };
  function confirm(checked: boolean) {
    setCovered(checked);
    if (!checked) return onReady(null);
    for (const quality of [0.85, 0.7, 0.5]) {
      const base64 = canvas.current!.toDataURL("image/jpeg", quality).split(",")[1]!;
      if (base64.length * 0.75 <= PHOTO_MAX_BYTES) return onReady(base64);
    }
    setCovered(false);
    setError("La foto pesa demasiado. Haz una más de cerca, solo de la lista.");
  }

  return (
    <div>
      <label className="grid gap-1.5 font-semibold">
        Foto de la lista
        <input
          type="file"
          accept="image/*"
          disabled={disabled}
          onChange={(event) => void choose(event.target.files?.[0])}
          className="min-h-[50px] w-full rounded-[14px] bg-club-fill px-3.5 py-3 font-medium"
        />
      </label>
      <p role="alert" className="mt-2 font-semibold empty:hidden">
        {error}
      </p>
      <div hidden={!has} className="mt-4">
        <p id="photo-cover">
          Arrastra encima de los teléfonos, las direcciones, las fechas de nacimiento y las caras para taparlos. Solo hacen falta los
          nombres y los grupos.
        </p>
        <canvas
          ref={canvas}
          role="img"
          aria-label="La foto que has elegido"
          aria-describedby="photo-cover"
          className="mt-3 max-h-[70dvh] max-w-full cursor-crosshair touch-none rounded-xl"
          onPointerDown={(event) => {
            if (disabled) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            from.current = at(event);
          }}
          onPointerMove={(event) => {
            if (from.current) draw(box(event));
          }}
          onPointerUp={(event) => {
            if (!from.current) return;
            const next = box(event);
            from.current = null;
            if (next[2] > 4 && next[3] > 4) {
              boxes.current.push(next);
              changed();
            }
            draw();
          }}
          onPointerCancel={() => {
            from.current = null;
            draw();
          }}
        />
        <ClubButton
          tone="ghost"
          className="-ml-3.5 underline"
          disabled={disabled}
          onClick={() => {
            boxes.current.pop();
            changed();
            draw();
          }}
        >
          Quitar lo último que he tapado
        </ClubButton>
        <label className="mt-2 flex cursor-pointer items-start gap-3 rounded-2xl bg-club-fill p-4">
          <input
            type="checkbox"
            checked={covered}
            disabled={disabled}
            onChange={(event) => confirm(event.target.checked)}
            className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--club-go)]"
          />
          En la foto solo se ven nombres y grupos.
        </label>
      </div>
    </div>
  );
}
