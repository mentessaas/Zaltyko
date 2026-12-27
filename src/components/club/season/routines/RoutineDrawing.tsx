import { cn } from "@/lib/utils";
import type { Free } from "@/modules/group-season/domain/routines/elements";

/** One line of a routine, as a point of its drawing. */
export interface Dot {
  n: number;
  name: string;
  kind: "acro" | "danza" | "giro" | "otro";
  /** It goes on to the next one without a stop. */
  link: boolean;
  /** Bars: the one it is done in, between the two, or off them. */
  bar?: "low" | "high" | "between" | "off";
  end?: "in" | "out";
}
type Point = readonly [x: number, y: number];

const FILL: Record<Dot["kind"], string> = {
  acro: "fill-[--step-4]",
  otro: "fill-[--step-4]",
  danza: "fill-[--step-2]",
  giro: "fill-[--club-bg] stroke-[--step-4] stroke-[3]",
};
const TEXT: Record<Dot["kind"], string> = { acro: "fill-[--on-4]", otro: "fill-[--on-4]", danza: "fill-club-ink", giro: "fill-club-ink" };
const STROKE: Record<Dot["kind"], string> = { acro: "stroke-[--step-3]", otro: "stroke-[--step-3]", danza: "stroke-[--step-2]", giro: "stroke-[--step-2]" };
const move = "fill-none stroke-club-soft [stroke-dasharray:2_6] [stroke-linecap:round] stroke-2";

function Ball({ at: [x, y], dot, r = 14 }: { at: Point; dot: Dot; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} className={FILL[dot.kind]} />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={r < 13 ? 14 : 15} className={cn("font-bold tabular-nums", TEXT[dot.kind])}>
        {dot.n}
      </text>
    </g>
  );
}
const runsOf = (dots: readonly Dot[]) => {
  const runs: Dot[][] = [];
  dots.forEach((dot, k) => (k && dots[k - 1]!.link ? runs.at(-1)!.push(dot) : runs.push([dot])));
  return runs;
};

/** Up to three lines under a point. */
function Name({ x, y, name, room, anchor }: { x: number; y: number; name: string; room: number; anchor: "start" | "middle" | "end" }) {
  const lines = [""];
  for (const word of name.split(" ")) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (longer.length > room / 7.2 && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={14} className="fill-club-ink font-medium">
      {lines.slice(0, 3).map((line, k) => (
        <tspan key={k} x={x} dy={k ? 16 : 0}>
          {k === 2 && lines.length > 3 ? `${line}…` : line}
        </tspan>
      ))}
    </text>
  );
}

