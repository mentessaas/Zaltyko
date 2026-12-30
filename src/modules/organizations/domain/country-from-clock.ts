import { ADMINISTRATIVE_MARKET_REGISTRY } from "./administrative-market-capabilities";
import { COUNTRY_OPTIONS } from "./country-catalog";

/** Names of before that some browsers still give. */
const RENAMED: Readonly<Record<string, string>> = {
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Catamarca": "America/Argentina/Catamarca",
  "America/Cordoba": "America/Argentina/Cordoba",
  "America/Jujuy": "America/Argentina/Jujuy",
  "America/Mendoza": "America/Argentina/Mendoza",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Louisville": "America/Kentucky/Louisville",
  "Mexico/General": "America/Mexico_City",
};

/**
 * The country of the clock of her phone, to begin with it chosen. It never
 * leaves the browser and she can change it. Null when the clock does not say.
 */
export function countryFromClock(clock: string | undefined): { code: string; timezone: string } | null {
  if (!clock) return null;
  const timezone = RENAMED[clock] ?? clock;
  for (const { countryCode, timezones } of Object.values(ADMINISTRATIVE_MARKET_REGISTRY)) {
    if ((timezones as readonly string[]).includes(timezone)) return { code: countryCode, timezone };
  }
  const country = COUNTRY_OPTIONS.find(({ timezones }) => timezones.includes(timezone));
  return country ? { code: country.code, timezone } : null;
}
