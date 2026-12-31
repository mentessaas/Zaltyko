import { escapeHtml } from "./escape-html";

/**
 * The look of every email (DESIGN.md): the title on the cloth of a leotard, and white paper under it.
 * Each piece escapes its words, so a message is only made of pieces.
 */
export const CLOTHS = {
  frambuesa: "#d11a57",
  esmeralda: "#08754a",
  cielo: "#0868b8",
  mandarina: "#c94600",
  turquesa: "#007b88",
  noche: "#26305e",
} as const;

const TITLE = "font-family:Gabarito,'Trebuchet MS',Arial,sans-serif";
const breaks = (text: string) => escapeHtml(text).replace(/\r?\n/g, "<br>");

export const paragraph = (text: string) => `<p style="margin:0 0 16px;font-size:17px;line-height:1.5">${breaks(text)}</p>`;
export const note = (text: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#5a5f80">${breaks(text)}</p>`;
export const heading = (text: string) => `<h2 style="margin:28px 0 12px;${TITLE};font-size:22px;line-height:1.2">${escapeHtml(text)}</h2>`;
export const steps = (lines: readonly string[]) =>
  `<ol style="margin:0 0 24px;padding-left:20px;font-size:16px;line-height:1.6">${lines.map((line) => `<li style="margin:0 0 6px">${escapeHtml(line)}</li>`).join("")}</ol>`;
/** The colour is on the cell too: Outlook does not give a link its padding. */
export const button = (label: string, href: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr><td bgcolor="#2340d9" style="background:#2340d9;border-radius:14px"><a href="${escapeHtml(href)}" style="display:inline-block;color:#ffffff;text-decoration:none;font-size:17px;font-weight:bold;padding:16px 24px">${escapeHtml(label)}</a></td></tr></table>`;
export const link = (label: string, href: string, color = "#2340d9") => `<a href="${escapeHtml(href)}" style="color:${color}">${escapeHtml(label)}</a>`;

export function emailFrame(input: {
  subject: string;
  title: string;
  /** Under the title: the club, or the class. */
  under?: string;
  /** Who writes. A family hears from its club, not from us. */
  from?: string;
  /** What the inbox shows after the subject. */
  preheader?: string;
  cloth: keyof typeof CLOTHS;
  /** Made with the pieces above. */
  body: string;
  /** Under the paper, in small letters. Made with escaped words too. */
  footer: string;
  lang?: string;
}): string {
  const color = CLOTHS[input.cloth];
  const wrap = "table-layout:fixed;word-break:break-word;overflow-wrap:anywhere";
  return `<!doctype html><html lang="${input.lang ?? "es"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.subject)}</title></head><body style="margin:0;padding:0;background:#f1f1f7;font-family:Figtree,'Segoe UI',Arial,sans-serif;color:#161a3a">${input.preheader ? `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(input.preheader)}</div>` : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${wrap};background:#f1f1f7"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${wrap};max-width:520px;background:#ffffff;border-radius:26px;overflow:hidden"><tr><td bgcolor="${color}" style="background:${color};padding:28px;color:#ffffff;border-radius:26px 26px 0 0"><p style="margin:0 0 20px;${TITLE};font-size:20px;font-weight:bold">${escapeHtml(input.from ?? "Zaltyko")}</p><h1 style="margin:0;${TITLE};font-size:31px;line-height:1.15">${escapeHtml(input.title)}</h1>${input.under ? `<p style="margin:8px 0 0;font-size:16px">${escapeHtml(input.under)}</p>` : ""}</td></tr><tr><td style="padding:28px 28px 12px">${input.body}</td></tr></table><p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#5a5f80">${input.footer}</p></td></tr></table></body></html>`;
}

/** An answer to these comes to Zaltyko, and the family thinks that it writes to its club. */
export const NOT_THE_CLUB = "Si respondes a este correo no le llega al club: escríbele por donde siempre.";

/** The last line of what a club sends through Zaltyko. */
export const SENT_WITH = "Enviado con Zaltyko, software para clubes de gimnasia.";
