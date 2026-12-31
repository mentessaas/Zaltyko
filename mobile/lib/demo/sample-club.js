/* Made by tools/sync-demo.mjs from src/modules/demo of the web. Never edited here. */

// <define:process.env>
var define_process_env_default = {};

// src/lib/club-ui/design.ts
var LEOTARD_COLORS = [
  { id: "frambuesa", name: "Frambuesa", base: "#d11a57", light: "#ffb8d0" },
  { id: "esmeralda", name: "Esmeralda", base: "#08754a", light: "#b8f36b" },
  { id: "cielo", name: "Cielo", base: "#0868b8", light: "#bfe6ff" },
  { id: "mandarina", name: "Mandarina", base: "#c94600", light: "#ffd08a" },
  { id: "turquesa", name: "Turquesa", base: "#007b88", light: "#8df0df" },
  { id: "granate", name: "Granate", base: "#8c1a3c", light: "#ff9d86" },
  { id: "violeta", name: "Violeta", base: "#6a3bd6", light: "#ffd23f" },
  { id: "noche", name: "Noche", base: "#26305e", light: "#ff7a59" }
];
var GEMS = [
  [32, 20],
  [25, 23],
  [39, 23],
  [20, 30],
  [44, 30],
  [32, 28],
  [27, 45],
  [37, 45],
  [32, 51],
  [8, 30],
  [56, 30],
  [22, 40],
  [42, 40]
].map(([x, y]) => `M${x} ${y - 2.6}L${x + 2} ${y}L${x} ${y + 2.6}L${x - 2} ${y}Z`).join("");
var LEOTARD_CUTS = [
  { id: "v", name: "Pico", path: "M8 3L32 38L56 3H66L32 53L-2 3Z" },
  { id: "diag", name: "Banda", path: "M-6 20L8 6L68 60L54 74Z" },
  { id: "wave", name: "Onda", path: "M-4 31Q14 19 32 31T68 31V43Q50 55 32 43T-4 43Z" },
  { id: "sun", name: "Zigzag", path: "M-8 36L8 22L24 38L40 22L56 38L72 22V37L56 53L40 37L24 53L8 37L-8 51Z" },
  { id: "gems", name: "Brillos", path: GEMS },
  { id: "band", name: "Franjas", path: "M-2 21H66V30H-2ZM-2 34H66V38H-2Z" },
  { id: "side", name: "Costados", path: "M-2 0H21V72H-2ZM43 0H66V72H43Z" },
  { id: "half", name: "Mitades", path: "M32 0H66V72H32Z" }
];
function hash(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
}
function pick(items, start, free) {
  for (let i = 0; i < items.length; i += 1) {
    const item = items[(start + i) % items.length];
    if (free(item)) return item;
  }
  return items[start % items.length];
}
function resolveLeotards(groups) {
  const chosen = groups.map((group) => ({
    group,
    color: LEOTARD_COLORS.find((color) => color.base === group.color?.trim().toLowerCase()),
    cut: LEOTARD_CUTS.find((cut) => cut.id === group.cut)
  }));
  const colors = new Set(chosen.flatMap(({ color }) => color?.id ?? []));
  const cuts = new Set(chosen.flatMap(({ cut }) => cut?.id ?? []));
  const pairs = new Set(chosen.flatMap(({ color, cut }) => color && cut ? `${color.id}/${cut.id}` : []));
  return new Map(
    chosen.map(({ group, ...choice }) => {
      const seed = hash(group.id);
      const color = choice.color ?? pick(LEOTARD_COLORS, seed, (item) => !colors.has(item.id));
      const cut = choice.cut ?? pick(
        LEOTARD_CUTS,
        seed >>> 3,
        (item) => cuts.size < LEOTARD_CUTS.length ? !cuts.has(item.id) : !pairs.has(`${color.id}/${item.id}`)
      );
      colors.add(color.id);
      cuts.add(cut.id);
      pairs.add(`${color.id}/${cut.id}`);
      return [group.id, { color, cut, shape: group.variant === "artistic_male" ? "singlet" : "leotard" }];
    })
  );
}

// src/lib/gymnast-avatar/look.ts
var HAIR_STYLES = [
  { id: "mono", name: "Moño" },
  { id: "coleta", name: "Coleta" },
  { id: "trenza", name: "Trenza" },
  { id: "trenzas", name: "Dos trenzas" },
  { id: "monos", name: "Dos moños" },
  { id: "rizos", name: "Rizos" },
  { id: "afro", name: "Afro" },
  { id: "corto", name: "Corto" },
  { id: "melena", name: "Melena" },
  { id: "de-lado", name: "De lado" },
  { id: "tupe", name: "Tupé" },
  { id: "rapado", name: "Rapado" }
];
var HAIR_COLORS = [
  { id: "negro", name: "Negro", value: "#221a26" },
  { id: "castano-oscuro", name: "Castaño oscuro", value: "#452a22" },
  { id: "castano", name: "Castaño", value: "#7a4a2c" },
  { id: "miel", name: "Miel", value: "#b07a3c" },
  { id: "rubio", name: "Rubio", value: "#e2b65c" },
  { id: "pelirrojo", name: "Pelirrojo", value: "#c2542a" },
  { id: "rosa", name: "Rosa", value: "#e86a9c" },
  { id: "azul", name: "Azul", value: "#3f6be0" }
];
var SKIN_TONES = ["#ffdcc2", "#f7c5a0", "#e9ab7e", "#d29061", "#b67449", "#955936", "#754228", "#57301f"].map(
  (value, index) => ({ id: `t${index + 1}`, name: `Tono ${index + 1}${index === 0 ? ", el más claro" : index === 7 ? ", el más oscuro" : ""}`, value })
);
var GLASSES = [
  { id: "no", name: "Sin gafas" },
  { id: "redondas", name: "Redondas" },
  { id: "cuadradas", name: "Cuadradas" }
];
var BOWS = [
  { id: "no", name: "Sin lazo" },
  { id: "si", name: "Con lazo" }
];
var FIRST_LOOK = { hair: "coleta", hairColor: "castano", skin: "t3", glasses: "no", bow: "si" };
var FIRST_BOY_LOOK = { ...FIRST_LOOK, hair: "tupe", bow: "no" };
var FIRST_COACH_LOOK = { body: "mujer", hair: "melena", hairColor: "castano", skin: "t3", glasses: "no", face: "pestanas" };
var FIRST_MAN_LOOK = { ...FIRST_COACH_LOOK, body: "hombre", hair: "de-lado", face: "lisa" };
var known = (list, id3) => list.some((item) => item.id === id3);
function readHead(value) {
  if (typeof value !== "object" || value === null) return null;
  const { hair, hairColor, skin, glasses } = value;
  if (!known(HAIR_STYLES, hair) || !known(HAIR_COLORS, hairColor) || !known(SKIN_TONES, skin) || !known(GLASSES, glasses)) return null;
  return { hair, hairColor, skin, glasses };
}
function readLook(value) {
  const head = readHead(value);
  const bow = value?.bow;
  return head && known(BOWS, bow) ? { ...head, bow } : null;
}

// none:zod
var any = new Proxy(() => {
}, { get: () => any, apply: () => any });
var z = any;

// src/modules/gymnast-avatar/domain/gymnast-avatar.ts
var GYMNAST_AVATAR_FLAG = "ZALTYKO_GYMNAST_AVATAR_ENABLED";
function isGymnastAvatarFlagOn(env = define_process_env_default) {
  return env[GYMNAST_AVATAR_FLAG] === "true";
}
var code = z.string().max(20);
var saveAvatarSchema = z.object({
  look: z.object({ hair: code, hairColor: code, skin: code, glasses: code, bow: code }).strict().transform((value, context) => {
    const look = readLook(value);
    if (look) return look;
    context.addIssue({ code: "custom", message: "Unknown look" });
    return z.NEVER;
  }),
  /** Only when a parent changes it: a page left open never decides again. */
  showToClub: z.boolean().optional()
}).strict();

