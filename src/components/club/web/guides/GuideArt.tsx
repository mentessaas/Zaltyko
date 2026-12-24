import type { ReactNode } from "react";

import type { BlogSlug } from "@/lib/seo/blog-slugs";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import { cn } from "@/lib/utils";

import { Leotard } from "../../Leotard";
import { webLook } from "../looks";

/*
 * What each guide is about, drawn with the colours of its topic (`--group` and
 * `--group-light`): the hoop, the sheet of the list, the months. Only pictures:
 * the title beside them says the same in words.
 */

export type ArtId = BlogSlug | "calculadora" | "plantillas";

const strong = "var(--group)";
const soft = "color-mix(in srgb, var(--group-light), #ffffff 30%)";
const paper = "#ffffff";
const ink = "#161a3a";

const Drawing = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 200 96" className="h-full w-full" preserveAspectRatio="xMidYMid meet">
    {children}
  </svg>
);
const Word = ({ x, y, size = 13, fill = ink, children }: { x: number; y: number; size?: number; fill?: string; children: ReactNode }) => (
  <text x={x} y={y} textAnchor="middle" fill={fill} className="font-club-display font-bold" style={{ fontSize: size }}>
    {children}
  </text>
);
const Tick = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r={11} fill={ink} />
    <path d={`M${x - 5} ${y + 0.5}l3.4 3.6 6.6-7.4`} fill="none" stroke={paper} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

/** The levels, one step each. */
function Steps({ count }: { count: number }) {
  const width = 176 / count;
  return (
    <Drawing>
      {Array.from({ length: count }, (_, i) => {
        const height = 16 + (62 * (i + 1)) / count;
        const last = i === count - 1;
        return (
          <g key={i}>
            <rect x={12 + i * width + 1.5} y={88 - height} width={width - 3} height={height} rx={Math.min(5, width / 4)} fill={last ? strong : paper} />
            <Word x={12 + (i + 0.5) * width} y={82} size={count > 6 ? 10 : 15} fill={last ? paper : ink}>
              {i + 1}
            </Word>
          </g>
        );
      })}
    </Drawing>
  );
}

const Apparatus = () => (
  <Drawing>
    <circle cx={42} cy={50} r={29} fill="none" stroke={strong} strokeWidth={7} />
    <circle cx={104} cy={63} r={17} fill={ink} />
    <path d="M97 55a11 11 0 0 1 9-4" fill="none" stroke={paper} strokeWidth={2.6} strokeLinecap="round" />
    {/* Two clubs, and the ribbon coming out of its stick. */}
    <path d="M128 84l10-42" stroke={strong} strokeWidth={6} strokeLinecap="round" />
    <circle cx={140} cy={35} r={6.5} fill={strong} />
    <path d="M146 84l-2-24" stroke={ink} strokeWidth={6} strokeLinecap="round" />
    <circle cx={143.5} cy={54} r={6.5} fill={ink} />
    <path d="M190 12c-22 2-30 12-12 18s14 14-3 18-16 13 1 17 12 12-6 15" fill="none" stroke={paper} strokeWidth={7} strokeLinecap="round" />
    <path d="M190 12l-26 4" stroke={ink} strokeWidth={4} strokeLinecap="round" />
  </Drawing>
);

/** A month: the day to enter, and the last one for the licence, two weeks before. */
const Month = () => (
  <Drawing>
    <rect x={44} y={8} width={112} height={82} rx={11} fill={paper} />
    <path d="M44 19a11 11 0 0 1 11-11h90a11 11 0 0 1 11 11v9H44z" fill={strong} />
    {Array.from({ length: 21 }, (_, i) => {
      const [x, y] = [57 + (i % 7) * 14.4, 41 + Math.floor(i / 7) * 18];
      return i === 3 || i === 17 ? (
        <circle key={i} cx={x} cy={y} r={7.6} fill={i === 3 ? ink : strong} />
      ) : (
        <circle key={i} cx={x} cy={y} r={3} fill={soft} />
      );
    })}
  </Drawing>
);

const Photo = ({ look }: { look: LeotardLook }) => (
  <div className="relative mx-auto grid h-full w-[132px] place-items-center rounded-xl bg-club-paper p-2 pb-5 shadow-[0_6px_18px_-8px_#161a3a66]">
    <span className="grid h-full w-full place-items-center rounded-md bg-[color-mix(in_srgb,var(--group-light),#ffffff_30%)]">
      <Leotard look={look} className="w-9" />
    </span>
    <svg viewBox="0 0 24 24" className="absolute -right-3 -top-1 h-8 w-8">
      <Tick x={12} y={12} />
    </svg>
  </div>
);

const Shield = () => (
  <Drawing>
    <path d="M100 6l34 11v27c0 23-14 36-34 46-20-10-34-23-34-46V17z" fill={strong} />
    <path d="M100 6l34 11v27c0 23-14 36-34 46z" fill="#ffffff2e" />
    <path d="M85 47l11 12 20-23" fill="none" stroke={paper} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
  </Drawing>
);

/** The list of a group: who came, who did not. */
const Marks = () => (
  <Drawing>
    {["11111011", "10111111", "11100001"].map((row, r) => (
      <g key={row}>
        <rect x={16} y={12 + r * 27} width={168} height={22} rx={8} fill={paper} />
        <rect x={24} y={20 + r * 27} width={38} height={6} rx={3} fill={soft} />
        {[...row].map((mark, i) => (
          <rect
            key={i}
            x={76 + i * 13}
            y={16.5 + r * 27}
            width={8}
            height={13}
            rx={4}
            fill={mark === "1" ? strong : "none"}
            stroke={strong}
            strokeWidth={1.8}
          />
        ))}
      </g>
    ))}
  </Drawing>
);

