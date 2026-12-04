const APPARATUS = [
  "Manos libres",
  "Cuerda",
  "Aro",
  "Pelota",
  "Mazas",
  "Cinta",
] as const;

export function ApparatusWall(): JSX.Element {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
      {APPARATUS.map((item) => (
        <li
          key={item}
          className="border-t-[3px] border-white pt-3 font-display text-[clamp(1.75rem,3vw,2.5rem)] font-black uppercase leading-[0.9] [font-stretch:64%]"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}