// src/modules/skill-levels/domain/skill-levels.ts
var SKILL_DISCIPLINES = ["artistic_female", "artistic_male", "rhythmic"];
var SKILL_APPARATUS = [
  "vault",
  "uneven_bars",
  "beam",
  "floor",
  "pommel_horse",
  "rings",
  "parallel_bars",
  "high_bar",
  "rope",
  "hoop",
  "ball",
  "clubs",
  "ribbon",
  "body"
];
var ELEMENT_STATUSES = ["not_started", "in_progress", "achieved"];
var TEMPLATE_NAME_MAX = 80;
var LEVEL_NAME_MAX = 60;
var ELEMENT_NAME_MAX = 100;
var DESCRIPTION_MAX = 300;
var MAX_LEVELS_PER_TEMPLATE = 20;
var MAX_ELEMENTS_PER_LEVEL = 64;
var MAX_ELEMENTS_PER_TEMPLATE = 300;
var MAX_EVALUATION_ATHLETES = 60;
var MAX_EVALUATION_ELEMENTS = 64;
var MAX_EVALUATION_CELLS = 400;
var STARTER_TEMPLATE_NOTICE = "Plantilla orientativa de Zaltyko. No reproduce el reglamento ni los programas de ninguna federación: adáptala a los niveles y elementos de tu academia antes de usarla.";
var SINGLE_LINE_CONTROL = /[\u0000-\u001f\u007f]/u;
function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = /* @__PURE__ */ new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
var calendarDateSchema = z.string().refine(isCalendarDate, "Fecha no válida").refine((value) => value >= "2000-01-01" && value <= "2100-12-31", "Fecha fuera de rango");
function singleLine(label, min, max) {
  return z.string().trim().min(min, `${label}: mínimo ${min} caracteres`).max(max, `${label}: máximo ${max} caracteres`).refine((value) => !SINGLE_LINE_CONTROL.test(value), `${label}: sin saltos de línea`).transform((value) => value.normalize("NFC").replace(/\s+/gu, " "));
}
var templateNameSchema = singleLine("El nombre de la plantilla", 2, TEMPLATE_NAME_MAX);
var levelNameSchema = singleLine("El nombre del nivel", 1, LEVEL_NAME_MAX);
var elementNameSchema = singleLine("El nombre del elemento", 2, ELEMENT_NAME_MAX);
var descriptionSchema = z.string().trim().max(DESCRIPTION_MAX, `La descripción admite ${DESCRIPTION_MAX} caracteres`).refine((value) => !SINGLE_LINE_CONTROL.test(value), "La descripción no admite saltos de línea").transform((value) => value.normalize("NFC").replace(/\s+/gu, " ")).transform((value) => value === "" ? null : value).nullable().optional();
var scopeShape = {
  organizationId: z.guid(),
  locationId: z.guid()
};
var templatesQuerySchema = z.object({ ...scopeShape, includeArchived: z.enum(["true", "false"]).nullable().optional() }).strict();
var templateQuerySchema = z.object({ ...scopeShape }).strict();
var athleteSkillsQuerySchema = z.object({ ...scopeShape, templateId: z.guid().nullable().optional() }).strict();
var rosterQuerySchema = z.object({ ...scopeShape, templateId: z.guid() }).strict();
var sessionRosterQuerySchema = z.object({ ...scopeShape, templateId: z.guid() }).strict();
var apparatusSchema = z.enum(SKILL_APPARATUS).nullable().optional();
var createTemplateCommandSchema = z.discriminatedUnion("source", [
  z.object({
    ...scopeShape,
    clientRequestId: z.guid(),
    source: z.literal("blank"),
    discipline: z.enum(SKILL_DISCIPLINES),
    name: templateNameSchema,
    description: descriptionSchema
  }).strict(),
  z.object({
    ...scopeShape,
    clientRequestId: z.guid(),
    source: z.literal("starter"),
    starterKey: z.string().regex(/^[a-z][a-z0-9_]{1,47}$/),
    name: templateNameSchema.nullable().optional()
  }).strict(),
  z.object({
    ...scopeShape,
    clientRequestId: z.guid(),
    source: z.literal("copy"),
    templateId: z.guid(),
    name: templateNameSchema
  }).strict(),
  z.object({
    ...scopeShape,
    clientRequestId: z.guid(),
    source: z.literal("federation"),
    federationTemplateKey: z.string().regex(/^rfeg_2027_(gaf|gam)_base$/),
    name: templateNameSchema.nullable().optional()
  }).strict()
]);
var elementInputSchema = z.object({
  id: z.guid().nullable().optional(),
  name: elementNameSchema,
  apparatus: apparatusSchema,
  description: descriptionSchema,
  required: z.boolean().default(true),
  catalogElementId: z.string().uuid().nullable().optional()
}).strict();
var levelInputSchema = z.object({
  id: z.guid().nullable().optional(),
  name: levelNameSchema,
  description: descriptionSchema,
  elements: z.array(elementInputSchema).max(MAX_ELEMENTS_PER_LEVEL)
}).strict();
var saveTemplateCommandSchema = z.object({
  ...scopeShape,
  expectedRevision: z.number().int().positive(),
  name: templateNameSchema,
  description: descriptionSchema,
  archived: z.boolean().default(false),
  levels: z.array(levelInputSchema).min(1, "Añade al menos un nivel").max(MAX_LEVELS_PER_TEMPLATE)
}).strict().superRefine((value, context) => {
  const total = value.levels.reduce((sum, level) => sum + level.elements.length, 0);
  if (total > MAX_ELEMENTS_PER_TEMPLATE) {
    context.addIssue({
      code: "custom",
      path: ["levels"],
      message: `Una plantilla admite como mucho ${MAX_ELEMENTS_PER_TEMPLATE} elementos`
    });
  }
  const seen = /* @__PURE__ */ new Set();
  for (const level of value.levels) {
    if (level.id) {
      if (seen.has(level.id)) {
        context.addIssue({ code: "custom", path: ["levels"], message: "Nivel repetido" });
      }
      seen.add(level.id);
    }
    for (const element of level.elements) {
      if (element.id) {
        if (seen.has(element.id)) {
          context.addIssue({ code: "custom", path: ["levels"], message: "Elemento repetido" });
        }
        seen.add(element.id);
      }
    }
  }
});
var evaluateSkillsCommandSchema = z.object({
  ...scopeShape,
  clientRequestId: z.guid(),
  templateId: z.guid(),
  athleteIds: z.array(z.guid()).min(1).max(MAX_EVALUATION_ATHLETES),
  elementIds: z.array(z.guid()).min(1).max(MAX_EVALUATION_ELEMENTS),
  status: z.enum(ELEMENT_STATUSES),
  achievedOn: calendarDateSchema.nullable().optional()
}).strict().superRefine((value, context) => {
  if (new Set(value.athleteIds).size !== value.athleteIds.length) {
    context.addIssue({ code: "custom", path: ["athleteIds"], message: "Gimnasta repetida" });
  }
  if (new Set(value.elementIds).size !== value.elementIds.length) {
    context.addIssue({ code: "custom", path: ["elementIds"], message: "Elemento repetido" });
  }
  if (value.athleteIds.length * value.elementIds.length > MAX_EVALUATION_CELLS) {
    context.addIssue({
      code: "custom",
      path: ["elementIds"],
      message: `Como mucho ${MAX_EVALUATION_CELLS} marcas por envío`
    });
  }
  if (value.status !== "achieved" && value.achievedOn) {
    context.addIssue({
      code: "custom",
      path: ["achievedOn"],
      message: "La fecha solo se indica al marcar «Conseguido»"
    });
  }
});
var passLevelCommandSchema = z.object({
  ...scopeShape,
  clientRequestId: z.guid(),
  templateId: z.guid(),
  levelId: z.guid(),
  passedOn: calendarDateSchema.nullable().optional()
}).strict();
function statusOf(progress, elementId) {
  return progress.get(elementId) ?? "not_started";
}
function computeLevelCompletion(level, progress) {
  let required = 0;
  let achievedRequired = 0;
  let inProgressRequired = 0;
  let achievedOptional = 0;
  for (const element of level.elements) {
    const status = statusOf(progress, element.id);
    if (element.required) {
      required += 1;
      if (status === "achieved") achievedRequired += 1;
      else if (status === "in_progress") inProgressRequired += 1;
    } else if (status === "achieved") {
      achievedOptional += 1;
    }
  }
  return {
    levelId: level.id,
    position: level.position,
    totalElements: level.elements.length,
    requiredElements: required,
    achievedRequired,
    inProgressRequired,
    achievedOptional,
    percent: required === 0 ? 0 : Math.round(achievedRequired * 100 / required),
    complete: required > 0 && achievedRequired === required
  };
}
function computeTrackState(input) {
  const ordered = [...input.levels].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const passed = new Set(input.passedLevelIds);
  const completions = ordered.map((level) => computeLevelCompletion(level, input.progress));
  const current = ordered.find((level) => !passed.has(level.id)) ?? null;
  const currentCompletion = current ? completions.find((entry) => entry.levelId === current.id) ?? null : null;
  const passedCount = ordered.filter((level) => passed.has(level.id)).length;
  const total = ordered.length;
  const overall = total === 0 ? 0 : Math.round((passedCount + (currentCompletion ? currentCompletion.percent / 100 : 0)) * 100 / total);
  return {
    levels: completions,
    passedLevelIds: ordered.filter((level) => passed.has(level.id)).map((level) => level.id),
    currentLevelId: current?.id ?? null,
    finished: total > 0 && current === null,
    readyToPass: Boolean(currentCompletion?.complete),
    overallPercent: Math.min(100, overall)
  };
}
function summarizeByApparatus(elements, progress) {
  const groups = /* @__PURE__ */ new Map();
  for (const element of elements) {
    const key = element.apparatus ?? "";
    const entry = groups.get(key) ?? { apparatus: element.apparatus, total: 0, achieved: 0, inProgress: 0, percent: 0 };
    entry.total += 1;
    const status = statusOf(progress, element.id);
    if (status === "achieved") entry.achieved += 1;
    else if (status === "in_progress") entry.inProgress += 1;
    groups.set(key, entry);
  }
  const order = new Map(SKILL_APPARATUS.map((apparatus, index) => [apparatus, index + 1]));
  return [...groups.values()].map((entry) => ({ ...entry, percent: entry.total === 0 ? 0 : Math.round(entry.achieved * 100 / entry.total) })).sort((a, b) => (order.get(a.apparatus ?? "") ?? 0) - (order.get(b.apparatus ?? "") ?? 0));
}
var EMPTY_PROGRESS = {
  status: "not_started",
  achievedOn: null,
  evaluatedByName: null,
  evaluatedAt: null
};
function buildTemplateProgress(input) {
  const statuses = new Map(
    [...input.progress.entries()].map(([id3, entry]) => [id3, entry.status])
  );
  const passByLevel = new Map(input.passes.map((pass) => [pass.levelId, pass]));
  const track = computeTrackState({
    levels: input.levels.map((level) => ({
      id: level.id,
      position: level.position,
      elements: level.elements.map((element) => ({ id: element.id, required: element.required }))
    })),
    progress: statuses,
    passedLevelIds: input.passes.map((pass) => pass.levelId)
  });
  const completionByLevel = new Map(track.levels.map((entry) => [entry.levelId, entry]));
  const levels = input.levels.map((level) => ({
    id: level.id,
    position: level.position,
    name: level.name,
    description: level.description,
    elements: level.elements.map((element) => ({
      ...element,
      state: input.progress.get(element.id) ?? EMPTY_PROGRESS
    })),
    completion: completionByLevel.get(level.id),
    passed: passByLevel.get(level.id) ?? null,
    current: level.id === track.currentLevelId
  }));
  return {
    template: input.template,
    levels,
    currentLevelId: track.currentLevelId,
    finished: track.finished,
    readyToPass: track.readyToPass,
    overallPercent: track.overallPercent,
    apparatus: summarizeByApparatus(
      input.levels.flatMap(
        (level) => level.elements.map((element) => ({ id: element.id, apparatus: element.apparatus }))
      ),
      statuses
    )
  };
}

