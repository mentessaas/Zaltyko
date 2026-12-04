const STEPS = [
  [
    "Crea tus grupos",
    "Si tu Excel trae la columna de grupo, el grupo tiene que existir en Zaltyko con el mismo nombre.",
  ],
  [
    "Sube el archivo",
    "Un Excel (.xlsx, se lee la primera hoja) o un CSV, con hasta 1.000 filas.",
  ],
  [
    "Revisa la vista previa",
    "Cada fila dice si se crea, si está repetida o qué le falta.",
  ],
  ["Importa", "Se crean de una vez todas las filas válidas."],
] as const;

export function ImportSteps(): JSX.Element {
  return (
    <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map(([title, text], index) => (
        <li key={title} className="min-w-0">
          <p className="font-display text-[clamp(4rem,7vw,6rem)] font-black leading-none tabular text-white/90 [font-stretch:64%]">
            {index + 1}
          </p>
          <h3 className="mt-4 font-display text-[2rem] font-black uppercase leading-[0.9] [font-stretch:64%]">
            {title}
          </h3>
          <p className="mt-3 text-white/85">{text}</p>
        </li>
      ))}
    </ol>
  );
}
