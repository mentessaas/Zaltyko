import { describe, expect, it } from "vitest";

import {
  ageInSeason,
  categoriesFor,
  DISCIPLINES,
  getDiscipline,
  recommendedWomenBaseLevels,
  yearsLabel,
  type DisciplineId,
} from "@/lib/rfeg/categories-2027";

/** «competition → category names» for one year of birth. */
const open = (id: DisciplineId, year: number) =>
  Object.fromEntries(categoriesFor(id, year).map(({ competition, categories }) => [competition.name, categories.map(({ name }) => name)]));

/** The years of each table, written again by hand from the official PDFs (24-12-2026). */
const TABLES: Record<DisciplineId, Record<string, Record<string, string>>> = {
  gaf: {
    "Campeonato de España (Vía Olímpica)": {
      "Pre-Benjamín VO1": "2019 a 2021", "Benjamín VO2": "2018 a 2021", "Pre-Alevín VO3": "2017 a 2021",
      "Alevín VO4": "2016 a 2021", "Infantil VO5": "2015 a 2021", "Pre-Juvenil VO6": "2014 a 2021",
      "Juvenil VO7": "2013 a 2014", "Sénior VO8": "2012 y anteriores", "Júnior VO9": "2012 a 2013",
      "Sénior Élite VO10": "2011 y anteriores",
    },
  },
  gam: {
    "Campeonato de España": {
      Benjamín: "2018 a 2020", Alevín: "2016 a 2020", Infantil: "2014 a 2020", Cadete: "2012 a 2020",
      Juvenil: "2010 a 2020", Sénior: "2011 y anteriores", Júnior: "2009 a 2012", "Sénior Élite": "2009 y anteriores",
    },
    "Campeonato Nacional Base": {
      "Base 1": "2018 a 2020", "Base 2": "2016 a 2020", "Base 3": "2014 a 2020", "Base 4": "2011 a 2020", "Base 5": "2008 a 2020",
    },
  },
  gr: {
    "Campeonato Nacional Base Individual": {
      Prebenjamín: "2019", Benjamín: "2018", "Alevín 2017": "2017", "Alevín 2016": "2016", "Infantil 2015": "2015",
      "Infantil 2014": "2014", "Cadete 2013": "2013", "Cadete 2012": "2012", "Juvenil 2011-2010": "2010 a 2011",
      "Juvenil 2009-2008": "2008 a 2009", "Juvenil 2007 y anteriores": "2007 y anteriores",
    },
    "Copa Base Individual": {
      Prebenjamín: "2019", Benjamín: "2018", Alevín: "2016 a 2017", Infantil: "2014 a 2015", Cadete: "2012 a 2013",
      Juvenil: "2011 y anteriores",
    },
    "Conjuntos de base (Campeonato Nacional y Copa)": {
      Prebenjamín: "2019 a 2020", Benjamín: "2018 a 2019", Alevín: "2016 a 2018", Infantil: "2014 a 2016",
      Cadete: "2012 a 2014", Juvenil: "2012 y anteriores",
    },
    "Campeonato de España Individual": {
      Benjamín: "2018 a 2019", Alevín: "2016 a 2017", Infantil: "2014 a 2015", Júnior: "2012 a 2013",
      Sénior: "2011 y anteriores", "1ª Categoría": "2012 y anteriores", "Júnior Honor": "2012 a 2013",
      Honor: "2011 y anteriores", Máster: "2003 y anteriores",
    },
    "Campeonato de España de Equipos": {
      Benjamín: "2018 a 2019", Alevín: "2016 a 2018", Infantil: "2014 a 2016", Júnior: "2012 a 2014",
      Sénior: "2012 y anteriores", "1ª Categoría": "2013 y anteriores",
    },
    "Campeonato de España de Conjuntos": {
      Benjamín: "2018 a 2019", Alevín: "2016 a 2018", Infantil: "2014 a 2016", Júnior: "2012 a 2014",
      Sénior: "2012 y anteriores", "1ª Categoría": "2013 y anteriores",
    },
  },
  "gr-masculina": {
    "Campeonato Nacional Base Individual Masculino": {
      Prebenjamín: "2019", Benjamín: "2018", Alevín: "2016 a 2017", Infantil: "2014 a 2015", Cadete: "2012 a 2013",
      Juvenil: "2011 y anteriores",
    },
    "Copa Base Individual Masculina": {
      Prebenjamín: "2019", Benjamín: "2018", Alevín: "2016 a 2017", Infantil: "2014 a 2015", Cadete: "2012 a 2013",
      Juvenil: "2011 y anteriores",
    },
    "Conjuntos de base (Campeonato Nacional y Copa)": {
      Prebenjamín: "2019 a 2020", Benjamín: "2018 a 2019", Alevín: "2016 a 2018", Infantil: "2014 a 2016",
      Cadete: "2012 a 2014", Juvenil: "2012 y anteriores",
    },
    "Campeonato de España Individual Masculino": {
      Benjamín: "2018 a 2019", Alevín: "2016 a 2017", Infantil: "2014 a 2015", Júnior: "2012 a 2013",
      Sénior: "2011 y anteriores", "1ª Categoría": "2012 y anteriores", Máster: "2003 y anteriores",
    },
    "Campeonato de España de Conjuntos": {
      Benjamín: "2018 a 2019", Alevín: "2016 a 2018", Infantil: "2014 a 2016", Júnior: "2012 a 2014",
      Sénior: "2012 y anteriores", "1ª Categoría": "2013 y anteriores",
    },
  },
};