// src/modules/skill-levels/domain/starter-templates.ts
var e = (apparatus, name, required = true) => ({
  name,
  apparatus,
  required
});
var STARTER_TEMPLATES = [
  {
    key: "gaf_progresion_general",
    discipline: "artistic_female",
    name: "GAF · Progresión general",
    description: `Cuatro niveles de iniciación a la artística femenina por aparato. ${STARTER_TEMPLATE_NOTICE}`,
    levels: [
      {
        name: "Iniciación",
        description: "Posiciones básicas, volteretas y primeros desplazamientos.",
        elements: [
          e(null, "Posición hueca y posición arqueada (10 s)"),
          e(null, "Puente desde tumbada", false),
          e("floor", "Voltereta adelante"),
          e("floor", "Voltereta atrás en plano inclinado"),
          e("floor", "Equilibrio sobre un pie (3 s)"),
          e("beam", "Caminar adelante sobre barra baja con buena postura"),
          e("beam", "Bajada con salto desde la barra baja"),
          e("vault", "Carrera y salto a colchón apilado"),
          e("uneven_bars", "Suspensión en barra baja (10 s)")
        ]
      },
      {
        name: "Nivel 1",
        description: "Rueda lateral, primeras combinaciones y apoyos invertidos.",
        elements: [
          e(null, "Spagat o split (flexibilidad)", false),
          e("floor", "Rueda lateral"),
          e("floor", "Vertical con ayuda"),
          e("floor", "Voltereta atrás"),
          e("beam", "Giro sobre las dos piernas en barra baja"),
          e("beam", "Salto de ángulo en barra baja", false),
          e("vault", "Salto de rana sobre plinto bajo"),
          e("uneven_bars", "Balanceo en suspensión"),
          e("uneven_bars", "Subida a apoyo en barra baja")
        ]
      },
      {
        name: "Nivel 2",
        description: "Elementos con fase aérea y primeras series cortas.",
        elements: [
          e("floor", "Rondada"),
          e("floor", "Vertical y voltereta"),
          e("floor", "Serie corta: rueda, voltereta y salto"),
          e("beam", "Rueda lateral en barra baja", false),
          e("beam", "Serie corta en barra media"),
          e("vault", "Salto de rana con carrera y trampolín"),
          e("uneven_bars", "Vuelta atrás a apoyo"),
          e("uneven_bars", "Salida con balanceo")
        ]
      },
      {
        name: "Nivel 3",
        description: "Series completas con control en cada aparato.",
        elements: [
          e("floor", "Rondada y flic-flac con ayuda"),
          e("floor", "Serie completa de suelo"),
          e("beam", "Serie completa de barra con salida"),
          e("vault", "Salto con fase aérea controlada"),
          e("uneven_bars", "Serie corta de paralelas con salida")
        ]
      }
    ]
  },
  {
    key: "gam_progresion_general",
    discipline: "artistic_male",
    name: "GAM · Progresión general",
    description: `Cuatro niveles de iniciación a la artística masculina por aparato. ${STARTER_TEMPLATE_NOTICE}`,
    levels: [
      {
        name: "Iniciación",
        description: "Fuerza básica, posiciones y volteretas.",
        elements: [
          e(null, "Posición hueca y posición arqueada (10 s)"),
          e(null, "Fondos y flexiones con buena técnica", false),
          e("floor", "Voltereta adelante"),
          e("floor", "Voltereta atrás en plano inclinado"),
          e("floor", "Equilibrio sobre un pie (3 s)"),
          e("rings", "Suspensión en anillas bajas (10 s)"),
          e("high_bar", "Suspensión en barra fija (10 s)"),
          e("parallel_bars", "Apoyo en paralelas bajas (5 s)"),
          e("vault", "Carrera y salto a colchón apilado")
        ]
      },
      {
        name: "Nivel 1",
        description: "Rueda lateral, apoyos y balanceos.",
        elements: [
          e("floor", "Rueda lateral"),
          e("floor", "Vertical con ayuda"),
          e("floor", "Voltereta atrás"),
          e("pommel_horse", "Apoyo y desplazamiento en potro de entrenamiento", false),
          e("rings", "Balanceo en suspensión"),
          e("parallel_bars", "Balanceo en apoyo"),
          e("high_bar", "Subida a apoyo en barra baja"),
          e("vault", "Salto de rana sobre plinto bajo")
        ]
      },
      {
        name: "Nivel 2",
        description: "Elementos con fase aérea y primeras series cortas.",
        elements: [
          e("floor", "Rondada"),
          e("floor", "Vertical y voltereta"),
          e("floor", "Serie corta de suelo"),
          e("rings", "Subida a apoyo con ayuda"),
          e("parallel_bars", "Serie corta con salida"),
          e("high_bar", "Vuelta atrás a apoyo"),
          e("vault", "Salto con carrera y trampolín")
        ]
      },
      {
        name: "Nivel 3",
        description: "Series completas con control en cada aparato.",
        elements: [
          e("floor", "Serie completa de suelo"),
          e("rings", "Serie corta de anillas con salida"),
          e("parallel_bars", "Serie completa de paralelas"),
          e("high_bar", "Serie corta de barra fija con salida"),
          e("vault", "Salto con fase aérea controlada")
        ]
      }
    ]
  },
  {
    key: "gr_progresion_general",
    discipline: "rhythmic",
    name: "GR · Progresión general",
    description: `Cuatro niveles de iniciación a la rítmica con los cinco aparatos. ${STARTER_TEMPLATE_NOTICE}`,
    levels: [
      {
        name: "Iniciación",
        description: "Cuerpo, flexibilidad, coordinación y manejo básico.",
        elements: [
          e("body", "Posiciones básicas de pies y brazos"),
          e("body", "Equilibrio sobre un pie (3 s)"),
          e("body", "Saltos básicos: salto de gato y salto en tijera"),
          e(null, "Spagat o split (flexibilidad)", false),
          e("rope", "Saltos sencillos con cuerda"),
          e("hoop", "Balanceos y rotaciones del aro con una mano"),
          e("ball", "Botes y rodamientos de pelota"),
          e("clubs", "Molinos y balanceos de mazas", false),
          e("ribbon", "Serpentinas y espirales de cinta", false)
        ]
      },
      {
        name: "Nivel 1",
        description: "Combinaciones sencillas con cada aparato.",
        elements: [
          e("body", "Giro sobre un pie en relevé"),
          e("body", "Equilibrio con pierna libre adelante"),
          e("rope", "Saltos con cuerda: de pie junto y alternos"),
          e("hoop", "Lanzamiento y recogida del aro"),
          e("ball", "Lanzamiento y recogida de la pelota"),
          e("clubs", "Circunducciones simétricas de mazas"),
          e("ribbon", "Serpentinas y espirales continuas")
        ]
      },
      {
        name: "Nivel 2",
        description: "Elementos corporales con aparato y coreografías cortas.",
        elements: [
          e("body", "Giro con pierna libre elevada"),
          e("body", "Salto con cambio de piernas"),
          e("rope", "Lanzamiento de cuerda con recogida controlada"),
          e("hoop", "Pasaje del aro por el cuerpo"),
          e("ball", "Rodamientos de pelota por el cuerpo"),
          e("ribbon", "Boomerang de cinta", false),
          e(null, "Coreografía corta con un aparato")
        ]
      },
      {
        name: "Nivel 3",
        description: "Ejercicios completos con música.",
        elements: [
          e(null, "Ejercicio completo con música y un aparato"),
          e("rope", "Serie de cuerda con elementos corporales"),
          e("hoop", "Serie de aro con elementos corporales"),
          e("ball", "Serie de pelota con elementos corporales"),
          e("clubs", "Serie de mazas con elementos corporales", false),
          e("ribbon", "Serie de cinta con elementos corporales", false)
        ]
      }
    ]
  }
];

