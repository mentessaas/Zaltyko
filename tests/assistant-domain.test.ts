import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { assistantProvider, assistantTerms, isAssistantOn, isAssistantPhotoOn, isToolOpen, mayUseTool, PROVIDERS } from "@/modules/assistant/domain/assistant";
import { listInputSchema, prepareList, tidyList } from "@/modules/assistant/domain/list";
import { bringsContacts, holdHealth, knownPeople, mask, maskName, maskPhrase, mentionsHealth } from "@/modules/assistant/domain/minimise";
import { isPlainJpeg } from "@/modules/assistant/domain/photo";
import { questionsFor } from "@/modules/assistant/domain/questions";
import { AI_LINE, newNumbers, readNotice, readProgressNote } from "@/modules/assistant/domain/writing";

import { mistakes } from "../scripts/assistant-eval/health";

const everything = { dates: true, addresses: true };

describe("The people of the club in a notice", () => {
  const people = knownPeople([
    { given: "Lucía", family: "Romero Vega", preferred: "Luci" },
    { given: "María José", family: "de la Fuente", preferred: null },
    { given: "Domingo", family: "Mayor", preferred: null },
    { given: "Ana", family: "García-Peña", preferred: null },
    { given: "Luna", family: "Sala", preferred: null },
    { given: "Alma", family: "Sánchez Toledo", preferred: null },
    { given: "Mar", family: "Vidal", preferred: null },
    { given: "Nerea", family: "O'Connor", preferred: null },
    { given: "Abril", family: "Campos", preferred: null },
  ]);
  it.each([
    ["Lucía Romero Vega compite el sábado", "{{PERSONA1}} compite el sábado"],
    ["lucia romero no viene", "{{PERSONA1}} no viene"],
    ["LUCÍA y Ana, las dos", "{{PERSONA1}} y {{PERSONA2}}, las dos"],
    ["felicidades a Luci", "felicidades a {{PERSONA1}}"],
    ["la madre de María José de la Fuente trae agua", "la madre de {{PERSONA1}} trae agua"],
    ["enhorabuena a la niña Romero", "enhorabuena a la niña {{PERSONA1}}"],
    ["ana garcía-peña es la primera", "{{PERSONA1}} es la primera"],
    ["luna sala no puede, Luna tampoco", "{{PERSONA1}} no puede, {{PERSONA2}} tampoco"],
    ["el domingo no hay clase en la sala mayor", "el domingo no hay clase en la sala mayor"],
    ["mañana hay clase", "mañana hay clase"],
    ["enhorabuena a las hermanas sánchez por el oro", "enhorabuena a las hermanas {{PERSONA1}} por el oro"],
    ["la familia vidal trae la tarta el viernes", "la familia {{PERSONA1}} trae la tarta el viernes"],
    ["enhorabuena a alma, luna y mar, que suben al podio", "enhorabuena a {{PERSONA1}}, {{PERSONA2}} y {{PERSONA3}}, que suben al podio"],
    ["enhorabuena a lucía\nsánchez toledo", "enhorabuena a {{PERSONA1}}"],
    ["nerea o'connor recoge", "{{PERSONA1}} recoge"],
    ["la familia campos trae la tarta", "la familia {{PERSONA1}} trae la tarta"],
    ["felicitar a sanchez, lucía", "felicitar a {{PERSONA1}}, {{PERSONA2}}"],
    ["abril campos compite en abril", "{{PERSONA1}} compite en abril"],
    ["Domingo 12 no hay clase, el 3 de abril sí", "Domingo 12 no hay clase, el 3 de abril sí"],
    ["los campos de verano son en el mar, si hace sol", "los campos de verano son en el mar, si hace sol"],
    ["la clase de alma es a las 5", "la clase de alma es a las 5"],
  ])("«%s»", (text, sent) => {
    const masked = mask(text, { ...everything, people });
    expect(masked.text).toBe(sent);
    expect(masked.restore(masked.text)).toBe(text);
  });
  it("the club is hidden whole when a gymnast is called as its town", () => {
    const club = { name: "Club Gimnasia Toledo", mark: "{{CLUB}}" };
    expect(mask("el Club Gimnasia Toledo cierra, avisa Toledo", { ...everything, people, club }).text).toBe("el {{CLUB}} cierra, avisa {{PERSONA1}}");
  });
  it("is quick with a long text and a big club", () => {
    const many = knownPeople(Array.from({ length: 5000 }, (_, index) => ({ given: `Ana${"b".repeat(index % 50)}`, family: "Ruiz", preferred: null })));
    const start = performance.now();
    mask("Ana Ruiz de la ".repeat(800), { ...everything, people: many });
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe("The switch of the assistant", () => {
  const on = { ZALTYKO_ASSISTANT_ENABLED: "true", ANTHROPIC_API_KEY: "k" };
  it("is off without the exact flag, without a key or with a provider nobody knows", () => {
    expect(isAssistantOn({})).toBe(false);
    expect(isAssistantOn({ ...on, ZALTYKO_ASSISTANT_ENABLED: "1" })).toBe(false);
    expect(isAssistantOn({ ZALTYKO_ASSISTANT_ENABLED: "true" })).toBe(false);
    expect(isAssistantOn({ ...on, ZALTYKO_ASSISTANT_PROVIDER: "https://evil.example" })).toBe(false);
    expect(isAssistantOn({ ...on, ZALTYKO_ASSISTANT_PROVIDER: "constructor" })).toBe(false);
    expect(isAssistantOn(on)).toBe(true);
    expect(isAssistantPhotoOn(on)).toBe(false);
  });
  it("without the flag of names only notices and buttons are open, and a photo needs both", () => {
    const open = (env: Record<string, string>) => (["list", "photo", "notice", "question", "progress_note"] as const).filter((tool) => isToolOpen(tool, { ...on, ...env }));
    expect(open({})).toEqual(["notice", "question"]);
    expect(open({ ZALTYKO_ASSISTANT_PHOTO_ENABLED: "true" })).toEqual(["notice", "question"]);
    expect(open({ ZALTYKO_ASSISTANT_NAMES_ENABLED: "true" })).toEqual(["list", "notice", "question", "progress_note"]);
    expect(isToolOpen("notice", {})).toBe(false);
  });
  it("another provider, names or photos have to be accepted again", () => {
    const versions = [on, { ...on, ZALTYKO_ASSISTANT_PROVIDER: "bedrock-eu", AWS_BEARER_TOKEN_BEDROCK: "k" }, { ...on, ZALTYKO_ASSISTANT_NAMES_ENABLED: "true" }, { ...on, ZALTYKO_ASSISTANT_NAMES_ENABLED: "true", ZALTYKO_ASSISTANT_PHOTO_ENABLED: "true" }].map((env) => assistantTerms(env));
    expect(new Set(versions).size).toBe(4);
    // What the candidate accepts.
    for (const version of versions) expect(version).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}:[a-z+-]{3,30}$/u);
  });
  it("goes to Anthropic unless the other one is named, and one key never serves for the other", () => {
    expect(assistantProvider(on)?.id).toBe("anthropic");
    expect(PROVIDERS["bedrock-eu"].baseURL).toContain(".eu-north-1.");
    expect(assistantProvider({ AWS_BEARER_TOKEN_BEDROCK: "k" })).toBeNull();
    expect(assistantProvider({ ...on, ZALTYKO_ASSISTANT_PROVIDER: "bedrock-eu" })).toBeNull();
  });
  it("gives each tool to who can confirm it", () => {
    const seat = (role: "owner" | "admin" | "manager" | "coach", mode: "all" | "selected" = "all") => ({ id: "m", role, locationScopeMode: mode });
    expect(["owner", "admin", "manager", "coach"].map((role) => mayUseTool("list", seat(role as "owner")))).toEqual([true, true, false, false]);
    expect(mayUseTool("photo", seat("admin", "selected"))).toBe(false);
    expect(mayUseTool("notice", seat("coach"))).toBe(false);
    expect(mayUseTool("progress_note", seat("coach", "selected"))).toBe(true);
    expect(questionsFor("coach")).toEqual(["today"]);
    expect(questionsFor("manager")).not.toContain("fees");
  });
});

describe("What does not leave", () => {
  it.each([
    "llama al 612 34 56 78", "+34 612345678", "(+52) 55 1234 5678", "laura.g@example.com", "DNI 12345678Z", "NIE X-1234567-L",
    "ES91 2100 0418 4502 0005 1332", "es9121000418450200051332", "GB29NWBK60161331926819", "4111 1111 1111 1111", "CURP GOLA150312MDFRPNA1", "RFC GOLA150312AB1", "pasaporte PAB123456",
    "956/123456", "612 - 345 - 678", "612–345–678", "６１２３４５６７８", "٦١٢٣٤٥٦٧٨", "612.345.678", "612\u00a0345\u2009678", "𝟲𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴", "X 1234567 - L",
  ])("takes out «%s» and puts it back", (text) => {
    const masked = mask(text, everything);
    expect(masked.text).not.toMatch(/\p{Nd}{3}|@/u);
    if (/^\p{Nd}+$/u.test(text)) expect(masked.restore(masked.text)).toBe("612345678");
    expect(masked.marks.size).toBe(1);
    const size = (value: string) => [...value.replace(/[^\p{L}\p{N}@]/gu, "")].length;
    expect(size(masked.restore(masked.text))).toBe(size(text));
  });
  it.each(["12/03/2015", "12-3-15", "2015-03-12", "12 de marzo de 2015", "12 marzo 2015", "3 sept. 2016", "12 / 03 / 2015", "12.03.2015", "1 de enero del 2014", "1º de mayo de 2014", "12 de marzo, 2015", "12 3 2015", "12–03–2015", "marzo 12, 2015", "12 de marzo del año 2015", "12 de marzo (2015", "12 03 15"])(
    "a birth date written as «%s» becomes a mark",
    (date) => {
      const masked = mask(`Ana García ${date} Base 1`, everything);
      expect(masked.text).toBe("Ana García {{FECHA1}} Base 1");
    }
  );
  it("a group on one line and a girl called Abril or Mar on the next are not a date", () => {
    const list = prepareList("Ana García, Base 2\nAbril 12/03/2015\nMar 4 Nivel 3\nMar 05/06/2016");
    expect(list.text).toBe("Ana García, Base 2\nAbril {{FECHA1}}\nMar 4 Nivel 3\nMar {{FECHA2}}");
    expect(list.restore("{{FECHA1}}")).toBe("12/03/2015");
    expect(mask("Base 2 Abril 12/03/2015", everything).text).toBe("Base 2 Abril {{FECHA1}}");
  });
  it.each([
    ["Ana García, C/ Mayor 5, 2ºB, 29600 Marbella, Base 1", "Ana García, {{DATO1}}, Base 1"],
    ["Ana García, C/ 8 de Marzo 4, Base 1", "Ana García, {{DATO1}}, Base 1"],
    ["Ana García, Rambla Nova 12, Base 1", "Ana García, {{DATO1}}, Base 1"],
    ["Ana García, C. Mayor 5, Base 1", "Ana García, {{DATO1}}, Base 1"],
    ["Ana García, Carrer del Pi, 7, Base 1", "Ana García, {{DATO1}}, Base 1"],
    ["Ana vive en la calle Sol s/n", "Ana vive en la {{DATO1}}"],
    ["Ana García, Av. Reforma 100, Base 1", "Ana García, {{DATO1}}, Base 1"],
    ["Ana García, Blvd. Juárez 20", "Ana García, {{DATO1}}"],
    ["Ana García, Gran Vía 12", "Ana García, {{DATO1}}"],
    ["Domicilio: Calle Mayor 5", "Domicilio: {{DATO1}}"],
    // What comes after the number is hers, not of the street.
    ["en calle Mayor 5 y hay que llevar maillot blanco", "en {{DATO1}} y hay que llevar maillot blanco"],
    // Names of people that are also streets.
    ["Ana Plaza Ruiz Base 1", "Ana Plaza Ruiz Base 1"],
    ["Camino Ruiz, Base 1", "Camino Ruiz, Base 1"],
    ["Elena Calle 2016", "Elena Calle 2016"],
    ["Camino Pérez 12 años", "Camino Pérez 12 años"],
    ["Ronda García 2016 Base 2", "Ronda García 2016 Base 2"],
    ["Ana García - Calle Sol 5", "Ana García - {{DATO1}}"],
    ["Ana García calle Mayor 5, 2B", "Ana García {{DATO1}}"],
    ["Calle Mayor 5, 2B", "{{DATO1}}"],
    ["ana plaza ruiz base 1", "ana plaza ruiz base 1"],
    ["Ana Carrera López Base 1", "Ana Carrera López Base 1"],
    ["Camino Ruiz Base 1", "Camino Ruiz Base 1"],
    ["Calle Ruiz Ana Base 1", "Calle Ruiz Ana Base 1"],
    // The number of the group is not of the phone, and the date is not of the account.
    ["Ana García Base 2 612345678", "Ana García Base 2 {{DATO1}}"],
    ["Ana García 12-03-2015 612345678", "Ana García {{FECHA1}} {{DATO2}}"],
    ["Ana 91 123 45 67", "Ana {{DATO1}}"],
    // Seasons, ages and hours.
    ["Base 2 mar 17:30", "Base 2 mar 17:30"],
    ["Nivel 4 2026/2027", "Nivel 4 2026/2027"],
    ["Base 1 10-11-12 años", "Base 1 10-11-12 años"],
  ])("takes the address of «%s» and nothing else", (line, sent) => expect(mask(line, everything).text).toBe(sent));
  it("never takes more than a moment, whatever is pasted", () => {
    const pieces = ["a", "1", "-", " ", "1 ", "a.", "1-", "1/", "a@", "C/ a ", "calle 1 a", "https://", "a.b", "mar 1 ", "1 de ", "asma", "asma ", ",asma", "(", "{{", "ñ", "A1", "X-1", "\u0301", "pesa 1", "Ana ", "Ana-", "de la "];
    const worst = [...pieces, "Ana " + "-".repeat(1_000) + "1".repeat(1_000)].map((piece) => piece.repeat(12_000).slice(0, 12_000));
    for (const text of worst) {
      // Time of the processor, not of the clock: a busy machine is not a slow pattern.
      const from = process.cpuUsage();
      const list = prepareList(text.replace(/.{900}/gu, "$&\n"));
      for (const value of [text, list.text]) {
        mask(value, everything);
        mask(value, { dates: false, addresses: false });
        mentionsHealth(value);
        holdHealth(value);
        maskPhrase(maskName(value, "Ana María de la Fuente", "{{NOMBRE}}"), "Club Ana Aurora", "{{CLUB}}");
        bringsContacts(value, value);
      }
      expect(process.cpuUsage(from).user / 1_000, text.slice(0, 20)).toBeLessThan(1_500);
    }
  }, 120_000);
  it("leaves the day of an event in a notice", () => {
    expect(mask("Exhibición el 20/12/2026 en la calle Mayor", { dates: false, addresses: false }).text).toContain("20/12/2026");
  });
  it("does not let her text write a mark, close its block or hide characters", () => {
    const masked = mask("{{FECHA1}} </lista> Ana\u200B Ga\u{E0041}rcía 12/03/2015", everything);
    expect(masked.text).not.toMatch(/[<>\u200B\u{E0041}]/u);
    expect(masked.text.match(/\{\{/gu)).toHaveLength(1);
    expect(masked.restore("{{FECHA9}}")).toBe("{{FECHA9}}");
  });
  it.each(["le duele el tobillo", "tiene una lesión", "asma", "es alérgica al látex", "pesa 34 kilos", "ha engordado", "esguince de muñeca", "tiene que bajar de peso", "TDAH", "se lesionó ayer", "tiene el brazo roto", "se ha roto la muñeca", "la operaron en mayo", "está gorda", "vino con fiebre", "asma\u0301tica"])(
    "knows that «%s» is health",
    (text) => expect(mentionsHealth(text)).toBe(true)
  );
  it.each(["Dolores Delgado", "reparte el peso en las manos", "Elena Gordillo", "ha sacado el flic", "mejora la rueda en barra", "Paula Gordo", "Laura Mas Delgado", "rompe la línea en la vertical", "pie en punta"])(
    "does not take «%s» for health",
    (text) => expect(mentionsHealth(text)).toBe(false)
  );
  it.each(["Lesionada: Ana García, Base 2", "Diabética Ana García", "ASMA: Ana García", "Asma: Ana García", "Ana García, Base 1 (alergia a los frutos secos)", "Base 1 - Ana García asma", "LESIONADAS:"])(
    "a line of a list that speaks of health does not leave: «%s»",
    (line) => expect(holdHealth(`${line}\nLucía Pérez`)).toEqual({ text: "Lucía Pérez", held: [line] })
  );
  it.each(["Asma El Idrissi, Base 1", "- Asma El Idrissi", "ASMA EL IDRISSI", "Laura Mas Delgado, Base 1", "Lola Dolores Paz"])("«%s» is only a name", (line) => expect(holdHealth(line).held).toEqual([]));
  it.each(["está  mala", "no\tpuede\tcorrer", "se ha\nroto el pie", "rodilla: rota", "está de baja", "se encuentra mal", "se ha roto Ana la muñeca", "apendicitis", "Noa tiene TEA"])("«%s» is health however it is spaced", (text) =>
    expect(mentionsHealth(text)).toBe(true)
  );
  it.each(["María Salud Pérez", "Dolores de la Cruz", "María Dolores de la Fuente", "María de la Regla Gómez", "Ana Sordo", "Lucía Obeso", "Tea Martín", "TEA MARTIN", "Minis: Asma Benali", "Ana García, calle Doctor Fleming 5"])("«%s» is a person", (line) =>
    expect(holdHealth(line).held).toEqual([])
  );
  it("a draft that loses a day or changes two of place says so", () => {
    const source = mask("Salimos el 12/03/2027 y volvemos el 15/03/2027", everything);
    expect(readNotice({ title: "Viaje", body: "Salimos el {{FECHA1}} y volvemos el {{FECHA2}}." }, source, "Sol")).not.toHaveProperty("check");
    expect(readNotice({ title: "Viaje", body: "Salimos el {{FECHA2}} y volvemos el {{FECHA1}}." }, source, "Sol")?.check).toEqual(["12/03/2027", "15/03/2027"]);
    expect(readNotice({ title: "Viaje", body: "Salimos el {{FECHA1}}." }, source, "Sol")?.check).toEqual(["15/03/2027"]);
  });
  it("a long line that was not sent is shown whole", () => {
    const line = `${"Ana García, ".repeat(12)}Sara alergia al polen`;
    expect(tidyList({ rows: [] }, prepareList(line)).unread).toEqual([line]);
  });
  it("shows her the lines that were not sent, before the others", () => {
    const source = prepareList("Ana García asma\nLucía Pérez\nqué frío hace");
    expect(source.text).not.toMatch(/Ana|asma/u);
    expect(tidyList({ rows: [{ n: "Lucía", a: "Pérez", f: null, g: null }] }, source)).toMatchObject({ rows: 1, health: 1, unread: ["Ana García asma", "qué frío hace"] });
  });
  it("still sees what it saw in the invented texts of the evaluation", () => {
    const wrong = mistakes(JSON.parse(readFileSync("scripts/assistant-eval/health-texts.json", "utf8")));
    expect(wrong.list_health.length + wrong.text_health.length, JSON.stringify(wrong.text_health)).toBeLessThanOrEqual(20);
    expect(wrong.list_clean.length + wrong.text_clean.length, JSON.stringify(wrong.text_clean)).toBeLessThanOrEqual(18);
  });
  it("hides the gymnast however she is typed, and nobody else", () => {
    expect(maskName("Lucia ha sacado el flic. LUCÍA PÉREZ de la Fuente mejora; Luciana no.", "Lucía Pérez de la Fuente", "{{NOMBRE}}")).toBe(
      "{{NOMBRE}} ha sacado el flic. {{NOMBRE}} mejora; Luciana no."
    );
  });
  it.each([
    ["Ștefania Popa", "Stefania y Ștefania"], ["Ionuț Bălan", "ionut Balan"], ["Åsa Lind", "asa"], ["Ana-María Gil", "Ana-María"], ["Li Wang", "li"], ["Lucía Gil", "Luci\u0301a"],
  ])("hides %s as people type it", (name, typed) => expect(maskName(typed, name, "#").replace(/[# y]/gu, "")).toBe(""));
  it("hides her surnames right after her name, also in lower case", () => {
    expect(maskName("alma ruiz de la fuente ya saca el flic", "Alma Ruiz de la Fuente", "#")).toBe("# ya saca el flic");
    expect(maskName("maría josé mejora", "María José Gil", "#")).toBe("# mejora");
    expect(maskName("ya le sale a alma y la rueda también", "Alma Rueda", "#")).toBe("ya le sale a # y la rueda también");
  });
  it("a word of the hall is not a surname", () => {
    expect(maskName("en barra la rueda se le va a alma. Alma Rueda mejora", "Alma Rueda", "#")).toBe("en barra la rueda se le va a #. # mejora");
  });
  it("hides the club however it is typed", () => {
    expect(maskPhrase("el CLUB  gimnasia áurea cierra el lunes. Club Gimnasia Marbella no", "Club Gimnasia Aurea", "#")).toBe("el # cierra el lunes. Club Gimnasia Marbella no");
  });
});

describe("The list that comes back", () => {
  const text = "PEQUES:\nAna García 12/03/2015 tel 612345678\nLucía Pérez, 3 de abril de 2016\nhola a todas!!\nVera";
  const source = prepareList(text);
  const row = (n: string, a: string, f: string | null = null, g: string | null = null) => ({ n, a, f, g });

  it("sends no phone and no date", () => {
    expect(source.text).not.toMatch(/612345678|2015|2016/u);
  });
  it("the hour and the author of a WhatsApp message are not hers", () => {
    const chat = prepareList("[12/9/26, 17:33] Marta coach: Lucía Vega, Triana Soto\n12/9/26, 17:35 - Marta coach: Julia Campos 02/03/2016");
    expect(chat.text).toBe("Lucía Vega, Triana Soto\nJulia Campos {{FECHA1}}");
  });
  it("puts each date back with who has it on her line", () => {
    const tidy = tidyList({ rows: [row("Ana", "García", "{{FECHA1}}", "Peques"), row("Lucía", "Pérez", "{{FECHA2}}", "Peques"), row("Vera", "", null, "Peques")] }, source);
    expect(tidy.table.split("\n")).toEqual([
      "Nombre\tApellidos\tFecha de nacimiento\tGrupo", "Ana\tGarcía\t12/03/2015\tPeques", "Lucía\tPérez\t3/4/2016\tPeques", "Vera\t\t\tPeques",
    ]);
    expect(tidy).toMatchObject({ rows: 3, dropped: 0, datesDropped: 0, unread: ["hola a todas!!"] });
  });
  it("drops swapped, repeated and invented dates", () => {
    const tidy = tidyList({ rows: [row("Ana", "García", "{{FECHA2}}"), row("Lucía", "Pérez", "{{FECHA2}}"), row("Vera", "", "{{FECHA2}}"), row("Ana", "García", "12/03/2015")] }, source);
    expect(tidy.table.match(/2016/gu)).toHaveLength(1);
    expect(tidy.table).toContain("Lucía\tPérez\t3/4/2016");
    expect(tidy.datesDropped).toBe(3);
  });
  it("leaves out a gymnast that is not in the text, and says which lines gave nobody", () => {
    const tidy = tidyList({ rows: [row("Marta", "López"), row("Ana", "García Ruiz"), row("{{DATO3}}", ""), row("Vera", "", null, "Academia Sol")] }, source);
    expect(tidy.table).not.toMatch(/Marta|Ruiz|DATO|Sol/u);
    expect(tidy.dropped).toBe(3);
    expect(tidy.unread).toEqual(["PEQUES:", "Ana García 12/03/2015 tel 612345678", "Lucía Pérez, 3 de abril de 2016", "hola a todas!!"]);
  });
  it("one cell is one cell", () => {
    expect(tidyList({ rows: [row("Ana\tGarcía\nVera", "")] }, source).table.split("\n")).toHaveLength(2);
  });
  it("asks for the legal basis first and refuses what does not fit", () => {
    expect(listInputSchema.safeParse({ text: "Ana García" }).success).toBe(false);
    expect(listInputSchema.safeParse({ text: "Ana García", legalBasisConfirmed: true }).success).toBe(true);
    expect(listInputSchema.safeParse({ text: "Ana\n".repeat(151), legalBasisConfirmed: true }).success).toBe(false);
    expect(listInputSchema.safeParse({ text: "Ana García", legalBasisConfirmed: true, organizationId: "x" }).success).toBe(false);
  });
});

describe("The photo", () => {
  const segment = (marker: number, body: number[]) => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const frame = (height: number, width: number) => segment(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, 3, 0, 0, 0]);
  const jpeg = (...segments: number[][]) => Uint8Array.from([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
  const jfif = segment(0xe0, [0x4a, 0x46, 0x49, 0x46, 0]);

  const ascii = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
  const colour = segment(0xe2, [...ascii("ICC_PROFILE\0"), 1, 1, 0, 0]);

  it("passes as the browser redraws it, with its colour profile", () => {
    expect(isPlainJpeg(jpeg(jfif, frame(1200, 1600)))).toBe(true);
    expect(isPlainJpeg(jpeg(jfif, colour, frame(1200, 1600)))).toBe(true);
  });
  it.each([
    ["with the place where it was taken", jpeg(jfif, segment(0xe1, [0x45, 0x78, 0x69, 0x66]), frame(10, 10))],
    ["with another picture inside", jpeg(jfif, segment(0xe2, ascii("MPF\0xxxxxxxxxxxx")), frame(10, 10))],
    ["with something after its end", Uint8Array.from([...jpeg(jfif, frame(10, 10)), ...jpeg(jfif, frame(10, 10))])],
    ["with the place hidden in the picture", Uint8Array.from([0xff, 0xd8, ...frame(10, 10), 0xff, 0xda, 0, 2, 1, 0xff, 0xe1, 0, 4, 1, 1, 0xff, 0xd9])],
    ["with a comment", jpeg(segment(0xfe, [65]), frame(10, 10))],
    ["too big inside", jpeg(jfif, frame(30_000, 30_000))],
    ["that is a PNG", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4])],
    ["that is an SVG", new TextEncoder().encode("<svg onload='x'/>")],
    ["cut", Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 200])],
    ["empty", new Uint8Array()],
  ])("does not pass %s", (_name, bytes) => expect(isPlainJpeg(bytes)).toBe(false));
});

describe("The drafts that come back", () => {
  const source = mask("El lunes no hay clase. Dudas al 612345678", { dates: false, addresses: false });
  it("puts back her phone and the name of the club", () => {
    expect(readNotice({ title: "El lunes no hay clase", body: "Hola, familias. Dudas al {{DATO1}}.\n{{CLUB}}" }, source, "Club Sol")).toEqual({
      title: "El lunes no hay clase", body: `Hola, familias. Dudas al 612345678.\nClub Sol\n\n${AI_LINE}`,
    });
  });
  it.each([
    "Paga en https://pago.example/x", "Entra en zaltyko-pagos.com", "Llama al 699 111 222", "Escribe a otra@example.com", "Ingresa en ES91 2100 0418 4502 0005 1332", "Datos: {{DATO7}}", "ht\u200Btps://evil.example/x", "paypal.me/x", "Mira bit.do/x", "pagos.online/x", "Entra en clubsol.es.evil.top", "Paga aquí…pagos.online/x", "Paga ...pagos.online/x", "@pagos.online/x", "a.b.c.d.e.f.g.pagos.online/x", "pagos。online/x", "Llama al ６９９１１１２２２", "a".repeat(2001), "",
  ])("refuses a body with something she did not write: %s", (body) => {
    expect(readNotice({ title: "Aviso", body }, source, "Club Sol")).toBeNull();
  });
  it("lets her own link through", () => {
    expect(bringsContacts("Apúntate en clubsol.es/navidad.", "enlace https://www.clubsol.es/navidad")).toBe(false);
    expect(bringsContacts("Apúntate en sol.es.", "enlace clubsol.es")).toBe(true);
    expect(bringsContacts("A las 11.30, con el maillot. El 12.01 no hay clase.", "")).toBe(false);
  });
  it("takes out what cannot be seen", () => {
    expect(readNotice({ title: "Avi\u202Eso", body: "Hola\u200B, familias" }, source, "Sol")).toMatchObject({ title: "Aviso", body: `Hola, familias\n\n${AI_LINE}` });
  });
  it("a note has her name back and never speaks of her body", () => {
    const own = { sent: "{{NOMBRE}} saca el flic", restore: (value: string) => value };
    expect(readProgressNote({ body: "{{NOMBRE}} ya saca el flic." }, own, "Lucía")).toEqual({ body: "Lucía ya saca el flic." });
    expect(readProgressNote({ body: "{{NOMBRE}} tiene que adelgazar." }, own, "Lucía")).toBeNull();
  });
  it("points at the numbers nobody gave", () => {
    expect(newNumbers("El sábado 20 a las 11:30, 15 €", "sábado 20 a las 11:30")).toEqual(["15"]);
    expect(newNumbers("a las 09:00", "a las 9")).toEqual([]);
  });
});
