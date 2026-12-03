import gaf2026 from "../data/federation/rfeg-2026/gaf.json";
import gam2026 from "../data/federation/rfeg-2026/gam.json";
import gaf2027 from "../data/federation/rfeg-2027/gaf.json";
import gam2027 from "../data/federation/rfeg-2027/gam.json";
import { SKILL_APPARATUS, type SkillApparatus, type SkillDiscipline } from "./skill-levels";

export type FederationTemplate = {
  key: string;
  edition: string;
  discipline: SkillDiscipline;
  name: string;
  description: string;
  sourceTitle: string;
  sourceCheckedOn: string;
  sourceDocumentDate: string;
  levels: Array<{
    name: string;
    page: number;
    requirements: Array<{
      apparatus: SkillApparatus | null;
      sourceApparatus: string;
      page: number;
      fact: string;
      elementKey: string | null;
    }>;
  }>;
};

const knownApparatus = new Set<string>(SKILL_APPARATUS);

type FederationTemplateFile = {
  key: string;
  edition: string;
  sourceDocument: string;
  consultedOn: string;
  documentDate: string;
  levels: Array<{
    name: string;
    page: number;
    requirements: Array<{
      apparatus: string | null;
      sourceApparatus?: string | null;
      page?: number | null;
      fact: string;
      elementKey?: string | null;
    }>;
  }>;
};

function normalize(data: FederationTemplateFile, discipline: SkillDiscipline): FederationTemplate {
  const year = data.edition.replace(/^rfeg-/, "");
  return {
    key: data.key,
    edition: data.edition,
    discipline,
    name: `${discipline === "artistic_female" ? "GAF" : "GAM"} · RFEG Base ${year}`,
    description: `${data.sourceDocument}; edición ${year}. Importada como copia editable.`,
    sourceTitle: data.sourceDocument,
    sourceCheckedOn: data.consultedOn,
    sourceDocumentDate: data.documentDate,
    levels: data.levels.map((level) => ({
      name: level.name,
      page: level.page,
      requirements: level.requirements.map((requirement) => ({
        apparatus: requirement.apparatus && knownApparatus.has(requirement.apparatus)
          ? (requirement.apparatus as SkillApparatus)
          : null,
        sourceApparatus: requirement.sourceApparatus ?? "",
        page: requirement.page ?? level.page,
        fact: requirement.fact,
        elementKey: requirement.elementKey ?? null,
      })),
    })),
  };
}

// Newest edition first: the import form preselects the first entry.
export const RFEG_FEDERATION_TEMPLATES: readonly FederationTemplate[] = [
  normalize(gaf2027, "artistic_female"),
  normalize(gam2027, "artistic_male"),
  normalize(gaf2026, "artistic_female"),
  normalize(gam2026, "artistic_male"),
];

export function findFederationTemplate(key: string): FederationTemplate | null {
  return RFEG_FEDERATION_TEMPLATES.find((template) => template.key === key) ?? null;
}

export function federationTemplateSummaries() {
  return RFEG_FEDERATION_TEMPLATES.map(({ key, name, discipline, description, levels }) => ({
    key,
    name,
    discipline,
    description,
    levelCount: levels.length,
    elementCount: levels.reduce((count, level) => count + level.requirements.length, 0),
    sourceTitle: RFEG_FEDERATION_TEMPLATES.find((template) => template.key === key)?.sourceTitle ?? "",
  }));
}

export function isValidFederationTemplate(template: FederationTemplate): boolean {
  return template.levels.length > 0 && template.levels.every((level) =>
    level.page > 0 && level.requirements.length > 0 && level.requirements.every((requirement) =>
      requirement.page > 0 && requirement.fact.length > 0 &&
      (!requirement.apparatus || knownApparatus.has(requirement.apparatus))
    )
  );
}
