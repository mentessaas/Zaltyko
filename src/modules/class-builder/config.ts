/** «Prepárame la clase» (docs/producto/preparar-la-clase.md). Server-only: decide in a page and pass the result down. */
export const CLASS_BUILDER_FLAG = "ZALTYKO_CLASS_BUILDER_ENABLED";

export function isClassBuilderEnabled(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[CLASS_BUILDER_FLAG] === "true";
}