describe("RFEG 2027 categories by year of birth", () => {
  it.each(DISCIPLINES.map(({ id }) => id))("%s has the years of the official tables", (id) => {
    const data = Object.fromEntries(
      getDiscipline(id).competitions.map(({ name, categories }) => [
        name,
        Object.fromEntries(categories.map((category) => [category.name, yearsLabel(category)])),
      ])
    );
    expect(data).toEqual(TABLES[id]);
  });

  it("women's artistic: closed ages from Juvenil on, «hasta» below", () => {
    const name = "Campeonato de España (Vía Olímpica)";
    expect(open("gaf", 2013)[name]).toEqual(["Juvenil VO7", "Júnior VO9"]);
    expect(open("gaf", 2012)[name]).toEqual(["Sénior VO8", "Júnior VO9"]);
    expect(open("gaf", 2014)[name]).toEqual(["Pre-Juvenil VO6", "Juvenil VO7"]);
    expect(open("gaf", 2018)[name]).toEqual([
      "Benjamín VO2", "Pre-Alevín VO3", "Alevín VO4", "Infantil VO5", "Pre-Juvenil VO6",
    ]);
  });

  it("men's artistic: Base stops at 19 years and 18 is a year of its own", () => {
    expect(open("gam", 2008)["Campeonato Nacional Base"]).toEqual(["Base 5"]);
    expect(open("gam", 2007)["Campeonato Nacional Base"]).toEqual([]);
    expect(open("gam", 2009)["Campeonato de España"]).toEqual(["Sénior", "Júnior", "Sénior Élite"]);
  });

  it("rhythmic: born in 2020 she can only be in a base group", () => {
    expect(open("gr", 2020)).toEqual({
      "Campeonato Nacional Base Individual": [],
      "Copa Base Individual": [],
      "Conjuntos de base (Campeonato Nacional y Copa)": ["Prebenjamín"],
      "Campeonato de España Individual": [],
      "Campeonato de España de Equipos": [],
      "Campeonato de España de Conjuntos": [],
    });
  });

  it.each(DISCIPLINES)("$id admits nobody younger than the regulations, and somebody of the last year", ({ id, youngestAllowed }) => {
    const total = (year: number) => categoriesFor(id, year).flatMap(({ categories }) => categories).length;
    expect(total(youngestAllowed)).toBeGreaterThan(0);
    expect(total(youngestAllowed + 1)).toBe(0);
  });

  it("recommends a women's base level by the age of the season", () => {
    const byAge = (age: number) => recommendedWomenBaseLevels(2027 - age);
    expect(ageInSeason(2021)).toBe(6);
    expect(byAge(5)).toEqual([]);
    expect([6, 7, 8, 9, 10, 11, 12].map(byAge)).toEqual([[1], [2], [3], [4], [5], [6], [7]]);
    expect(byAge(13)).toEqual([8]);
    expect(byAge(14)).toEqual([8, 9]);
    expect(byAge(15)).toEqual([8, 9, 10]);
    expect(byAge(30)).toEqual([8, 9, 10]);
  });

  it("every table names its official document over HTTPS and its page", () => {
    for (const { source, competitions } of DISCIPLINES) {
      expect(source.url).toMatch(/^https:\/\/rfegimnasia\.es\/wp-content\/uploads\/2026\/11\/[^/]+2027[^/]*\.pdf$/);
      for (const { page } of competitions) expect(page).toMatch(/^\d/);
    }
  });
});
