export interface Yaw {
  /** With the mouse, a little. */
  hover: number;
  /** With a finger or the button pressed, all the way round. */
  drag: number;
  /** Where she is now, always a little behind. */
  shown: number;
}

/** Turning her with the hand. Up and down stays with the page: the surface needs `touch-pan-y`. */
export function turnByHand(surface: HTMLElement, around: HTMLElement, yaw: Yaw, wake: () => void) {
  let held: number | null = null;
  const hover = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || held !== null) return;
    const { left, width } = around.getBoundingClientRect();
    yaw.hover = ((event.clientX - left) / width - 0.5) * -40;
    wake();
  };
  const hold = (event: PointerEvent) => {
    held = event.clientX;
    surface.setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent) => {
    if (held === null) return;
    yaw.drag -= (event.clientX - held) * 0.6;
    held = event.clientX;
    wake();
  };
  const release = () => {
    if (held === null) return;
    held = null;
    // She ends as she was, by the shortest way.
    yaw.shown -= Math.round(yaw.drag / 360) * 360;
    yaw.drag = 0;
    wake();
  };
  around.addEventListener("pointermove", hover);
  surface.addEventListener("pointerdown", hold);
  surface.addEventListener("pointermove", drag);
  surface.addEventListener("pointerup", release);
  surface.addEventListener("pointercancel", release);
  return () => {
    around.removeEventListener("pointermove", hover);
    surface.removeEventListener("pointerdown", hold);
    surface.removeEventListener("pointermove", drag);
    surface.removeEventListener("pointerup", release);
    surface.removeEventListener("pointercancel", release);
  };
}
