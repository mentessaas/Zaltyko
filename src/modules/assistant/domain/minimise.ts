/**
 * What is taken out of a text before it leaves for the provider, and put back
 * afterwards. Pure and deterministic: a phone never depends on a prompt.
 *
 * It recognises shapes, not meanings. Names stay (reading them is the job of
 * the list) and so does anything written in a way nobody expected: that is why
 * the academy accepts first and the screen says what not to write.
 *
 * Every repetition here has a limit, and none can be read in two ways: whoever
 * signs up can paste 12,000 letters chosen to hang a pattern
 * (tests/assistant-domain.test.ts measures it).
 */

/** Characters nobody sees: they hide orders in a text, or turn a link around. */
export const withoutInvisible = (value: string): string =>
  value.replace(/[\p{Cf}\u115F\u1160\u3164\uFFA0]|[\u{E0000}-\u{E007F}]/gu, "");

/** One way of writing digits, spaces and dashes, so «６１２–３４５» is a phone too. Letters stay as they are: «Mª» is not «Ma». */
export function plainText(value: string): string {
  return withoutInvisible(value)
    .normalize("NFC")
    .replace(/[\uFF01-\uFF5E]/gu, (wide) => String.fromCharCode(wide.charCodeAt(0) - 0xfee0))
    .replace(/\p{Nd}/gu, (digit) => asciiDigit(digit.normalize("NFKC")))
    .replace(/[\p{Pd}\u2212]/gu, "-")
    .replace(/[^\S\t\r\n]/gu, " ");
}
/** The ten digits of every script are together and in order. */
function asciiDigit(digit: string): string {
  if (/^[0-9]$/u.test(digit)) return digit;
  const code = digit.codePointAt(0)!;
  let zero = code;
  while (code - zero < 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero -= 1;
  return String((code - zero) % 10);
}

const withoutAccents = (value: string): string => value.normalize("NFD").replace(/\p{M}/gu, "");
export const fold = (value: string): string => withoutAccents(value).toLocaleLowerCase("es");

const EMAIL = /[^\s,;:<>()[\]@]{1,64}@[^\s,;<>()[\]@]{1,190}/gu;
/** «Base 2 612345678»: the 2 is of the group, so a number does not begin there. */
const NOT_A_GROUP = "(?!\\d{1,2} (?:\\d[ ./-]{0,3}){8,9}\\d(?!\\d))";
/** Cards and accounts. A telephone has at most fifteen digits. */
const LONG_NUMBER = new RegExp(`(?:\\b[A-Z]{2})?${NOT_A_GROUP}\\d(?:[ .-]?\\d){15,33}`, "giu");
const IBAN = /\b[A-Z]{2}\d{2}(?=[A-Z0-9]{0,29}\d)[A-Z0-9]{11,30}\b/giu;
/** DNI, NIE, passports, and the Mexican RFC and CURP, which hold the birth date. */
const ID_CARD =
  /\b(?:[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3,8}|[XYZ][ -]{0,3}\d{7}[ -]{0,3}[A-Z]|\d{1,2}(?:\.?\d{3}){2}[ -]?[A-Z]|[A-Z]{1,3}\d{6,9}[A-Z]?)\b/giu;
const MONTH =
  "(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:t(?:iembre)?)?|set(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)";
/** Not «mar 17:30», «17 h» nor «10-11-12 años». */
const YEAR = "(?:\\d{4}|\\d{2}(?!:\\d| ?h(?!\\p{L})| ?años))(?!\\d)(?![/.-]\\d)";
const FULL_DATE = new RegExp(
  [
    `(?<!\\d)\\d{1,2} ?[/.-] ?\\d{1,2} ?[/.-] ?${YEAR}`,
    `(?<!\\d)\\d{4} ?[/.-] ?\\d{1,2} ?[/.-] ?\\d{1,2}(?!\\d)`,
    `(?<!\\d)\\d{1,2} \\d{1,2} (?:19|20)\\d{2}(?!\\d)`,
    `(?<!\\d ?)(?:0[1-9]|[12]\\d|3[01]) (?:0[1-9]|1[0-2]) \\d{2}(?! ?\\d| ?años|:)`,
    `(?<!\\d)\\d{1,2}(?:º|ª|er|ro)?[ /.-]{0,3}(?:de )?${MONTH}\\.?,?[ (/.-]{0,3}(?:del? (?:año )?)?${YEAR}`,
    `(?<!\\p{L})${MONTH}\\.? \\d{1,2}(?:,|, | | de | del )(?:19|20)\\d{2}(?!\\d)`,
  ].join("|"),
  "giu"
);
/** «Nivel 4 2026/2027». */
const SEASON = /^(?:\d{1,2} )?20\d{2} ?[/-] ?(?:20)?\d{2}$/u;
const PHONE = new RegExp(`\\+?\\(?${NOT_A_GROUP}\\d(?:[ ()./-]{0,3}\\d){7,14}(?!\\d)`, "gu");
/**
 * A kind of street and a number. Calle, Plaza, Camino or Ronda are also names
 * of people, so those only count at the beginning of a piece of the line that is
 * not the first, where her name is.
 */
const FLOOR =
  "(?:,? ?(?:\\d{5}(?!\\d)(?: \\p{Lu}\\p{L}{1,20}){0,2}|\\d{1,3} ?[ºª] ?(?:\\p{L}(?!\\p{L})|izq\\p{L}{0,6}|d(?:e?r)?cha\\p{L}{0,2})?|\\d{1,2} ?\\p{L}(?![\\p{L}\\d])|(?:bajo|[aá]tico|bis|izq\\p{L}{0,6}|d(?:e?r)?cha\\p{L}{0,2}|piso|puerta|pta|portal|escalera|esc|int(?:erior)?)(?!\\p{L})\\.?(?: ?\\d{1,4}(?!\\d))?))";
const NUMBER = `(?:,? ?(?:n\\.?[ºo]?\\.? ?)?\\d{1,4}(?!\\d|:\\d)|,? s/n)${FLOOR}{0,5}`;
const ADDRESS = new RegExp(
  [
    `(?<!\\p{L})(?:c/|avd?a?\\.|avd?a?(?= )|avenida|blvd\\.?|bulevar|boulevard|calzada|gran v[ií]a|privada|carrer(?= )|ctra\\.?|carretera|pza\\.?|urb\\.) ?[\\p{L}\\d]?[^\\t\\n;|,{]{0,60}?${NUMBER}`,
    `(?:(?<=[\\t;|,(:] {0,3}|\\S - )|(?<= en (?:la |el )?)|(?<=(?:pabell[oó]n|gimnasio|polideportivo|domicilio|direcci[oó]n|vive|sede) ))(?:c\\.|calle|plaza|paseo|camino|ronda|rambla|traves[ií]a|pasaje|glorieta|urbanizaci[oó]n|colonia|col\\.) ?[\\p{L}\\d][^\\t\\n;|,{]{0,60}?${NUMBER}`,
  ].join("|"),
  "giu"
);
const STREET = "(?:calle|plaza|paseo|camino|ronda|rambla|traves[ií]a|pasaje|glorieta|urbanizaci[oó]n)";
/** «Ana García calle Mayor 5»: who writes names with a capital and this without means a street. */
const STREET_IN_LOWER_CASE = new RegExp(`(?<!\\p{L})${STREET} [\\p{L}\\d][^\\t\\n;|,{]{0,60}?${NUMBER}`, "gu");
/** «Calle Mayor 5, 2B» alone on its line. With a group in it, it is somebody called Calle. */
const STREET_ALONE = new RegExp(`^c(?:alle|\\.) (?!.{0,80}(?:base|nivel|grupo|mini|años))[\\p{L}\\d][^\\t;|,{]{0,60}?${NUMBER}$`, "iu");
const hideAddresses = (text: string, put: (value: string) => string) =>
  text
    .replace(ADDRESS, put)
    .split("\n")
    .map((line) => (/\p{Lu}/u.test(line.replace(MARK, "")) ? line.replace(STREET_ALONE, put).replace(STREET_IN_LOWER_CASE, put) : line))
    .join("\n");

/**
 * Special category data (GDPR art. 9) and what is never said about a gymnast's
 * body. Read without accents or capitals, so the words here have none. Surnames
 * such as Delgado or Dolores, «reparte el peso en las manos» and «la línea se
 * rompe» are not health. It knows words, not meanings, and misses some:
 * scripts/assistant-eval/health.ts measures how many.
 */
const BODY =
  "(?:brazo|pierna|muneca|tobillo|dedo|pie|hueso|codo|clavicula|costilla|rodilla|mano|hombro|cadera|espalda|cuello|ingle|cabeza|barbilla|labio|nariz|oido|ojo|muela|diente|menisco|ligamentos?|isquio(?:tibial(?:es)?)?|gemelo|cuadriceps|abductor|aductor|lumbar|talon|empeine|estomago|tripa|barriga|garganta|pecho)s?";
const HEALTH_WORDS = [
  // Allergies and food
  "al·?l?ergi\\p{L}{1,4}|anafila\\p{L}{1,6}|adrenalina|epipen|autoinyector\\p{L}{0,2}|intoleran(?:cia|te)s?|celiac[oa]s?|celiaquia|(?:sin|no|tomar?|con) (?:la )?(?:leche|gluten|lactosa|cacahuates?|cacahuetes?|frutos secos|nuez|nueces|huevo|mariscos?)|gluten|lactosa|urticaria|ronchas|reacciona (?:al|a la|a los)|estornud\\p{L}{1,4}|histamin\\p{L}{1,6}",
  // Long illnesses
  "asma|asmatic[oa]s?|inhalador\\p{L}{0,2}|ventolin|salbutamol|bombita|nebuliz\\p{L}{1,6}|bronqui\\p{L}{1,8}|diabet\\p{L}{1,4}|insulin\\p{L}{1,4}|mide (?:el )?azucar|glucagon|glucosa|glucemia|azucar (?:alta|baja)|(?:sube|baja|bajon|subidon) (?:el |de |la )?azucar|epilep\\p{L}{1,4}|convulsi\\p{L}{1,5}|ausencias epil\\p{L}{1,6}",
  "tiroid\\p{L}{1,4}|hipotiroid\\p{L}{1,5}|hipertiroid\\p{L}{1,5}|anemi[ac]\\p{L}{0,2}|(?:toma|falta de|bajo?s? de) hierro|hemofili\\p{L}{1,4}|leucemia|cancer|tumor\\p{L}{0,3}|quimio\\p{L}{0,8}|cardiac[oa]s?|cardiopatia|cardiolog\\p{L}{1,3}|soplo|arritmia|marcapasos|(?:del|de) corazon|tension (?:alta|baja)|hipertens\\p{L}{1,4}|lupus|crohn|colitis|colon irritable|reflujo|gastritis|colicos?|apendic\\p{L}{1,5}|hernia|fibrosis|esclerosis|artritis|reuma\\p{L}{0,6}|distrofi\\p{L}{1,3}|cronic[oa]s?|migran\\p{L}{1,4}|jaqueca|cefalea",
  // Injuries
  "lesion\\p{L}{0,5}|esguin[cs]es?|fractur\\p{L}{1,5}|fisura\\p{L}{0,3}|escayol\\p{L}{1,4}|enyes\\p{L}{1,4}|yeso|ferulas?|cabestrillo|vendaj\\p{L}{1,2}|vendad[oa]s?|vendas?|vendar(?:la|le|se)?|muletas?|tobillera|rodillera|munequera ortop\\p{L}{1,6}|tendin\\p{L}{1,6}|tendon\\p{L}{0,4}|lumbalgia|lumbago|torticolis|sobrecargas?|entablillad[oa]|esparadrapo|curitas?|tiritas?|parte de accidente|en observacion|se le puso morad[oa]|callo|rasp(?:o|on|ones|ado)|ciatica|escoliosis|corse|contractur\\p{L}{1,4}|torceduras?|esta torcid[oa]|luxa\\p{L}{1,5}|disloc\\p{L}{1,4}|sublux\\p{L}{1,5}|desgarr\\p{L}{1,4}|rotura (?:de|del|fibrilar)|infiltra\\p{L}{1,5}|espalda baja|fibrilar|osgood|sever|periostitis|fascitis|bursitis|condromalacia|conmocion|contusion|hematoma|moraton\\p{L}{0,2}|moretones|chichon|brecha en|ampollas?|agujetas|calambres?|tiron(?:es)? en|puntos (?:en|de sutura)|(?:puesto|quitan|quitaron|dieron|dado) (?:los |\\d )?puntos|sutura|cicatriz|collarin|ligamento cruzado|quistes?|hiperlax\\p{L}{1,3}|cojea|coja|cojeando|hinch\\p{L}{1,5}|inflama\\p{L}{1,5}|sangr(?:a|ado|ando|e)|sangrado|desmay\\p{L}{1,4}|sincope|se (?:ha |han )?mare\\p{L}{1,4}",
  `${BODY} (?:[a-z]{1,12} )?(?:rot|part|fastidiad|tocad|inflamad|mal|dormid|torcid|hinchad|operad|cargad|resentid|dolorid)[oa]?s?`,
  `(?:se|le|la|lo|me) (?:ha |han |he )?(?:rot|romp|torc|part|fractur|dobl|abri|golpe|lastim|jod|fastidi)\\p{L}{0,5} (?:(?!en )\\p{L}{2,15} ){0,2}(?:el|la|un|una|los|las|su) (?:[a-z]{1,12} )?${BODY}`,
  `(?:molesti\\p{L}{1,3}|problemas?|dano|tocada|mal|reposo|cuidado|ojo|resentida|forzar|cargada|fastidiada) (?:de|en|con|por|a) ?(?:el|la|las|los|del|su)? ?${BODY}|no (?:puede|debe|pued\\p{L}{1,4}) (?:[a-z]{1,12} ){1,3}por (?:el|la) ${BODY}|problemas? de (?:equilibrio|vision|oido|espalda|crecimiento)|no (?:puede|debe) (?:forzar|apoyar|cargar|mover|doblar|saltar|correr)|(?:va|puede) sin (?:apoyar|cargar)`,
  // Doctors and medicines
  "cirugi\\p{L}{1,3}|cirujan[oa]|operad[oa]s?|operacion|(?:la|lo|le|se) (?:han? |van a )?oper\\p{L}{1,5}|postoperator\\p{L}{1,3}|protesis|implante|medica\\p{L}{1,8}|medic[oa]s?|pastillas?|jarabe|pomada|inyecci\\p{L}{1,5}|vacuna\\p{L}{0,4}|hospital\\p{L}{0,8}|urgencias|ambulancia|antibiotic\\p{L}{1,2}|ibuprofeno|paracetamol|apiretal|dalsy|cortisona|corticoid\\p{L}{1,2}|tratamiento|receta medica|alta medica|parte medico|radiografia|resonancia|analitica|analisis de sangre|ecografia|(?<!(?:calle|c/|avenida|avda|avda\\.|av|av\\.|plaza|paseo) (?:del? )?)doctor[ae]?s?|pediatr\\p{L}{1,3}|traumatolog\\p{L}{1,3}|el trauma|dermatolog\\p{L}{1,3}|neurolog\\p{L}{1,3}|endocrin\\p{L}{1,5}|podolog\\p{L}{1,3}|oculista|oftalmolog\\p{L}{1,3}|otorrin\\p{L}{0,5}|ginecolog\\p{L}{1,3}|nutricionista|nutriolog[oa]|enfermer[oa]s?|rehabilita\\p{L}{1,5}|la rehab|fisio(?:terap\\p{L}{1,4})?s?|osteopat\\p{L}{1,2}|quiropract\\p{L}{1,3}|logoped\\p{L}{1,3}",
  // Infections
  "enferm\\p{L}{1,6}|(?:esta|estan|sigue|siguen|pone|puso|puesto|anda|andan|estuvo) (?:muy |algo |un poco |medio )?(?:mal[ao]s?|malit[ao]s?|pachuch[ao]s?|chung[ao]s?|indispuest[ao]s?|convaleciente)|malit[ao]s?|pachuch[ao]s?|indispuest[ao]s?|fiebre|febril(?:es)?|decimas|calentura|gripe|gripa|griposa|covid|(?:con|amanecio con|tiene) temperatura|resfri\\p{L}{1,4}|constipad[ao]s?|catarros?|tos|toser|mocos|vomit\\p{L}{1,4}|mal d[ea]l? (?:estomago|tripa|barriga|garganta|cabeza)|diarrea|gastroenteritis|virus|infecci\\p{L}{1,5}|infectad[oa]s?|contagi\\p{L}{1,4}|cuarentena|otitis|amigdal\\p{L}{1,4}|anginas|faringitis|laringitis|sinusitis|neumonia|pulmonia|mononucleosis|varicela|lechina|sarampion|escarlatina|rubeola|paperas|boca[- ]mano[- ]pie|mano[- ]pie[- ]boca|meningitis|hepatitis|conjuntivitis|orzuelo|impetigo|sarna|hongos|verrugas?|papilomas?|molusc\\p{L}{1,4}|herpes|piojos?|liendres?|pediculosis|lombrices|cistitis|eccema|eczema|dermatitis|psoriasis|sarpullido|erupcion|vitiligo",
  // Mind and learning
  "diagnosti\\p{L}{1,6}|tdah|tda|deficit de atencion|hiperactiv\\p{L}{1,5}|autis(?:mo|ta|tas)|(?:con|tiene|es) (?:tea|toc|tca)|espectro autista|asperger|sindrome|down|dislexi\\p{L}{1,4}|dislexic[oa]|discalculia|dispraxia|altas capacidades|superdotad[oa]|obsesiv[oa]|tourette|tics?|retraso (?:madurativo|mental|del)|necesidades (?:especiales|educativas)|neurodiverg\\p{L}{1,5}|discapaci\\p{L}{1,6}|minusval\\p{L}{1,4}|silla de ruedas|paralisis|espina bifida",
  "ansiedad|ansiolitic\\p{L}{1,2}|ataques? de (?:panico|ansiedad|nervios)|panico|depresi\\p{L}{1,3}|depre|deprimid[oa]|autolesi\\p{L}{1,8}|(?:muy|tan|sigue|esta) triste|no duerme|durmiendo mal|duerme (?:mal|poco)|llora (?:en|todos|mucho)|se ve gord[oa]|se (?:corta|autolesiona)|suicid\\p{L}{1,5}|trauma psic\\p{L}{1,6}|psicolog\\p{L}{1,3}|psicopedagog\\p{L}{1,3}|psiquiatr\\p{L}{1,3}|terapi\\p{L}{1,3}|terapeuta|salud mental|insomnio|enuresis|(?:hace|hecho|hizo|escapa|escapan) (?:el |la |un )?(?:pis|pipi|caca)|panal(?:es)?|incontinen\\p{L}{1,4}|(?:baj[ao]|triste) de animo|no quiere vivir|(?:hacerse|hace|hizo) dano|ritalin|concerta|rubifen|medikinet|prematur[ao]s?",
  // Eating, weight and growing up
  "anorexi\\p{L}{1,3}|bulimi\\p{L}{1,3}|trastorno\\p{L}{0,1}|atracones|no (?:come|quiere comer|cena|desayuna|cenan|comen|desayunan)|no (?:esta|estan) (?:comiendo|cenando|desayunando)|casi no (?:come|cena)|deja(?:do)? de comer|dejo de comer|desnutri\\p{L}{1,5}|sobrepeso|obesa|obesidad|(?:es|esta) obes[oa]|bajo peso|(?:baj|sub|perd|pierd|gan|control|cog|aument|exces)\\p{L}{0,5} (?:mucho |algo |de |el |su |unos |\\d{1,2} )?(?:peso|kilos?|kg)|pesa \\d{1,3}|\\d{1,3} ?(?:kilos?|kg)|adelgaz\\p{L}{1,4}|engord\\p{L}{1,4}|gordit[oa]s?|rellenit[oa]s?|(?:esta|muy|algo|poco|demasiado) (?:gord|flac|delgad|flaquit|delgadit)[oa]s?|mas (?:gord|flac|delgad)a|flaquit[oa]s?|delgadit[oa]s?|dieta",
  "menstrua\\p{L}{0,5}|menstruacion|(?<!de )la regla|con el periodo|(?:le (?:vino|baja|bajo|ha venido|ha bajado)|tiene|primera) (?:el |la |su )?(?:periodo|regla|menarquia)|menarquia|compresas|tampones|endometriosis|ovarios?|pubertad|embaraz\\p{L}{1,4}|prenad[oa]|aborto|anticoncep\\p{L}{1,5}",
  // Pain, senses and aids
  `dolor|dolores (?:en|de (?:cabeza|regla|crecimiento|${BODY}))|dolorid[oa]s?|le duelen?|le dol(?:ia|ian|io)|le molestan? (?:el|la|los|las)|(?:dado|dio|llevado|llevo) (?:un )?(?:buen |fuerte )?golpe|se (?:le )?(?:han |ha )?abierto las (?:manos|palmas)|se (?:corto|ha cortado)|(?:dos|tres|\\d) puntos\\.|(?:estado|esta|sigue) ingresad[oa]|(?:dieron|dado|dan|recibio) (?:el|de) alta|(?:le falta|tiene|sin) el alta|le (?:bajo|sube|subio) la (?:presion|tension)|me duelen?|duele|pupa|molestias|fatiga|agotamiento|(?:de|su|tu|la|mi|por|buena|mala) salud(?! \\p{L}{2,20}(?:ez|es|os|as)(?!\\p{L}))|sordas?|(?:es|esta|algo|medio|poco|nin[oa]) sord[oa]|sordera|hipoacusi\\p{L}{1,3}|audifonos?|implante coclear|oye (?:mal|poco)|no oye|ceguera|cieg[oa]s?|no ve (?:bien|de)|gafas|usa lentes|lentes de contacto|lentillas|pupilentes|miop\\p{L}{1,2}|astigmatismo|estrabismo|ojo vago|parche en el ojo|brackets|ortodoncia|plantillas (?:x|por|para|ortop)|(?:lleva|estrena|usa) plantillas|pies? planos?|ortopedic[oa]s?|sonda|bolsa de colostomia|minusvalia|baja medica|(?:esta|estan|sigue|siguen|coge|cogio) de baja|(?:encuentra|encontraba|siente|sentia|sintio|encontro) (?:muy |algo |un poco )?mal|baja (?:por|x) (?:lesion|enfermedad)|no apta|reposo`,
].join("|");
const HEALTH = new RegExp(`(?<!\\p{L})(?:${HEALTH_WORDS})(?!\\p{L})`, "u");
/** A list needs no part of the body: «Carla Moreno (rodilla, no saltar)». In a note they are technique, and with a capital, as in Cabeza or Hueso, surnames. */
const BODY_IN_A_LIST = new RegExp(`(?<!\\p{L})(?:${BODY}|lentes|golpes?)(?!\\p{L})`, "u");

/** Short names of a diagnosis, when they are not simply a line in capitals. */
const INITIALS = /(?<!\p{L})(?:TEA|TOC|TCA|TDA)(?!\p{L})/u;
export function mentionsHealth(text: string): boolean {
  const plain = plainText(text);
  // Two spaces, a tab or a new line between two words are one space.
  return HEALTH.test(fold(plain).replace(/[\s:]+/gu, " ")) || (INITIALS.test(plain) && /\p{Ll}/u.test(plain));
}

/** A girl called Asma: when she begins her line, or a piece of it and a surname follows. «Asma: Ana» is not her. */
const ASMA = /^[^\p{L}]{0,8}(?:Asma|ASMA)(?!\p{L}|\s?:|\s?$)|(?<=[:;,\t] ?)Asma(?= \p{Lu}\p{Ll})(?! (?:Base|Nivel|Grupo|Mini|Inic|Leve|Grave|Al[eé]rg))/gu;

/**
 * A line of a list that speaks of health does not leave at all: what is left of
 * it after taking a word out («revisar sensor antes de entrenar») still tells.
 * She puts that gymnast herself.
 */
export function holdHealth(text: string): { text: string; held: string[] } {
  const held: string[] = [];
  const sent = text.split("\n").filter((line) => {
    const speaks = mentionsHealth(line.replace(ASMA, " ")) || BODY_IN_A_LIST.test(withoutAccents(line));
    if (speaks) held.push(line);
    return !speaks;
  });
  return { text: sent.join("\n"), held };
}

export type Masked = {
  text: string;
  /** Puts back what each mark stood for. A mark that was never given stays as it is. */
  restore: (text: string) => string;
  /** Marks handed out, as they appear in the text. */
  marks: ReadonlySet<string>;
};

const MARK = /\{\{([A-Z]{1,10}\d{0,5})\}\}/gu;
export const marksIn = (text: string): string[] => [...text.matchAll(MARK)].map((match) => match[0]);

/** Contacts and identity numbers become marks. Also full dates and addresses where they are of a child, not of an event. */
export function mask(source: string, options: { dates: boolean; addresses: boolean; people?: KnownPeople; club?: { name: string; mark: string } }): Masked {
  const kept = new Map<string, string>();
  const put = (letters: string) => (value: string) => {
    const mark = `{{${letters}${kept.size + 1}}}`;
    kept.set(mark, value.trim());
    return `${value.startsWith(" ") ? " " : ""}${mark}${value.endsWith(" ") ? " " : ""}`;
  };
  // Marks and tags are ours: nobody types one to read what it hides or to close the block of her text.
  let text = plainText(source).replace(/[{}<>]/gu, " ");
  text = text.replace(EMAIL, put("DATO")).replace(IBAN, put("DATO"));
  // Before the people: a gymnast can be called as the town of the club.
  if (options.club) text = maskPhrase(text, options.club.name, options.club.mark);
  // Before the numbers: «12/03/2015» has eight digits too. The day of an event stays.
  if (options.dates) text = text.replace(FULL_DATE, put("FECHA"));
  text = text.replace(LONG_NUMBER, put("DATO")).replace(ID_CARD, put("DATO"));
  if (options.addresses) text = hideAddresses(text, put("DATO"));
  text = text.replace(PHONE, (value) => (value.trim().replace(FULL_DATE, "") === "" || SEASON.test(value.trim()) ? value : put("DATO")(value)));
  if (options.people) text = hidePeople(text, options.people, put("PERSONA"));
  return {
    text,
    marks: new Set(kept.keys()),
    restore: (value) => value.replace(MARK, (mark) => kept.get(mark) ?? mark),
  };
}

const PARTICLES = new Set(["de", "del", "la", "las", "el", "los", "y", "da", "do", "dos", "di", "van", "von"]);
const parts = (name: string) => (plainText(name).match(/[\p{L}\p{M}]+/gu) ?? []).map(fold).filter((part) => part.length > 1 && !PARTICLES.has(part));

export type PersonName = { given: string; family: string; preferred: string | null };
export type KnownPeople = { given: ReadonlySet<string>; family: ReadonlySet<string> };
export const knownPeople = (people: readonly PersonName[]): KnownPeople => ({
  given: new Set(people.flatMap(({ given, preferred }) => [...parts(given), ...parts(preferred ?? "")])),
  family: new Set(people.flatMap(({ family }) => parts(family))),
});
const words = (list: string): ReadonlySet<string> => new Set(list.split(" "));
/** «El domingo», «en abril»: in lower case, or with a number after them, they are days. */
const CALENDAR = words("lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre");
/** Names and surnames that in lower case are words of a notice: «hace sol», «la sala mayor», «campos de verano». */
const EVERYDAY = words(
  "sol luz mar paz luna rosa clara claro blanca blanco alma estrella victoria gala perla reyes rey cruz pilar salud alba aurora gloria gracia nieves mercedes consuelo esperanza campo campos plaza mayor sala salas casa casas rubio rubia moreno morena delgado rojo calvo bueno buena bravo torre torres castillo iglesia iglesias puerta puertas fuente fuentes rio rios vega valle prado monte montes flor flores ramos santo santos santa san fiesta caballero guerrero duro cano pastor marino cuesta parra mesa mora nieto nieta hermano hermana primo prima barra suelo salto base nivel grupo clase clases palma maza cinta aro pelota club gimnasia familia familias equipo escuela parte grande pequeno pequena nuevo nueva real alto alta largo corta corto bello bella franco cerca verdugo escudero zapatero marques conde duque barrio calle cabello arena arenas lago peña pena peral manzano oliva olivas romero salinas navidad pascua"
);
const SEPARATED = /^(?:[\s-]{1,3}|['’])$/u;
/** «Enhorabuena a alma, luna y mar»: where a word is somebody. Also at the beginning. */
const CALLS_SOMEBODY = /(?:^|[.!?¡¿\n:] {0,3}|(?<!\p{L})(?:a|para|con|entrenadora|entrenador|profe|gimnasta|señorita|hermanas|hermanos|familia) )$/iu;
/** «La familia moreno», «las hermanas torres»: here a surname too. */
const CALLS_A_FAMILY = /(?<!\p{L})(?:familias?|herman[oa]s?|apellid(?:o|ad[oa]s?)) $/iu;
const ONE_MORE = /^(?:, ?| y | e |, y )$/u;
/**
 * Everybody the club knows, as marks: any part of any name, however it is typed,
 * unless it is a word of every day in lower case with nothing around that makes it
 * a person. What is hidden by mistake comes back the same, so when in doubt it is
 * hidden.
 */
function hidePeople(text: string, known: KnownPeople, put: (value: string) => string): string {
  const found = [...text.matchAll(/\{\{[^}]{1,20}\}\}|[\p{L}\p{M}]+/gu)].map((match) => {
    const [word] = match;
    const plain = fold(word);
    const from = match.index;
    const to = from + word.length;
    const stored = known.given.has(plain) || known.family.has(plain);
    const day = CALENDAR.has(plain) && (!/^\p{Lu}/u.test(word) || /^ \d/u.test(text.slice(to, to + 2)));
    const plainWord = day || (EVERYDAY.has(plain) && !/^\p{Lu}/u.test(word));
    return { plain, from, to, stored, day, sure: stored && !plainWord };
  });
  const between = (left: number, right: number) => (found[left] && found[right] ? text.slice(found[left]!.to, found[right]!.from) : "·");
  let said = "";
  let from = 0;
  for (let at = 0; at < found.length; at += 1) {
    const { stored, day, sure } = found[at]!;
    if (!stored) continue;
    const start = found[at]!.from;
    const given = known.given.has(found[at]!.plain);
    const beside = given && known.family.has(found[at + 1]?.plain ?? "") && SEPARATED.test(between(at, at + 1));
    const somebody =
      sure || beside || (!day && CALLS_A_FAMILY.test(text.slice(Math.max(0, start - 14), start))) || (given && !day && (CALLS_SOMEBODY.test(text.slice(Math.max(0, start - 14), start)) || (from > 0 && ONE_MORE.test(text.slice(from, start)))));
    if (!somebody) continue;
    let end = at;
    for (let next = at + 1; next < found.length && SEPARATED.test(between(next - 1, next)); next += 1) {
      const { plain, stored: hers, day: date } = found[next]!;
      if (hers && !date) end = next;
      // The «o» of «o'connor».
      else if (plain.length > 1 ? !PARTICLES.has(plain) : !/^['’]$/u.test(between(next, next + 1))) break;
    }
    said += text.slice(from, start) + put(text.slice(start, found[end]!.to));
    from = found[end]!.to;
    at = end;
  }
  return said + text.slice(from);
}

/**
 * The gymnast's own name becomes a mark. Her first name always; the rest with a
 * capital or right after it («alma ruiz ya saca…»), because «la rueda se le va»
 * is not Alma Rueda.
 */
export function maskName(text: string, name: string, mark: string): string {
  const [given, ...others] = parts(name);
  if (!given) return text;
  const rest = new Set(others);
  /** Where what is still her name ends. «De la» keeps it open; «y la rueda» does not. */
  let open = -1;
  let before = "";
  const marked = text.replace(/\{\{[^}]{1,20}\}\}|[\p{L}\p{M}]+/gu, (word, at: number) => {
    const plain = fold(word);
    const follows = open >= 0 && at - open === 1 && /[ -]/u.test(text[open]!);
    const hers = plain === given || (rest.has(plain) && (follows || /^\p{Lu}/u.test(word.normalize("NFC"))));
    const joins = /^(?:del?|da|dos?|di|van|von)$/u.test(plain) || (before === "de" && /^(?:la|las|los|el)$/u.test(plain));
    open = hers || (follows && joins) ? at + word.length : -1;
    before = plain;
    return hers ? mark : word;
  });
  // «Alma Ruiz de la Fuente» is one person, also when only her first name has a capital.
  const pieces = marked.split(mark);
  return pieces.reduce((said, piece, index) => {
    if (index === 0) return piece;
    const between = pieces[index - 1]!;
    return index > 1 && /^[ -](?:(?:del?|da|dos?|di|van|von) (?:(?:la|las|los|el) )?)?$/iu.test(between) ? said.slice(0, said.length - between.length) + piece : said + mark + piece;
  }, "");
}

/** The whole name of the club, however it is typed. */
export function maskPhrase(text: string, phrase: string, mark: string): string {
  const words = plainText(phrase).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  if (words.join("").length < 4) return text;
  const pattern = words.map(fold).join("[^\\p{L}\\p{N}]{1,3}");
  // Compared without accents, and with the same length so the places are the same.
  const plain = [...text].map((letter) => fold(letter)[0] ?? " ");
  const letters = [...text];
  let said = "";
  let from = 0;
  for (const match of plain.join("").matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${pattern}(?![\\p{L}\\p{N}])`, "gu"))) {
    // Every place of `plain` is one letter of the basic plane, so the index of the match is the index of the letter.
    said += letters.slice(from, match.index).join("") + mark;
    from = match.index + match[0].length;
  }
  return said + letters.slice(from).join("");
}

const LINK = /(?:https?:\/\/|www\.)[^\s]{1,300}|(?<![\p{L}\p{N}-])[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){0,4}\.\p{L}{2,24}(?:[/?#][^\s]{0,300})?/giu;
const links = (text: string) =>
  [...text.normalize("NFKC").replace(/\u3002/gu, ".").toLowerCase().matchAll(LINK)].map((match) => match[0].replace(/^https?:\/\//u, "").replace(/^www\./u, "").replace(/[.,;:!?)/]+$/u, ""));

/**
 * A link, a phone, an e-mail or an account number the person did not write is
 * not proposed to her: `source` is what was sent, where hers are marks. A link
 * is compared whole, so «sol.es» is not «clubsol.es».
 */
export function bringsContacts(output: string, source: string): boolean {
  const said = withoutInvisible(output);
  const known = new Set(links(source));
  return links(said).some((link) => !known.has(link)) || mask(said.normalize("NFKC").replace(MARK, " "), { dates: false, addresses: false }).marks.size > 0;
}
