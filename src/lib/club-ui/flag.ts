/**
 * Switch for the redesigned interface (docs/design/club-ui.md). Off by default
 * and only on with the exact text "true". Server-only: decide in a layout or a
 * page and pass the result down.
 */
export const NEW_UI_FLAG = "ZALTYKO_NEW_UI_ENABLED";

export function isNewUiEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[NEW_UI_FLAG] === "true";
}
