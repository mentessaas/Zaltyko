import { EXERCISES, MANUALS, type Exercise, type ManualId } from "@/modules/class-builder/domain/exercises";

const names = new Map(EXERCISES.map(({ id, name }) => [id, name]));

/** One exercise as it is told to whoever is standing next to the gymnast, and the page that it comes from. */
export function ExerciseCard({ exercise }: { exercise: Exercise }) {
  const { how, look, fault, fix, hands, near, help, gear, warn, before, sources, ours, dose } = exercise;
  const always = Object.values(hands).includes("siempre");
  const pages = new Map<ManualId, number[]>();
  for (const [manual, page] of sources) pages.set(manual, [...(pages.get(manual) ?? []), page]);
  return (
    <div className="grid gap-3 text-lg leading-snug">
      <p>{how}</p>
      <dl className="grid gap-3 [&_dt]:font-semibold">
        <div>
          <dt>Qué mirar</dt>
          <dd>{look}</dd>
        </div>
        {fault && fix ? (
          <div>
            <dt>Si pasa esto: {fault.charAt(0).toLowerCase() + fault.slice(1)}</dt>
            <dd>{/[.!?]$/.test(fix) ? fix : `${fix}.`}</dd>
          </div>
        ) : null}
        {help ? (
          <div>
            <dt>{always ? "Tus manos, siempre" : "Tus manos, hasta que le salga"}</dt>
            <dd>{help}</dd>
          </div>
        ) : null}
        {near && !help ? (
          <div>
            <dt>Siempre contigo al lado</dt>
            <dd>No hace falta sujetar, pero no se hace sin ti.</dd>
          </div>
        ) : null}
        {warn ? (
          <div>
            <dt>Cuidado</dt>
            <dd>{warn}</dd>
          </div>
        ) : null}
        {before.length ? (
          <div>
            <dt>Antes</dt>
            <dd>{before.map((id) => names.get(id)).join(". ")}</dd>
          </div>
        ) : null}
        <div>
          <dt>Material</dt>
          <dd>{gear}</dd>
        </div>
      </dl>
      <p className="text-base text-club-soft">
        {dose ? `El manual dice: ${dose.charAt(0).toLowerCase() + dose.slice(1)}. ` : ""}
        {ours ? `Lo proponemos nosotros: ${ours}. ` : ""}
        Sale de{" "}
        {[...pages].map(([manual, all], index) => (
          <span key={manual}>
            {index ? "; " : ""}
            {MANUALS[manual].name}
            {all.map((page) => (
              <span key={page}>
                ,{" "}
                <a
                  href={`${MANUALS[manual].url}#page=${page}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-4"
                >
                  página {page}
                </a>
              </span>
            ))}
          </span>
        ))}
        .
      </p>
    </div>
  );
}
