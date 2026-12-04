const WORDS = [
  "Suelo",
  "Barra",
  "Asimétricas",
  "Salto",
  "Anillas",
  "Paralelas",
  "Arcos",
  "Barra fija",
  "Cinta",
  "Aro",
  "Mazas",
  "Pelota",
  "Cuerda",
];

export function ApparatusBand(): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="relative z-[4] my-[-26px] overflow-hidden border-y-[3px] border-mat-night bg-white text-mat-deep [transform:rotate(-1.3deg)_scale(1.03)]"
    >
      <div className="apparatus-track">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex w-max">
            {WORDS.map((word) => (
              <span
                key={word}
                className="whitespace-nowrap py-[14px] font-display text-[clamp(1.5rem,3vw,2.5rem)] font-black uppercase leading-none [font-stretch:64%]"
              >
                {word}
                <i className="px-[0.55em] not-italic text-mat">/</i>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
