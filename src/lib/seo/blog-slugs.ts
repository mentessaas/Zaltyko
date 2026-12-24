/**
 * Live articles, in the order the blog shows them. The middleware reads this
 * list too, so keep the file free of imports.
 */
export const BLOG_SLUGS = [
  "niveles-base-rfeg-2027-artistica-femenina",
  "base-rfeg-2027-artistica-masculina",
  "categorias-gimnasia-ritmica-2027",
  "calendario-rfeg-2027-licencias-inscripciones",
  "autorizacion-imagen-menores-club-gimnasia",
  "proteccion-menores-club-gimnasia",
  "plantilla-control-asistencia-gimnasia",
  "organizar-cobros-mensuales-academia-gimnasia",
  "planificar-temporada-club-gimnasia",
  "organizar-grupos-entrenadoras-club-gimnasia",
  "migrar-excel-software-academia-gimnasia",
] as const;

export type BlogSlug = (typeof BLOG_SLUGS)[number];

export const blogPath = (slug: BlogSlug) => `/blog/${slug}` as const;