const Fees = () => (
  <Drawing>
    {[
      { y: 8, paid: true },
      { y: 51, paid: false },
    ].map(({ y, paid }) => (
      <g key={y}>
        <rect x={24} y={y} width={152} height={37} rx={11} fill={paper} />
        <rect x={36} y={y + 11} width={46} height={6} rx={3} fill={ink} />
        <rect x={36} y={y + 21} width={30} height={5} rx={2.5} fill={soft} />
        <Word x={118} y={y + 25} size={18} fill={paid ? ink : strong}>
          45 €
        </Word>
        {paid ? <Tick x={156} y={y + 18.5} /> : <circle cx={156} cy={y + 18.5} r={10} fill="none" stroke={strong} strokeWidth={2.4} strokeDasharray="4 4" />}
      </g>
    ))}
  </Drawing>
);

const Season = () => (
  <Drawing>
    {[..."SONDEFMAMJJA"].map((month, i) => (
      <g key={i}>
        <rect x={10 + (i % 6) * 30.4} y={8 + Math.floor(i / 6) * 42} width={27} height={38} rx={8} fill={i === 4 ? ink : i < 4 ? strong : paper} />
        <Word x={23.5 + (i % 6) * 30.4} y={33 + Math.floor(i / 6) * 42} size={16} fill={i <= 4 ? paper : ink}>
          {month}
        </Word>
      </g>
    ))}
  </Drawing>
);

const GROUPS = [webLook("frambuesa", "v"), webLook("cielo", "band"), webLook("violeta", "sun")];
const Groups = () => (
  <div className="flex h-full items-center justify-center gap-2.5">
    {GROUPS.map((look) => (
      <span key={look.color.id} className="grid h-[84px] w-[62px] place-items-center rounded-2xl bg-club-paper">
        <Leotard look={look} className="w-11" />
      </span>
    ))}
  </div>
);

const FromExcel = ({ look }: { look: LeotardLook }) => (
  <div className="flex h-full items-center justify-center gap-3">
    <svg viewBox="0 0 84 84" className="h-[84px] w-[84px]">
      <rect width={84} height={84} rx={11} fill={paper} />
      <path d="M0 11A11 11 0 0 1 11 0h62a11 11 0 0 1 11 11v10H0z" fill={strong} />
      <path d="M0 42h84M0 63h84M28 21v63M56 21v63" stroke={soft} strokeWidth={2.4} />
    </svg>
    <svg viewBox="0 0 24 24" className="h-7 w-7">
      <path d="M3 12h17M13 5l7 7-7 7" fill="none" stroke={ink} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    <span className="grid h-[84px] w-[68px] place-items-center rounded-2xl bg-club-paper">
      <Leotard look={look} className="w-12" />
    </span>
  </div>
);

const Year = ({ look }: { look: LeotardLook }) => (
  <div className="flex h-full items-center justify-center gap-3">
    <span className="grid h-[84px] place-items-center rounded-2xl bg-club-paper px-5 font-club-display text-[44px] font-bold leading-none text-club-paper-ink">
      2017
    </span>
    <span className="grid h-[84px] w-[68px] place-items-center rounded-2xl bg-club-paper">
      <Leotard look={look} className="w-12" />
    </span>
  </div>
);

const Sheets = () => (
  <Drawing>
    {[
      { turn: -13, x: 58, fill: paper },
      { turn: 0, x: 100, fill: paper },
      { turn: 13, x: 142, fill: paper },
    ].map(({ turn, x, fill }, i) => (
      <g key={x} transform={`rotate(${turn} ${x} 96)`}>
        <rect x={x - 27} y={14} width={54} height={74} rx={8} fill={fill} stroke={soft} strokeWidth={1.5} />
        <rect x={x - 19} y={23} width={38} height={9} rx={3} fill={i === 1 ? ink : strong} />
        {[40, 50, 60, 70].map((y) => (
          <rect key={y} x={x - 19} y={y} width={y === 70 ? 22 : 38} height={4.5} rx={2.2} fill={soft} />
        ))}
      </g>
    ))}
  </Drawing>
);

const ART: Record<ArtId, (look: LeotardLook) => ReactNode> = {
  calculadora: (look) => <Year look={look} />,
  plantillas: () => <Sheets />,
  "niveles-base-rfeg-2027-artistica-femenina": () => <Steps count={10} />,
  "base-rfeg-2027-artistica-masculina": () => <Steps count={5} />,
  "categorias-gimnasia-ritmica-2027": () => <Apparatus />,
  "calendario-rfeg-2027-licencias-inscripciones": () => <Month />,
  "autorizacion-imagen-menores-club-gimnasia": (look) => <Photo look={look} />,
  "proteccion-menores-club-gimnasia": () => <Shield />,
  "plantilla-control-asistencia-gimnasia": () => <Marks />,
  "organizar-cobros-mensuales-academia-gimnasia": () => <Fees />,
  "planificar-temporada-club-gimnasia": () => <Season />,
  "organizar-grupos-entrenadoras-club-gimnasia": () => <Groups />,
  "migrar-excel-software-academia-gimnasia": (look) => <FromExcel look={look} />,
};

/** The picture on its piece of light cloth. */
export function GuideArt({ id, look, className }: { id: ArtId; look: LeotardLook; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block h-[116px] rounded-[14px] bg-[color-mix(in_srgb,var(--group-light),#ffffff_40%)] p-2.5", className)}
    >
      {ART[id](look)}
    </span>
  );
}
