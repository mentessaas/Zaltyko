import type { Leotard } from "@/lib/club-ui/design";

export const CARD = { width: 1080, height: 1350 };

/** The picture to share: her on the cloth of her leotard. It says nothing about who made her. */
export async function drawCard(her: string, { color, cut, shape }: Leotard, address: string): Promise<Blob> {
  const picture = new Image();
  picture.src = her;
  await Promise.all([picture.decode(), document.fonts.ready]);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [CARD.width, CARD.height];
  const pen = canvas.getContext("2d")!;
  const middle = CARD.width / 2;
  const fonts = getComputedStyle(document.querySelector(".club") ?? document.body);
  const family = (name: string) => `${fonts.getPropertyValue(name) || "system-ui"}, system-ui, sans-serif`;

  pen.fillStyle = color.light;
  pen.fillRect(0, 0, CARD.width, CARD.height);
  pen.fillStyle = "#ffffff61";
  pen.fillRect(0, 0, CARD.width, CARD.height);
  pen.save();
  pen.globalAlpha = 0.42;
  pen.fillStyle = "#ffffff";
  pen.scale(CARD.height / 72, CARD.height / 72);
  pen.translate(-3.2, 0);
  pen.fill(new Path2D(cut.path));
  pen.restore();
  pen.fillStyle = color.base;
  pen.beginPath();
  pen.ellipse(middle, 1430, 900, 430, 0, 0, 2 * Math.PI);
  pen.fill();

  pen.textAlign = "center";
  pen.fillStyle = "#161a3a";
  pen.font = `800 112px ${family("--font-club-display")}`;
  pen.fillText(shape === "tracksuit" ? "Hoy entreno yo" : "Mi gimnasta", middle, 176);
  pen.drawImage(picture, 10, 170, 1060, 1060);
  pen.fillStyle = "#ffffff";
  pen.font = `700 44px ${family("--font-club-body")}`;
  pen.fillText("Crea tu gimnasta en", middle, 1236);
  pen.font = `700 48px ${family("--font-club-display")}`;
  pen.fillText(address, middle, 1296);
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("No picture"))), "image/png"));
}
