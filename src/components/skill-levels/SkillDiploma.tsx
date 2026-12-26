import { clubScope } from "@/components/club/ClubRoot";
import { Leotard } from "@/components/club/Leotard";
import { webLook } from "@/components/club/web/looks";
import type { Leotard as LeotardLook } from "@/lib/club-ui/design";
import {
  apparatusLabel,
  formatDiplomaDate,
  skillDisciplineLabels,
  type DiplomaView,
} from "@/modules/skill-levels/domain/skill-levels";

/** The leotard of each discipline, as on the website: the paper does not depend on the theme nor on a group. */
const LOOK: Record<DiplomaView["discipline"], LeotardLook> = {
  artistic_female: webLook("frambuesa", "v"),
  artistic_male: { ...webLook("cielo", "band"), shape: "singlet" },
  rhythmic: webLook("violeta", "wave"),
};
const INK = "#161a3a";
const SOFT = "#5a5f80";
const TITLE = 'var(--font-club-display), "Trebuchet MS", system-ui';

/** Como mucho se listan estos logros en el diploma; el resto se resume. */
const MAX_LISTED_ACHIEVEMENTS = 8;
const PILL = { padding: "0.55cqw 1.1cqw", borderRadius: "1.2cqw", background: "#f1f1f7", maxWidth: "100%", overflowWrap: "anywhere" } as const;

/**
 * Diploma de paso de nivel, pensado para A4 apaisado. Lleva el nombre de la
 * academia, el de la gimnasta, la plantilla, el nivel y la fecha, y los
 * elementos obligatorios conseguidos. El diseño no copia ningún diploma
 * federativo. Se imprime desde el navegador (también como PDF): los estilos
 * de impresión ocultan todo lo que no sea el diploma.
 */
export function SkillDiploma({ diploma }: { diploma: DiplomaView }) {
  const look = LOOK[diploma.discipline];
  const listed = diploma.achievements.slice(0, MAX_LISTED_ACHIEVEMENTS);
  const hidden = diploma.achievements.length - listed.length;
  return (
    <>
      <style>{`
        @page { size: A4 landscape; margin: 0; }
        @media print {
          html, body { background: #ffffff !important; }
          body * { visibility: hidden; }
          .skill-diploma-sheet, .skill-diploma-sheet * { visibility: visible; }
          .skill-diploma-sheet {
            position: fixed; inset: 0; width: 297mm; height: 210mm; max-width: none;
            -webkit-print-color-adjust: exact; print-color-adjust: exact;
          }
        }
      `}</style>
      <article
        className={`${clubScope} skill-diploma-sheet mx-auto w-full max-w-[1123px]`}
        // Every size is a share of the paper (cqw): the screen and the printer show the same.
        style={{ aspectRatio: "297 / 210", position: "relative", overflow: "hidden", containerType: "inline-size", background: look.color.light, color: INK }}
        aria-label={`Diploma de ${diploma.athleteName}`}
      >
        <svg aria-hidden="true" viewBox="0 0 64 72" preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          <path d={look.cut.path} fill="#ffffff" fillOpacity={0.38} />
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            gridTemplateColumns: "27cqw minmax(0, 1fr)",
            gap: "2.6cqw",
            padding: "3.4cqw",
          }}
        >
          <div style={{ display: "grid", alignContent: "space-between", justifyItems: "center", padding: "1.4cqw 0" }}>
            <div style={{ display: "grid", gap: "0.9cqw", justifyItems: "center", textAlign: "center" }}>
              {diploma.academyLogoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={diploma.academyLogoUrl}
                  alt={`Logo de ${diploma.academyName}`}
                  style={{ display: "block", maxWidth: "16cqw", maxHeight: "7cqw", width: "auto", height: "auto", objectFit: "contain" }}
                />
              ) : null}
              <p style={{ margin: 0, fontFamily: TITLE, fontWeight: 700, lineHeight: 1.1, fontSize: "2.2cqw", overflowWrap: "anywhere" }}>
                {diploma.academyName}
              </p>
            </div>
            <Leotard look={look} name={diploma.athleteName} className="!w-[21cqw]" />
            <span style={{ fontSize: "1.15cqw" }}>Generado con Zaltyko</span>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "1.4cqw",
              minWidth: 0,
              padding: "3.6cqw 4cqw 3cqw",
              borderRadius: "2.6cqw",
              background: "#ffffff",
            }}
          >
            <h1 style={{ margin: 0, fontFamily: TITLE, fontWeight: 700, lineHeight: 1, fontSize: "3.2cqw", color: look.color.base }}>
              Diploma de nivel
            </h1>
            <div style={{ display: "grid", gap: "1.1cqw" }}>
              <p style={{ margin: 0, fontSize: "1.6cqw", color: SOFT }}>Se otorga a</p>
              <p
                style={{
                  margin: 0,
                  fontFamily: TITLE,
                  fontWeight: 700,
                  lineHeight: 1,
                  letterSpacing: "-0.012em",
                  // A long name takes a smaller letter instead of a third line.
                  fontSize: diploma.athleteName.length > 26 ? "4.6cqw" : "6.2cqw",
                  overflowWrap: "anywhere",
                }}
              >
                {diploma.athleteName}
              </p>
              <p style={{ margin: 0, fontSize: "1.9cqw", lineHeight: 1.35 }}>
                por superar el nivel <strong style={{ fontWeight: 700 }}>«{diploma.levelName}»</strong> de{" "}
                <strong style={{ fontWeight: 700 }}>{diploma.templateName}</strong>
              </p>
              <p style={{ margin: 0, fontSize: "1.45cqw", color: SOFT }}>
                {skillDisciplineLabels[diploma.discipline]}, {formatDiplomaDate(diploma.passedOn)}
              </p>
            </div>

            {listed.length > 0 ? (
              <section aria-label="Elementos conseguidos">
                <p style={{ margin: "0 0 0.8cqw", fontSize: "1.35cqw", fontWeight: 600 }}>Elementos conseguidos</p>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: "0.6cqw", fontSize: "1.2cqw", lineHeight: 1.2 }}>
                  {listed.map((achievement, index) => (
                    <li key={`${achievement.name}-${index}`} style={PILL}>
                      {achievement.name}
                      {achievement.apparatus ? ` (${apparatusLabel(achievement.apparatus)})` : ""}
                    </li>
                  ))}
                  {hidden > 0 ? <li style={PILL}>y {hidden} más</li> : null}
                </ul>
              </section>
            ) : null}

            <footer style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4cqw", paddingTop: "3.4cqw", fontSize: "1.2cqw", color: SOFT }}>
              {["Dirección técnica", "Entrenadora o entrenador"].map((who) => (
                <span key={who} style={{ borderTop: `0.16cqw solid ${INK}`, paddingTop: "0.6cqw" }}>
                  {who}
                </span>
              ))}
            </footer>
          </div>
        </div>
      </article>
    </>
  );
}