// src/modules/demo/demo-fixtures.ts
var DEMO_TIMEZONE = "Europe/Madrid";
var DEMO_ORGANIZATION_NAME = "Club Demo Cinta Azul";
var id = (n) => `de000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
var DEMO_ORGANIZATION_ID = id(1);
var DEMO_ACTOR_ID = id(22);
var MEMBER_ID = id(21);
var LOCATION = { centro: id(2), norte: id(3) };
var LOCATION_NAME = { centro: "Sede Centro", norte: "Sede Norte" };
var PROGRAM = { artistica: id(11), ritmica: id(12) };
function tzOffsetMinutes(at, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).formatToParts(at);
  const read2 = (type) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const asUtc = Date.UTC(read2("year"), read2("month") - 1, read2("day"), read2("hour"), read2("minute"), read2("second"));
  return (asUtc - at.getTime()) / 6e4;
}
function demoLocalDate(now) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: DEMO_TIMEZONE }).format(now);
}
function addDays(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
function localToIso(date, time) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offset = tzOffsetMinutes(new Date(guess), DEMO_TIMEZONE);
  return new Date(guess - offset * 6e4).toISOString().replace(".000Z", "Z");
}
var range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
var CLASSES = [
  { n: 1, name: "Iniciación artística", place: "centro", program: "artistica", capacity: 14, slots: [[1, "17:00", "18:30"], [3, "17:00", "18:30"]], roster: range(0, 9) },
  { n: 2, name: "Base 3 artística", place: "centro", program: "artistica", capacity: 12, slots: [[2, "17:30", "19:00"], [4, "17:30", "19:00"]], roster: range(4, 15) },
  { n: 3, name: "Tecnificación competición", place: "centro", program: "artistica", capacity: 12, slots: [[1, "18:30", "20:30"], [3, "18:30", "20:30"], [5, "18:00", "20:00"], [7, "10:00", "12:00"]], roster: range(10, 19) },
  { n: 4, name: "Rítmica iniciación", place: "norte", program: "ritmica", capacity: 14, slots: [[2, "17:00", "18:00"], [4, "17:00", "18:00"]], roster: range(12, 21) },
  { n: 5, name: "Rítmica base", place: "norte", program: "ritmica", capacity: 12, slots: [[1, "18:00", "19:30"], [3, "18:00", "19:30"]], roster: [...range(16, 23), 0, 1] },
  { n: 6, name: "Rítmica conjunto", place: "norte", program: "ritmica", capacity: 12, slots: [[5, "17:30", "19:30"], [6, "10:00", "12:00"]], roster: [...range(18, 23), ...range(6, 9)] },
  { n: 7, name: "Baby gym", place: "centro", program: "artistica", capacity: 12, slots: [[6, "10:00", "11:00"]], roster: range(0, 7) }
];
var SCOPE_LOCATIONS = [
  { id: LOCATION.centro, name: LOCATION_NAME.centro, timezone: DEMO_TIMEZONE },
  { id: LOCATION.norte, name: LOCATION_NAME.norte, timezone: DEMO_TIMEZONE }
];

// src/modules/demo/demo-club.ts
var id2 = (n) => `dec10000-0000-4000-8000-${String(n).padStart(12, "0")}`;
var DEMO_SITE = { id: id2(1), name: "Sede Centro", timezone: DEMO_TIMEZONE };
var COACH = {
  ana: { staffProfileId: id2(11), name: "Ana" },
  marta: { staffProfileId: id2(12), name: "Marta" }
};
var weekdayOf = (date) => (/* @__PURE__ */ new Date(`${date}T12:00:00Z`)).getUTCDay() || 7;
function demoDay(now = /* @__PURE__ */ new Date()) {
  const today2 = demoLocalDate(now);
  return addDays(today2, Math.min(0, 5 - weekdayOf(today2)));
}
var demoClock = (now = /* @__PURE__ */ new Date()) => new Date(localToIso(demoDay(now), "17:20"));
var dayBefore = (date) => addDays(date, weekdayOf(date) === 1 ? -3 : -1);
var every = (days, from, to) => days.map((day) => [day, from, to]);
var GROUPS = [
  {
    n: 1,
    name: "Baby gym",
    room: "Pista 2",
    coach: "ana",
    fee: 3500,
    size: 7,
    age: 4,
    slots: every([1, 3, 5], "16:00", "17:00")
  },
  {
    n: 2,
    name: "Iniciación",
    room: "Pista 2",
    coach: "ana",
    fee: 4200,
    size: 9,
    age: 6,
    slots: every([2, 4], "16:00", "17:00")
  },
  {
    n: 3,
    name: "Base 3",
    room: "Pista 1",
    coach: "marta",
    fee: 5500,
    size: 12,
    age: 8,
    slots: every([1, 3, 5], "17:00", "18:30")
  },
  {
    n: 4,
    name: "Base 5",
    room: "Pista 1",
    coach: "marta",
    fee: 5800,
    size: 10,
    age: 10,
    slots: every([2, 4], "17:00", "18:30")
  },
  {
    n: 5,
    name: "Rítmica",
    room: "Pista 2",
    coach: "ana",
    fee: 5e3,
    size: 9,
    age: 9,
    slots: every([1, 3], "17:30", "19:00")
  },
  {
    n: 6,
    name: "Conjunto",
    room: "Pista 2",
    coach: "ana",
    fee: 6500,
    size: 6,
    age: 12,
    slots: every([2, 4, 5], "17:30", "19:30")
  },
  {
    n: 7,
    name: "Nivel 7",
    room: "Pista 1",
    coach: "marta",
    fee: 7200,
    size: 8,
    age: 13,
    slots: every([1, 2, 3, 4, 5], "18:30", "20:30")
  }
];
var groupId = (n) => id2(100 + n);
var LOOKS = resolveLeotards(GROUPS.map(({ n }) => ({ id: groupId(n) })));
var lookOf = (n) => LOOKS.get(groupId(n));
var FIRST = [
  "Lucía",
  "Martina",
  "Vera",
  "Noa",
  "Irene",
  "Carla",
  "Alba",
  "Sofía",
  "Paula",
  "Emma",
  "Julia",
  "Marta",
  "Aitana",
  "Nora",
  "Elena",
  "Claudia",
  "Valeria",
  "Lola",
  "Inés",
  "Mía",
  "Triana",
  "Abril",
  "Daniela",
  "Candela",
  "Olivia",
  "Leire",
  "Gala",
  "Chloe",
  "Ariadna",
  "Jimena",
  "Laia",
  "Adriana",
  "Rocío",
  "Bruna",
  "Celia",
  "Ainhoa"
];
var SURNAMES = [
  "Ejemplo",
  "Muestra",
  "Prueba",
  "Ensayo",
  "Boceto",
  "Maqueta",
  "Modelo",
  "Esbozo",
  "Borrador",
  "Simulacro",
  "Tanteo"
];
var ADULTS = ["Laura", "Carmen", "Raquel", "Sergio", "Elisa", "Pablo", "Nuria", "Beatriz", "Javier", "Silvia"];
var SISTERS = { big: 17, small: 8 };
var GYMNASTS = GROUPS.flatMap((group) => Array.from({ length: group.size }, () => group)).map(
  (group, i) => {
    const small = i === SISTERS.small;
    const familyName = i === SISTERS.big || small ? "Ejemplo" : SURNAMES[(i * 4 + Math.floor(i / FIRST.length)) % SURNAMES.length];
    const givenName = FIRST[i % FIRST.length];
    const year = Number(demoLocalDate(/* @__PURE__ */ new Date()).slice(0, 4)) - group.age - i % 2;
    return {
      i,
      athleteId: id2(1e3 + i),
      givenName,
      familyName,
      name: `${givenName} ${familyName}`,
      group,
      familyId: id2(3e3 + (small ? SISTERS.big : i)),
      adult: `${ADULTS[(small ? SISTERS.big : i) % ADULTS.length]} ${familyName}`,
      born: `${year}-${String(i % 12 + 1).padStart(2, "0")}-${String(i * 7 % 27 + 1).padStart(2, "0")}`
    };
  }
);
var inGroup = (n) => GYMNASTS.filter(({ group }) => group.n === n).sort((a, b) => a.name.localeCompare(b.name, "es"));
var enrollmentId = ({ i }) => id2(5e3 + i);
var LESSONS = /* @__PURE__ */ new Map();
function lessonsOf(date) {
  const known2 = LESSONS.get(date);
  if (known2) return known2;
  const lessons = GROUPS.flatMap(
    (group) => group.slots.filter(([weekday]) => weekday === weekdayOf(date)).map(([, from, to]) => ({
      id: id2(1e6 + Math.round(Date.parse(date) / 864e5) * 10 + group.n),
      group,
      date,
      startsAt: localToIso(date, from),
      endsAt: localToIso(date, to)
    }))
  ).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  LESSONS.set(date, lessons);
  return lessons;
}
function markOf(gymnast, lesson) {
  const key = (gymnast.i * 7 + lesson.group.n * 3 + Number(lesson.date.slice(8))) % 13;
  return key === 0 ? "absent" : key === 1 ? "excused" : key === 2 ? "late" : "present";
}
function toClass(lesson, day, taken) {
  const { group } = lesson;
  return {
    id: lesson.id,
    today: lesson.date === day,
    cancelled: false,
    name: group.name,
    look: lookOf(group.n),
    startsAt: lesson.startsAt,
    endsAt: lesson.endsAt,
    timezone: DEMO_TIMEZONE,
    locationId: DEMO_SITE.id,
    place: group.room,
    coachNames: [COACH[group.coach].name],
    gymnasts: inGroup(group.n).map((gymnast, at) => ({
      id: enrollmentId(gymnast),
      athleteId: gymnast.athleteId,
      name: gymnast.name,
      trial: group.n === 3 && at === 4,
      mark: taken ? markOf(gymnast, lesson) : null,
      recordedAt: taken ? lesson.startsAt : null
    }))
  };
}
var forgotten = (day) => lessonsOf(dayBefore(day)).at(-1);
function demoClubDay(now = /* @__PURE__ */ new Date()) {
  const day = demoDay(now);
  const clock = demoClock(now).toISOString();
  return [
    toClass(forgotten(day), day, false),
    ...lessonsOf(day).map((lesson) => toClass(lesson, day, Date.parse(lesson.endsAt) <= Date.parse(clock)))
  ];
}
function demoClubPending(now = /* @__PURE__ */ new Date()) {
  const { totals } = demoClubFees(now).pending;
  return {
    requests: 1,
    request: { name: "Vega", birthYear: Number(demoDay(now).slice(0, 4)) - 7, askedBy: "Teresa Muestra" },
    missingLists: 1,
    missingListId: forgotten(demoDay(now)).id,
    owed: totals.map((line) => ({ currency: line.currency, families: line.overdueFamilies, cents: line.overdueCents }))
  };
}
function demoClubWeek(from, now = /* @__PURE__ */ new Date()) {
  const clock = demoClock(now).getTime();
  const missed = forgotten(demoDay(now)).id;
  return Array.from({ length: 7 }, (_, index) => addDays(from, index)).flatMap(
    (date) => lessonsOf(date).map(({ id: lessonId, group, startsAt, endsAt }) => ({
      id: lessonId,
      classTemplateId: id2(200 + group.n),
      name: group.name,
      look: lookOf(group.n),
      cancelled: false,
      startsAt,
      endsAt,
      timezone: DEMO_TIMEZONE,
      locationId: DEMO_SITE.id,
      locationName: DEMO_SITE.name,
      coachNames: [COACH[group.coach].name],
      gymnasts: group.size,
      recorded: Date.parse(endsAt) <= clock && lessonId !== missed ? group.size : 0,
      slots: group.slots.length,
      weekly: true
    }))
  );
}
var OWES = /* @__PURE__ */ new Map([
  [SISTERS.big, true],
  [SISTERS.small, true],
  [40, true],
  [4, false],
  [34, false],
  [50, false],
  [55, false]
]);
function demoClubFees(now = /* @__PURE__ */ new Date(), { groupId: only } = {}) {
  const day = demoDay(now);
  const month = `${day.slice(0, 7)}-01`;
  const charge = (gymnast) => {
    const overdue = OWES.get(gymnast.i);
    return {
      chargeId: id2(7e3 + gymnast.i),
      invoiceReference: `CE-${month.slice(0, 7)}-${String(gymnast.i + 1).padStart(3, "0")}`,
      athleteId: gymnast.athleteId,
      athleteName: gymnast.name,
      groupIds: [groupId(gymnast.group.n)],
      locationId: DEMO_SITE.id,
      servicePeriodStart: month,
      dueAt: localToIso(addDays(day, overdue ? -12 : 5), "23:59"),
      overdue,
      totalCents: gymnast.group.fee,
      paidCents: 0,
      outstandingCents: gymnast.group.fee
    };
  };
  const families = /* @__PURE__ */ new Map();
  for (const gymnast of GYMNASTS.filter(({ i }) => OWES.has(i))) {
    const mine = charge(gymnast);
    const known2 = families.get(gymnast.familyId);
    families.set(gymnast.familyId, {
      familyId: gymnast.familyId,
      payerName: gymnast.adult,
      athleteNames: [...known2?.athleteNames ?? [], gymnast.name],
      currency: "EUR",
      outstandingCents: (known2?.outstandingCents ?? 0) + mine.outstandingCents,
      overdueCents: (known2?.overdueCents ?? 0) + (mine.overdue ? mine.outstandingCents : 0),
      paidCents: 0,
      oldestDueAt: mine.dueAt,
      charges: [...known2?.charges ?? [], mine]
    });
  }
  const all = [...families.values()].sort((a, b) => a.oldestDueAt.localeCompare(b.oldestDueAt));
  const shown = only ? all.filter(({ charges }) => charges.some(({ groupIds }) => groupIds.includes(only))) : all;
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  const pending = {
    items: shown,
    totals: [
      {
        currency: "EUR",
        families: all.length,
        overdueFamilies: all.filter(({ overdueCents }) => overdueCents > 0).length,
        outstandingCents: sum(all.map(({ outstandingCents }) => outstandingCents)),
        overdueCents: sum(all.map(({ overdueCents }) => overdueCents))
      }
    ],
    total: shown.length,
    page: 1,
    pageSize: 100
  };
  const havePaid = GYMNASTS.filter(({ i, group }) => !OWES.has(i) && (!only || groupId(group.n) === only));
  const paid = {
    items: havePaid.map((gymnast) => ({
      familyId: gymnast.familyId,
      payerName: gymnast.adult,
      athletes: [{ athleteId: gymnast.athleteId, name: gymnast.name, groupIds: [groupId(gymnast.group.n)] }],
      currency: "EUR",
      paidCents: gymnast.group.fee,
      lastPaidAt: localToIso(addDays(day, -(gymnast.i % 6) - 1), "18:10")
    })),
    total: havePaid.length,
    page: 1,
    pageSize: 100
  };
  const left = pending.totals[0].outstandingCents;
  const billed = sum(GYMNASTS.map(({ group }) => group.fee));
  const monthFees = {
    month,
    ahead: null,
    totals: [{ currency: "EUR", billedCents: billed, collectedCents: billed - left }],
    groups: GROUPS.map((group) => {
      const owing = inGroup(group.n).filter(({ i }) => OWES.has(i)).length;
      return {
        groupId: groupId(group.n),
        currency: "EUR",
        outstandingCents: owing * group.fee,
        charges: group.size,
        paid: group.size - owing
      };
    })
  };
  return {
    pending,
    paid,
    month: monthFees,
    groups: GROUPS.map(({ n, name }) => ({ groupId: groupId(n), name, look: lookOf(n) })),
    reminders: {
      more: false,
      of: Object.fromEntries(
        all.flatMap(
          ({ charges }) => charges.map(({ chargeId, overdue }) => [chargeId, { can: overdue, why: null, last: null }])
        )
      )
    }
  };
}
var lastLessons = (gymnast, now) => {
  const day = demoDay(now);
  return Array.from({ length: 40 }, (_, back) => addDays(day, -back - 1)).flatMap((date) => lessonsOf(date).filter(({ group }) => group.n === gymnast.group.n)).slice(0, 8);
};
var listItem = (gymnast, now) => ({
  athleteId: gymnast.athleteId,
  name: gymnast.name,
  givenName: gymnast.givenName,
  familyName: gymnast.familyName,
  dateOfBirth: gymnast.born,
  isActive: true,
  groups: [
    {
      groupId: groupId(gymnast.group.n),
      name: gymnast.group.name,
      locationId: DEMO_SITE.id,
      status: "active",
      leotard: { color: null, cut: null }
    }
  ],
  adults: gymnast.adult,
  overdue: OWES.get(gymnast.i) ? [{ currency: "EUR", cents: gymnast.group.fee }] : null,
  classCount: 1,
  recentAttendance: lastLessons(gymnast, now).map((lesson) => ({
    startsAt: lesson.startsAt,
    status: markOf(gymnast, lesson)
  }))
});
var plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
var matches = (text, q) => plain(q).split(/\s+/).filter(Boolean).every((word) => plain(text).includes(word));
function demoAthleteList(filters = {}, now = /* @__PURE__ */ new Date()) {
  const found = filters.archived ? [] : GYMNASTS.filter(
    ({ name, adult, group }) => (!filters.groupId || filters.groupId === groupId(group.n)) && (!filters.q || matches(`${name} ${adult}`, filters.q))
  ).sort((a, b) => a.name.localeCompare(b.name, "es"));
  return {
    items: found.map((gymnast) => listItem(gymnast, now)),
    total: found.length,
    page: 1,
    pageSize: 100,
    groups: GROUPS.map((group) => ({
      groupId: groupId(group.n),
      name: group.name,
      locationId: DEMO_SITE.id,
      memberCount: group.size,
      leotard: { color: null, cut: null },
      look: lookOf(group.n)
    })),
    withoutGroup: 0
  };
}
var PROGRAMME = STARTER_TEMPLATES[0];
var TEMPLATE = {
  id: id2(60),
  name: "Programa del club",
  discipline: PROGRAMME.discipline,
  description: null,
  archived: false
};
var LEVELS = PROGRAMME.levels.map((level, position) => ({
  id: id2(61 + position),
  position: position + 1,
  name: level.name,
  description: null,
  elements: level.elements.map((element, at) => ({
    id: id2(6e3 + position * 100 + at),
    name: element.name,
    apparatus: element.apparatus,
    description: null,
    required: element.required ?? true
  }))
}));
function progressOf(gymnast, now) {
  const at = Math.min(Math.floor(gymnast.group.n / 2), LEVELS.length - 1);
  const entry = (status) => ({
    status,
    achievedOn: null,
    evaluatedByName: null,
    evaluatedAt: null
  });
  const progress = /* @__PURE__ */ new Map();
  LEVELS.forEach(
    (level, position) => level.elements.forEach((element, index) => {
      if (position < at) progress.set(element.id, entry("achieved"));
      else if (position === at && (index + gymnast.i) % 5 < 3) progress.set(element.id, entry("achieved"));
      else if (position === at && (index + gymnast.i) % 5 === 3) progress.set(element.id, entry("in_progress"));
    })
  );
  const passes = LEVELS.slice(0, at).map((level, position) => ({
    id: id2(8e3 + gymnast.i * 10 + position),
    levelId: level.id,
    levelName: level.name,
    levelPosition: level.position,
    passedOn: addDays(demoDay(now), -40 * (at - position)),
    passedByName: null
  }));
  return buildTemplateProgress({ template: TEMPLATE, levels: LEVELS, progress, passes });
}
var find = (athleteId) => GYMNASTS.find((gymnast) => gymnast.athleteId === athleteId);
function demoRecord(gymnast, now) {
  const { group } = gymnast;
  const lessons = lastLessons(gymnast, now);
  const track = progressOf(gymnast, now);
  const fees = demoClubFees(now).pending.items.filter(({ familyId }) => familyId === gymnast.familyId);
  const marks = lessons.map((lesson) => markOf(gymnast, lesson));
  const count = (mark) => marks.filter((value) => value === mark).length;
  return {
    athlete: {
      athleteId: gymnast.athleteId,
      name: gymnast.name,
      givenName: gymnast.givenName,
      familyName: gymnast.familyName,
      isActive: true,
      dateOfBirth: gymnast.born
    },
    groups: [
      {
        membershipId: id2(4e3 + gymnast.i),
        groupId: groupId(group.n),
        name: group.name,
        locationId: DEMO_SITE.id,
        status: "active",
        startsOn: `${Number(demoDay(now).slice(0, 4)) - 1}-09-15`,
        leotard: { color: null, cut: null },
        look: lookOf(group.n)
      }
    ],
    classes: [
      {
        enrollmentId: enrollmentId(gymnast),
        classTemplateId: id2(200 + group.n),
        name: group.name,
        locationId: DEMO_SITE.id,
        status: "active",
        startsOn: `${Number(demoDay(now).slice(0, 4)) - 1}-09-15`,
        schedule: group.slots.map(([weekday, startsAt, endsAt]) => ({ weekday, startsAt, endsAt })),
        fee: { name: group.name, amountCents: group.fee, currency: "EUR" }
      }
    ],
    attendance: {
      days: 90,
      counts: { present: count("present"), absent: count("absent"), excused: count("excused"), late: count("late") },
      recent: lessons.map((lesson, index) => ({
        sessionId: lesson.id,
        className: group.name,
        startsAt: lesson.startsAt,
        status: marks[index]
      }))
    },
    family: [
      {
        familyId: gymnast.familyId,
        guardians: [
          {
            guardianId: id2(3500 + gymnast.i),
            name: gymnast.adult,
            relationship: "parent",
            isPayer: true,
            email: null,
            phone: null
          }
        ]
      }
    ],
    fees: { items: fees, totals: [] },
    levels: [
      {
        templateId: TEMPLATE.id,
        name: TEMPLATE.name,
        discipline: TEMPLATE.discipline,
        currentLevel: track.levels.find(({ id: level }) => level === track.currentLevelId)?.name ?? null,
        overallPercent: track.overallPercent,
        readyToPass: track.readyToPass,
        finished: track.finished
      }
    ]
  };
}
var demoSkills = (gymnast, now) => ({
  athlete: { id: gymnast.athleteId, name: gymnast.name, archived: false },
  canWrite: true,
  readOnly: false,
  templates: [progressOf(gymnast, now)],
  availableTemplates: []
});
var demoProgress = (gymnast, now) => ({
  athlete: { id: gymnast.athleteId, name: gymnast.name, archived: false },
  objectives: [],
  observations: [
    {
      id: id2(9e3 + gymnast.i),
      body: "Muy bien en suelo. El próximo día, repasar la entrada en barra.",
      visibility: "team",
      observedOn: dayBefore(demoDay(now)),
      sessionId: null,
      objectiveId: null,
      authorName: COACH[gymnast.group.coach].name,
      createdAt: demoClock(now).toISOString(),
      updatedAt: demoClock(now).toISOString(),
      revision: 1,
      canEdit: false
    }
  ],
  moreObjectives: false,
  moreObservations: false,
  canWrite: true
});
function demoSearch(q) {
  const people = GYMNASTS.filter(({ name }) => matches(name, q)).slice(0, 6);
  const adults = GYMNASTS.filter(({ adult }) => matches(adult, q)).slice(0, 4);
  return [
    ...people.map((gymnast) => ({
      type: "athlete",
      id: gymnast.athleteId,
      title: gymnast.name,
      detail: gymnast.group.name,
      look: lookOf(gymnast.group.n)
    })),
    ...adults.map((gymnast) => ({
      type: "guardian",
      id: id2(3500 + gymnast.i),
      title: gymnast.adult,
      detail: gymnast.name,
      athleteId: gymnast.athleteId
    })),
    ...GROUPS.filter(({ name }) => matches(name, q)).map(({ n, name }) => ({
      type: "group",
      id: groupId(n),
      title: name,
      detail: DEMO_SITE.name,
      look: lookOf(n)
    }))
  ];
}
var DEMO_FAMILY = [SISTERS.big, SISTERS.small].map((i) => GYMNASTS[i].athleteId);
function demoFamilyFeeList(now = /* @__PURE__ */ new Date()) {
  const day = demoDay(now);
  const fee = (gymnast, back) => {
    const month = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 - back, 1)).toISOString().slice(0, 10);
    const open = back === 0;
    return {
      invoiceId: id2(7e3 + back * 100 + gymnast.i),
      reference: `CE-${month.slice(0, 7)}-${String(gymnast.i + 1).padStart(3, "0")}`,
      status: open ? "issued" : "paid",
      currency: "EUR",
      totalCents: gymnast.group.fee,
      paidCents: open ? 0 : gymnast.group.fee,
      refundedCents: 0,
      pendingCents: open ? gymnast.group.fee : 0,
      dueAt: localToIso(open ? addDays(day, -12) : addDays(month, 9), "23:59"),
      periodStart: month,
      periodEnd: addDays(month, 27)
    };
  };
  const sisters = DEMO_FAMILY.map((athleteId) => find(athleteId));
  return {
    organizationId: DEMO_ORGANIZATION_ID,
    organizationName: DEMO_ORGANIZATION_NAME,
    timezone: DEMO_TIMEZONE,
    fees: [0, 1, 2].flatMap((back) => sisters.map((gymnast) => fee(gymnast, back)))
  };
}
var demoFeeOwners = (now = /* @__PURE__ */ new Date()) => Object.fromEntries(
  demoFamilyFeeList(now).fees.map(({ invoiceId }, index) => [invoiceId, [find(DEMO_FAMILY[index % 2]).name]])
);
function demoFamilyHome(athleteId, now = /* @__PURE__ */ new Date()) {
  const gymnast = DEMO_FAMILY.includes(athleteId) ? find(athleteId) : void 0;
  if (!gymnast) return null;
  const day = demoDay(now);
  const { group } = gymnast;
  const mine = ({ group: other }) => other.n === group.n;
  const place = { className: group.name, locationName: DEMO_SITE.name, timezone: DEMO_TIMEZONE };
  const skills = {
    athleteName: gymnast.name,
    academyName: DEMO_ORGANIZATION_NAME,
    templates: [progressOf(gymnast, now)]
  };
  return {
    kids: DEMO_FAMILY.map((kid) => ({ athleteId: kid, name: find(kid).name, academyName: DEMO_ORGANIZATION_NAME })),
    overview: {
      organizationId: DEMO_ORGANIZATION_ID,
      organizationName: DEMO_ORGANIZATION_NAME,
      athlete: { athleteId, displayName: gymnast.name, visibleSince: `${Number(day.slice(0, 4)) - 1}-09-15` },
      classes: [
        {
          enrollmentId: enrollmentId(gymnast),
          classTemplateId: id2(200 + group.n),
          ...place,
          status: "active",
          startsOn: `${Number(day.slice(0, 4)) - 1}-09-15`,
          endsOn: null,
          weekdays: group.slots.map(([isoWeekday, startsAtLocal, endsAtLocal]) => ({
            isoWeekday,
            startsAtLocal,
            endsAtLocal
          }))
        }
      ],
      upcomingSessions: Array.from({ length: 14 }, (_, ahead) => addDays(day, ahead)).flatMap(
        (date) => lessonsOf(date).filter(mine).filter(({ endsAt }) => new Date(endsAt) > demoClock(now)).map(({ id: sessionId, startsAt, endsAt }) => ({
          sessionId,
          ...place,
          startsAt,
          endsAt,
          status: "scheduled"
        }))
      ),
      attendance: lastLessons(gymnast, now).map((lesson) => ({
        recordId: lesson.id,
        sessionId: lesson.id,
        byFamily: false,
        ...place,
        sessionStartsAt: lesson.startsAt,
        status: markOf(gymnast, lesson)
      }))
    },
    groupName: group.name,
    look: lookOf(group.n),
    // The big sister has made hers; the little one has not yet.
    avatar: isGymnastAvatarFlagOn() ? { look: gymnast.i === SISTERS.big ? { ...FIRST_LOOK, hair: "trenzas", glasses: "redondas" } : null, shownToClub: false } : null,
    fees: demoFamilyFeeList(now),
    feeOwners: demoFeeOwners(now),
    notices: [
      {
        id: id2(9900),
        kind: "manual",
        title: "Este viernes, puertas abiertas",
        body: "Las familias pueden entrar a ver la última media hora de cada clase.",
        createdAt: localToIso(dayBefore(day), "19:40"),
        readAt: null
      }
    ],
    skills,
    // It would be sent to nobody.
    canTell: false,
    timezone: DEMO_TIMEZONE,
    missing: []
  };
}
var ok = (data) => ({ ok: true, data });
var read = (pattern, answer) => ({ pathname, searchParams }) => {
  const match = pattern.exec(pathname);
  const data = match ? answer(match, searchParams) : void 0;
  return data === void 0 ? void 0 : ok(data);
};
var ofGymnast = (part, answer) => read(new RegExp(`^/api/v1/owner/athletes/([^/]+)/${part}$`), ([, athleteId]) => {
  const gymnast = find(athleteId);
  return gymnast && answer(gymnast, /* @__PURE__ */ new Date());
});
var demoClubResponders = [
  read(
    /^\/api\/v1\/owner\/athletes$/,
    (_, params) => demoAthleteList({
      q: params.get("q"),
      groupId: params.get("groupId"),
      archived: params.get("status") === "archived"
    })
  ),
  ofGymnast("record", demoRecord),
  ofGymnast("skills", demoSkills),
  ofGymnast("progress", demoProgress),
  read(/^\/api\/v1\/owner\/search$/, (_, params) => ({ items: demoSearch(params.get("q") ?? "") })),
  read(/^\/api\/v1\/owner\/sessions\/([^/]+)\/coaches$/, ([, sessionId]) => {
    const group = GROUPS.find(({ n }) => sessionId.endsWith(String(n)));
    return group && {
      sessionId,
      classTemplateId: id2(200 + group.n),
      locationId: DEMO_SITE.id,
      coaches: [COACH[group.coach]],
      titulars: [COACH[group.coach]],
      substitution: null,
      eligible: Object.values(COACH),
      canWrite: true,
      assignedToViewer: false
    };
  })
];
var DEMO_PRACTICE = /* @__PURE__ */ new Map([
  ["/api/v1/owner/skill-evaluations", ok({ id: id2(1), revision: 1, replayed: false, changed: 1, unchanged: 0 })]
]);

// src/modules/demo/app-demo.ts
var session = () => ({
  clubs: [
    {
      organizationId: DEMO_ORGANIZATION_ID,
      name: DEMO_ORGANIZATION_NAME,
      role: "owner",
      sites: [{ ...DEMO_SITE }],
      wholeClub: true,
      sections: { club: true, fees: true }
    }
  ],
  family: {
    academies: [
      {
        organizationId: DEMO_ORGANIZATION_ID,
        name: DEMO_ORGANIZATION_NAME,
        athletes: DEMO_FAMILY.map((athleteId) => ({ athleteId, name: demoFamilyHome(athleteId).overview.athlete.displayName }))
      }
    ],
    pays: true,
    notices: true
  }
});
var today = (now) => ({
  readAt: demoClock(now).toISOString(),
  timezone: DEMO_TIMEZONE,
  classes: demoClubDay(now),
  pending: demoClubPending(now)
});
function week(now, date) {
  const day = date ?? demoDay(now);
  const from = addDays(day, 1 - ((/* @__PURE__ */ new Date(`${day}T12:00:00Z`)).getUTCDay() || 7));
  return { from, today: demoDay(now), readAt: demoClock(now).toISOString(), classes: demoClubWeek(from, now) };
}
var club = (now) => {
  const { groups, total } = demoAthleteList({}, now);
  return {
    groups: groups.map(({ groupId: groupId2, name, memberCount, look }) => ({ groupId: groupId2, name, memberCount, look })),
    team: ["Ana", "Marta"].map((name) => ({
      key: name,
      name,
      role: "coach",
      you: false,
      groupIds: groups.filter((_, at) => name === "Marta" === [2, 3, 6].includes(at)).map(({ groupId: groupId2 }) => groupId2)
    })),
    plan: { name: "Club", gymnasts: total, limit: null }
  };
};
var family = (now, athleteId) => {
  const home = demoFamilyHome(athleteId, now);
  return home ? { ...home, readAt: demoClock(now).toISOString() } : void 0;
};
var notices = (now) => ({
  readAt: demoClock(now).toISOString(),
  academies: [
    {
      organizationId: DEMO_ORGANIZATION_ID,
      organizationName: DEMO_ORGANIZATION_NAME,
      timezone: DEMO_TIMEZONE,
      notices: demoFamilyHome(DEMO_FAMILY[0], now).notices
    }
  ]
});
function marked(body, now) {
  const { entries = [] } = body ?? {};
  const recordedAt = demoClock(now).toISOString();
  return { results: entries.map(({ enrollmentId: enrollmentId2 }) => ({ enrollmentId: enrollmentId2, outcome: "applied", recordedAt })) };
}
function demoAnswer(method, path, body, now = /* @__PURE__ */ new Date()) {
  const [route, search = ""] = path.split("?");
  const query = Object.fromEntries(search.split("&").filter(Boolean).map((pair) => pair.split("=").map((part) => decodeURIComponent(part.replace(/\+/g, " ")))));
  if (method === "POST") return route === "owner/attendance/sync" ? marked(body, now) : void 0;
  if (route === "app/session") return session();
  if (route === "app/today") return today(now);
  if (route === "app/week") return week(now, query.date);
  if (route === "app/club") return club(now);
  if (route === "owner/athletes") return demoAthleteList({ q: query.q, groupId: query.groupId }, now);
  if (route === "owner/billing/pending-fees") return demoClubFees(now).pending;
  if (route === "app/family") return family(now, query.athleteId ?? DEMO_FAMILY[0]);
  if (route === "app/family/fees") return { readAt: demoClock(now).toISOString(), academies: [demoFamilyFeeList(now)], owners: demoFeeOwners(now) };
  if (route === "app/family/notices") return notices(now);
  if (/^owner\/athletes\/[^/]+\/record$/.test(route)) {
    for (const answer of demoClubResponders) {
      const found = answer({ pathname: `/api/v1/${route}`, searchParams: new URLSearchParams() });
      if (found) return found.data;
    }
  }
  return void 0;
}
export {
  demoAnswer,
  demoClock
};
