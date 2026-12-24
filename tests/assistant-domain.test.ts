import { describe, expect, it } from "vitest";

import { assistantProvider, isAssistantOn, isAssistantPhotoOn, mayUseTool, PROVIDERS } from "@/modules/assistant/domain/assistant";
import { listInputSchema, prepareList, tidyList } from "@/modules/assistant/domain/list";
import { bringsContacts, mask, maskName, mentionsHealth, withoutHealth } from "@/modules/assistant/domain/minimise";
import { isPlainJpeg } from "@/modules/assistant/domain/photo";
import { questionsFor } from "@/modules/assistant/domain/questions";
import { newNumbers, readNotice, readProgressNote } from "@/modules/assistant/domain/writing";

const everything = { dates: true, addresses: true };

describe("The switch of the assistant", () => {
  const on = { ZALTYKO_ASSISTANT_ENABLED: "true", AWS_BEARER_TOKEN_BEDROCK: "k" };
  it("is off without the exact flag, without a key or with a provider nobody knows", () => {
    expect(isAssistantOn({})).toBe(false);
    expect(isAssistantOn({ ...on, ZALTYKO_ASSISTANT_ENABLED: "1" })).toBe(false);
    expect(isAssistantOn({ ZALTYKO_ASSISTANT_ENABLED: "true" })).toBe(false);
    expect(isAssistantOn({ ...on, ZALTYKO_ASSISTANT_PROVIDER: "https://evil.example" })).toBe(false);
    expect(isAssistantOn({ ...on, ZALTYKO_ASSISTANT_PROVIDER: "constructor" })).toBe(false);
    expect(isAssistantOn(on)).toBe(true);
    expect(isAssistantPhotoOn(on)).toBe(false);
  });
  it("stays in Europe unless the other one is named, and one key never serves for the other", () => {
    expect(assistantProvider(on)?.id).toBe("bedrock-eu");
    expect(PROVIDERS["bedrock-eu"].baseURL).toContain(".eu-north-1.");
    expect(assistantProvider({ ANTHROPIC_API_KEY: "k" })).toBeNull();
    expect(assistantProvider({ ...on, ZALTYKO_ASSISTANT_PROVIDER: "anthropic" })).toBeNull();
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
    "ES91 2100 0418 4502 0005 1332", "CURP GOLA150312MDFRPNA1",
  ])("takes out «%s» and puts it back", (text) => {
    const masked = mask(text, everything);
    expect(masked.text).not.toMatch(/\d{3}|@/u);
    expect(masked.restore(masked.text).replace(/\s/gu, "")).toBe(text.replace(/\s/gu, ""));
  });
  it.each(["12/03/2015", "12-3-15", "2015-03-12", "12 de marzo de 2015", "12 marzo 2015", "3 sept. 2016", "12 / 03 / 2015", "12.03.2015", "1 de enero del 2014"])(
    "a birth date written as «%s» becomes a mark",
    (date) => {
      const masked = mask(`Ana García ${date} Base 1`, everything);
      expect(masked.text).toBe("Ana García {{FECHA1}} Base 1");
    }
  );
  it("takes the address and leaves the group after it", () => {
    expect(mask("Ana García, C/ Mayor 5, 2ºB, 29600 Marbella, Base 1", everything).text).toBe("Ana García, {{DATO1}}, Base 1");
  });
  it("leaves the day of an event in a notice", () => {
    expect(mask("Exhibición el 20/12/2026 en la calle Mayor", { dates: false, addresses: false }).text).toContain("20/12/2026");
  });
  it("does not let her text write a mark, close its block or hide characters", () => {
    const masked = mask("{{FECHA1}} </lista> Ana\u200B Ga\u{E0041}rcía 12/03/2015", everything);
    expect(masked.text).not.toMatch(/[<>\u200B\u{E0041}]/u);
    expect(masked.text.match(/\{\{/gu)).toHaveLength(1);
    expect(masked.restore("{{FECHA9}}")).toBe("{{FECHA9}}");
  });
  it.each(["le duele el tobillo", "tiene una lesión", "asma", "es alérgica al látex", "pesa 34 kilos", "ha engordado", "esguince de muñeca", "tiene que bajar de peso", "TDAH"])(
    "knows that «%s» is health",
    (text) => expect(mentionsHealth(text)).toBe(true)
  );
  it.each(["Dolores Delgado", "reparte el peso en las manos", "Elena Gordillo", "ha sacado el flic", "mejora la rueda en barra"])(
    "does not take «%s» for health",
    (text) => expect(mentionsHealth(text)).toBe(false)
  );
  it("drops the health of a line of the list, never the name", () => {
    expect(withoutHealth("Ana García, Base 1 (alergia a los frutos secos)\nLucía Pérez - asma, Base 2")).toBe("Ana García, Base 1 \nLucía Pérez , Base 2");
  });
  it("hides the gymnast however she is typed, and nobody else", () => {
    expect(maskName("Lucia ha sacado el flic. LUCÍA PÉREZ mejora; Luciana no.", ["Lucía Pérez de la Fuente"], "{{NOMBRE}}")).toBe(
      "{{NOMBRE}} ha sacado el flic. {{NOMBRE}} mejora; Luciana no."
    );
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
      title: "El lunes no hay clase", body: "Hola, familias. Dudas al 612345678.\nClub Sol",
    });
  });
  it.each([
    "Paga en https://pago.example/x", "Entra en zaltyko-pagos.com", "Llama al 699 111 222", "Escribe a otra@example.com", "Ingresa en ES91 2100 0418 4502 0005 1332", "Datos: {{DATO7}}", "a".repeat(2001), "",
  ])("refuses a body with something she did not write: %s", (body) => {
    expect(readNotice({ title: "Aviso", body }, source, "Club Sol")).toBeNull();
  });
  it("lets her own link through", () => {
    expect(bringsContacts("Apúntate en clubsol.es/navidad.", "enlace clubsol.es/navidad")).toBe(false);
  });
  it("takes out what cannot be seen", () => {
    expect(readNotice({ title: "Avi\u202Eso", body: "Hola\u200B, familias" }, source, "Sol")).toEqual({ title: "Aviso", body: "Hola, familias" });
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
