import { escapeHtml } from "./escape-html";

export interface PlainEmail {
  subject: string;
  text: string;
  html: string;
}

/** Paragraphs on a white sheet, the same words in both versions, and at most one thing to press. */
export function plainEmail(subject: string, paragraphs: readonly string[], button?: { label: string; href: string }): PlainEmail {
  return {
    subject,
    text: [...paragraphs, ...(button ? [`${button.label}: ${button.href}`] : [])].join("\n\n"),
    html: `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(subject)}</title></head>
<body style="margin: 0; padding: 32px 16px; background-color: #f1f1f7; font-family: Figtree, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;">
<div style="max-width: 600px; margin: 0 auto; padding: 32px 28px 16px; background-color: #ffffff; border-radius: 18px; color: #161a3a; font-size: 16px; line-height: 1.5;">
${paragraphs.map((line) => `<p style="margin: 0 0 16px 0;">${escapeHtml(line)}</p>`).join("\n")}${button ? `\n<p style="margin: 8px 0 24px 0;"><a href="${escapeHtml(button.href)}" style="display: inline-block; padding: 14px 22px; background-color: #2340d9; border-radius: 14px; color: #ffffff; font-weight: 700; text-decoration: none;">${escapeHtml(button.label)}</a></p>` : ""}
</div>
</body>
</html>`,
  };
}
