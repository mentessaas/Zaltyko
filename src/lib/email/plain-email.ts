import { escapeHtml } from "./escape-html";

export interface PlainEmail {
  subject: string;
  text: string;
  html: string;
}

/** A message that is only read: paragraphs on a white sheet, the same words in both versions. */
export function plainEmail(subject: string, paragraphs: readonly string[]): PlainEmail {
  return {
    subject,
    text: paragraphs.join("\n\n"),
    html: `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${escapeHtml(subject)}</title></head>
<body style="margin: 0; padding: 32px 16px; background-color: #f1f1f7; font-family: Figtree, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;">
<div style="max-width: 600px; margin: 0 auto; padding: 32px 28px 16px; background-color: #ffffff; border-radius: 18px; color: #161a3a; font-size: 16px; line-height: 1.5;">
${paragraphs.map((line) => `<p style="margin: 0 0 16px 0;">${escapeHtml(line)}</p>`).join("\n")}
</div>
</body>
</html>`,
  };
}
