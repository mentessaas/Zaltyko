/** The free templates in public/recursos/kit-academias. scripts/club-kit/build.py makes them. */
export const KIT_PATH = "/recursos/kit-academias";

export const KIT_FILES = [
  {
    file: "control-asistencia.xlsx",
    label: "Control de asistencia",
    format: "Excel",
    about: "Marcas a quien falta y cuenta las clases seguidas sin venir.",
    guide: "/blog/plantilla-control-asistencia-gimnasia",
  },
  {
    file: "cuotas-familias.xlsx",
    label: "Cuotas de las familias",
    format: "Excel",
    about: "Quién debe, cuánto y desde qué mes.",
    guide: "/blog/organizar-cobros-mensuales-academia-gimnasia",
  },
  {
    file: "autorizacion-imagen.docx",
    label: "Autorización de fotos y vídeos",
    format: "Word",
    about: "Un permiso por cada uso, aparte de la inscripción.",
    guide: "/blog/autorizacion-imagen-menores-club-gimnasia",
  },
  {
    file: "checklist-temporada-2027.docx",
    label: "Lista de la temporada 2027",
    format: "Word",
    about: "Qué cerrar cada mes, con las fechas de la RFEG.",
    guide: "/blog/planificar-temporada-club-gimnasia",
  },
  {
    file: "grupos-y-entrenadoras.xlsx",
    label: "Grupos, aparatos y entrenadoras",
    format: "Excel",
    about: "Avisa si dos grupos coinciden en un aparato.",
    guide: "/blog/organizar-grupos-entrenadoras-club-gimnasia",
  },
  {
    file: "lista-gimnastas.xlsx",
    label: "Lista de gimnastas para cambiar de programa",
    format: "Excel",
    about: "Las columnas limpias, lista para importar.",
    guide: "/blog/migrar-excel-software-academia-gimnasia",
  },
] as const;

export type KitFile = (typeof KIT_FILES)[number];

export const kitFile = (file: string): KitFile | undefined => KIT_FILES.find((item) => item.file === file);
