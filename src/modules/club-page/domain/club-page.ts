import { z } from "zod";

import { line } from "@/modules/club-events/domain/club-event";

/** The page of a club (ADR-0042). Pure contract, without database. */

export const CLUB_PAGE_FLAG = "ZALTYKO_CLUB_PAGE_ENABLED";
export const isClubPageFlagOn = (env: NodeJS.ProcessEnv = process.env): boolean => env[CLUB_PAGE_FLAG] === "true" && env.ZALTYKO_NEW_UI_ENABLED === "true";
export const CLUB_PAGE_PATH = "/club";
export const CLUB_PAGE_EDITOR = "/owner/club/ficha";

export type Whom = "nobody" | "clubs" | "everybody";
export const WHOM: Record<Whom, string> = { nobody: "Nadie", clubs: "Clubes y entrenadoras de Zaltyko", everybody: "Todo el mundo" };
export const FOUND: Record<Whom, string> = {
  nobody: "Solo ve la ficha quien tenga su dirección.",
  clubs: "La ficha sale dentro de Zaltyko, no en Google.",
  everybody: "La ficha también puede salir en Google.",
};
export const WRITTEN: Record<Whom, string> = {
  nobody: "No hay botón para escribirte.",
  clubs: "Te escriben con su cuenta.",
  everybody: "También quien no tiene cuenta, con un formulario.",
};

const whom = z.enum(["nobody", "clubs", "everybody"]);
const optional = <Output>(schema: z.ZodType<Output, string>) =>
  z
    .string()
    .nullish()
    .transform((value) => value?.trim() || null)
    .pipe(schema.nullable());

/** «gimnasiabahia.es», «http://…»: an address of the web, always the safe one, without anybody's password. */
const website = optional(
  z
    .string()
    .max(200, "Como mucho 200 letras.")
    .transform((value) => `https://${value.replace(/^https?:\/\//i, "")}`)
    .refine((value) => {
      try {
        const url = new URL(value);
        return url.hostname.includes(".") && !url.username && !url.password && !url.port;
      } catch {
        return false;
      }
    }, "Esa web no es correcta. Escríbela así: tuclub.com.") as unknown as z.ZodType<string, string>
);
/** «@club», «instagram.com/club»: only its name. */
const instagram = optional(
  z
    .string()
    .transform((value) => value.replace(/^https?:\/\//i, "").replace(/^(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, ""))
    .refine((value) => /^[A-Za-z0-9._]{1,30}$/.test(value), "Escribe solo el nombre de Instagram, sin espacios.") as unknown as z.ZodType<string, string>
);

const facts = {
  city: line(80, "Escribe la ciudad."),
  region: optional(z.string().max(80, "Como mucho 80 letras.")),
  about: z
    .string()
    .nullish()
    .transform((value) => (value ?? "").normalize("NFC").replace(/[\p{Cf}]/gu, "").replace(/\s*\n\s*/g, "\n").trim() || null)
    .pipe(z.string().max(400, "Como mucho 400 letras.").nullable()),
  website,
  instagram,
  phone: optional(z.string().regex(/^[+()\d\s.-]{6,30}$/, "Ese teléfono no es correcto.")),
  email: optional(z.string().max(254).regex(/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, "Ese correo no es correcto.")),
  showsPhone: z.boolean(),
  showsEmail: z.boolean(),
  foundBy: whom,
  writtenBy: whom,
};
export const saveClubPageSchema = z
  .object({ organizationId: z.guid(), /** Zero, there was none. */ revision: z.number().int().min(0), ...facts })
  .strict()
  .superRefine((page, context) => {
    if (page.showsPhone && !page.phone) context.addIssue({ code: "custom", path: ["phone"], message: "Escribe el teléfono que quieres enseñar." });
    if (page.showsEmail && !page.email) context.addIssue({ code: "custom", path: ["email"], message: "Escribe el correo que quieres enseñar." });
  });
export type ClubPageInput = Omit<z.output<typeof saveClubPageSchema>, "organizationId">;

/** What the direction reads and changes. */
export interface OwnClubPage extends ClubPageInput {
  slug: string | null;
  hidden: boolean;
}
/** What somebody else reads: nothing that the direction did not choose to show. */
export interface ClubPageView {
  slug: string;
  name: string;
  logoUrl: string | null;
  city: string;
  region: string | null;
  country: string | null;
  sports: string[];
  about: string | null;
  website: string | null;
  instagram: string | null;
  phone: string | null;
  email: string | null;
  /** Where a family asks to try a class: the link that the club has on. Null, it has none. */
  trial: string | null;
  /** This person may write to it. */
  mayWrite: boolean;
  /** Only with an account of Zaltyko. */
  writeInside: boolean;
  indexed: boolean;
}

export const clubMessageSchema = z
  .object({
    slug: z.string().max(80),
    name: line(120, "Escribe tu nombre."),
    email: z.string().trim().max(254).regex(/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, "Ese correo no es correcto. Lo necesitan para contestarte."),
    text: z
      .string()
      .transform((value) => value.normalize("NFC").replace(/[\p{Cf}]/gu, "").replace(/\n{3,}/g, "\n\n").trim())
      .pipe(z.string().min(5, "Escribe tu mensaje.").max(1500, "Como mucho 1.500 letras.")),
    /** A field that nobody sees: only a robot fills it in. */
    company: z.string().max(200).optional(),
  })
  .strict();

/** «club-ritmica-bahia». */
export const slugOf = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
