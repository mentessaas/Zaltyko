const ITEMS = [
  [
    "Grupos y clases",
    "Sin límite de grupos ni de clases, cada una con su horario y su capacidad.",
  ],
  [
    "Pase de lista",
    "Desde el móvil, en la pista, con la asistencia de cada sesión guardada.",
  ],
  [
    "Cuotas en pesos",
    "Emites las cuotas de cada familia y registras tú los pagos que recibes.",
  ],
  [
    "Niveles y biblioteca",
    "Niveles con diploma, guiones de sesión y la biblioteca de elementos de artística y de rítmica.",
  ],
] as const;

export function MexicoToday(): JSX.Element {
  return (
    <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
      {ITEMS.map(([title, text]) => (
        <article key={title} className="border-t-[3px] border-mat-night pt-4">
          <h3 className="font-display text-[2rem] font-black uppercase leading-[0.9] [font-stretch:64%]">
            {title}
          </h3>
          <p className="mt-3 text-ramp-600">{text}</p>
        </article>
      ))}
    </div>
  );
}