/** The passes on the beam: a series is never split, and she turns round at each end. */
function Beam({ dots, wide }: { dots: readonly Dot[]; wide: boolean }) {
  const passes: Dot[][] = [[]];
  let load = 0;
  for (const run of runsOf(dots)) {
    const weight = run.filter(({ end }) => !end).length;
    if (load && load + weight > 3) {
      passes.push([]);
      load = 0;
    }
    passes.at(-1)!.push(...run);
    load += weight;
  }
  const [w, row, pad] = wide ? [740, 112, 46] : [340, 68, 34];
  return (
    <svg viewBox={`0 0 ${w} ${passes.length * row - (wide ? 6 : 14)}`} className={cn("w-full", wide ? "max-md:hidden print:block" : "md:hidden print:hidden")}>
      {passes.map((pass, k) => {
        const y = 20 + k * row;
        const back = k % 2 === 1;
        const alone = pass.length === 1 ? (pass[0]!.end === "out" ? 1 : pass[0]!.end === "in" ? 0 : 0.5) : null;
        const x = (n: number) => {
          const t = (alone ?? n / (pass.length - 1)) * (w - 2 * pad);
          return back ? w - pad - t : pad + t;
        };
        const edge = back ? 8 : w - 8;
        return (
          <g key={k}>
            <rect x={6} y={y + 18} width={w - 12} height={9} rx={4.5} className="fill-[--step-3]" />
            {pass.map((dot, n) => (n && pass[n - 1]!.link ? <path key={dot.n} d={`M${x(n - 1)} ${y}H${x(n)}`} strokeWidth={7} className={STROKE[dot.kind]} /> : null))}
            {k < passes.length - 1 ? <path d={`M${edge} ${y + 34}V${y + row + 8}m-5 -8 5 8 5 -8`} className="fill-none stroke-club-soft stroke-2" /> : null}
            {pass.map((dot, n) => {
              const anchor = x(n) < 90 ? "start" : x(n) > w - 90 ? "end" : "middle";
              return (
                <g key={dot.n}>
                  <Ball at={[x(n), y]} dot={dot} />
                  {wide ? (
                    <Name
                      x={anchor === "start" ? 22 : anchor === "end" ? w - 22 : x(n)}
                      y={y + 46}
                      name={dot.name}
                      anchor={anchor}
                      room={Math.min(170, (w - 2 * pad) / Math.max(1, pass.length - 1) - 10)}
                    />
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

const SIDE = 360;
/** Metres of the floor, 12 by 12, to points. */
const spot = ([x, y]: Point): Point => [28 + (x / 12) * (SIDE - 56), 28 + ((12 - y) / 12) * (SIDE - 56)];
const CORNERS: readonly Point[] = [[0.6, 0.6], [11.4, 0.6], [11.4, 11.4], [0.6, 11.4]];
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const text = (point: Point) => spot(point).map((one) => one.toFixed(1)).join(" ");

/** The way over the floor: the acrobatic lines go by the diagonals, and never twice in a row by the same one. */
function way(dots: readonly Dot[]) {
  const walks: string[] = [];
  const lines: Array<{ d: string; kind: "acro" | "danza" }> = [];
  const balls: Array<{ at: Point; dot: Dot }> = [];
  let here: Point = [6, 4.6];
  let last = -1;
  let stands = 0;
  const walk = (to: Point) => {
    if (far(here, to) > 0.8) {
      const bend: Point = [(here[0] + to[0]) / 2 - (to[1] - here[1]) * 0.14, (here[1] + to[1]) / 2 + (to[0] - here[0]) * 0.14];
      walks.push(`M${text(here)}Q${text(bend)} ${text(to)}`);
    }
    here = to;
  };
  const nearest = (corners: number[]) => corners.sort((a, b) => far(CORNERS[a]!, here) - far(CORNERS[b]!, here))[0]!;
  const spread = (run: readonly Dot[], from: number, to: number, put: (t: number) => Point) =>
    run.forEach((dot, k) => balls.push({ at: put(from + (k * (to - from)) / Math.max(1, run.length - 1)), dot }));

  for (const run of runsOf(dots)) {
    if (run.length > 1 && run.some(({ kind }) => kind === "acro")) {
      const from = nearest([0, 1, 2, 3].filter((corner) => corner % 2 !== last));
      const [begin, end] = [CORNERS[from]!, CORNERS[(from + 2) % 4]!];
      last = from % 2;
      walk(begin);
      const reach = run.length > 3 ? 0.94 : 0.8;
      lines.push({ kind: "acro", d: `M${text(between(begin, end, 0.02))}L${text(between(begin, end, reach))}` });
      spread(run, 0.06, reach - 0.1, (t) => between(begin, end, t));
      here = between(begin, end, reach);
    } else if (run.length > 1) {
      const from = nearest([0, 1, 2, 3]);
      const to = (from + (from % 2 ? 3 : 1)) % 4;
      const middle: Point = [6, 6];
      const [begin, end] = [between(CORNERS[from]!, middle, 0.16), between(CORNERS[to]!, middle, 0.34)];
      const bend = between(between(begin, end, 0.5), middle, 0.6);
      walk(begin);
      lines.push({ kind: "danza", d: `M${text(begin)}Q${text(bend)} ${text(end)}` });
      spread(run, 0.06, 0.9, (t) => between(between(begin, bend, t), between(bend, end, t), t));
      here = end;
    } else {
      const places: readonly Point[] = [[6, 8.6], [3.2, 6], [8.8, 6], [6, 2.8]];
      walk(places[stands % places.length]!);
      stands += 1;
      balls.push({ at: here, dot: run[0]! });
    }
  }
  walk([6, 6.5]);
  return { walks, lines, balls };
}
function Floor({ dots }: { dots: readonly Dot[] }) {
  const { walks, lines, balls } = way(dots);
  const [begin, end] = [spot([6, 4.6]), spot([6, 6.5])];
  return (
    <svg viewBox={`0 0 ${SIDE} ${SIDE}`} className="mx-auto w-full max-w-[460px] print:max-w-[230px]">
      <rect x={3} y={3} width={SIDE - 6} height={SIDE - 6} rx={14} className="fill-[--step-1]" />
      <rect x={16} y={16} width={SIDE - 32} height={SIDE - 32} rx={4} className="fill-none stroke-[--club-bg] stroke-[4]" />
      {walks.map((d) => (
        <path key={d} d={d} className={move} />
      ))}
      {lines.map(({ d, kind }) => (
        <path key={d} d={d} strokeWidth={8} className={cn("fill-none [stroke-linecap:round]", kind === "acro" ? "stroke-[--step-3]" : "stroke-[--step-2]")} />
      ))}
      <circle cx={begin[0]} cy={begin[1]} r={5} className="fill-[--club-bg] stroke-club-ink stroke-[3]" />
      <rect x={end[0] - 5} y={end[1] - 5} width={10} height={10} rx={2} className="fill-club-ink" />
      {balls.map(({ at, dot }) => (
        <Ball key={dot.n} at={spot(at)} dot={dot} r={13} />
      ))}
    </svg>
  );
}

/** By which bar each element goes. In the first levels there is only the lower one. */
function Bars({ dots, wide }: { dots: readonly Dot[]; wide: boolean }) {
  const both = dots.some(({ bar }) => bar === "high" || bar === "between");
  const [w, pad] = wide ? [740, 34] : [340, 20];
  const [high, low, ground] = both ? [44, 118, 186] : [0, 44, 118];
  const gap = (w - 2 * pad) / Math.max(1, dots.length - 1);
  const r = Math.min(14, Math.max(11.5, gap / 2 - 1));
  const y = { high, low, between: (high + low) / 2, off: ground - 22 };
  const at = (n: number): Point => [pad + n * gap, y[dots[n]!.bar ?? "low"]];
  const path = dots.map((_, n) => {
    const [x, to] = at(n);
    if (!n) return `M${x} ${to}`;
    const [px, from] = at(n - 1);
    return `C${(px + x) / 2} ${from} ${(px + x) / 2} ${to} ${x} ${to}`;
  });
  const bar = "fill-none stroke-[--step-3] stroke-[7] [stroke-linecap:round]";
  const name = "fill-club-ink font-medium";
  return (
    <svg viewBox={`0 0 ${w} ${ground + 6}`} className={cn("w-full", wide ? "max-md:hidden print:block" : "md:hidden print:hidden")}>
      {both ? (
        <>
          <path d={`M8 ${high}H${w - 8}`} className={bar} />
          <text x={8} y={high - 22} fontSize={14} className={name}>
            Banda superior
          </text>
        </>
      ) : null}
      <path d={`M8 ${low}H${w - 8}`} className={bar} />
      <text x={8} y={both ? low + 32 : low - 22} fontSize={14} className={name}>
        Banda inferior
      </text>
      <path d={`M8 ${ground}H${w - 8}`} className="stroke-club-line stroke-[4] [stroke-linecap:round]" />
      <path d={path.join("")} className="fill-none stroke-club-soft stroke-2" />
      {dots.map((dot, n) => (
        <Ball key={dot.n} at={at(n)} dot={dot} r={r} />
      ))}
    </svg>
  );
}

const WORDS: Record<Free, string> = { UB: "Por qué banda va cada línea", BB: "Las pasadas de la barra", FX: "El recorrido por el suelo" };
/** The whole routine at once. OURS, the way: the list says the same, and is what counts. */
export function RoutineDrawing({ app, dots }: { app: Free; dots: readonly Dot[] }) {
  return (
    <figure role="img" aria-label={`${WORDS[app]}, con los números de la hoja`} className={cn("print:break-inside-avoid", app !== "FX" && "print:col-span-2 print:mx-auto print:w-[74%]")}>
      {app === "FX" ? (
        <Floor dots={dots} />
      ) : (
        [true, false].map((wide) => (app === "BB" ? <Beam key={String(wide)} dots={dots} wide={wide} /> : <Bars key={String(wide)} dots={dots} wide={wide} />))
      )}
    </figure>
  );
}
