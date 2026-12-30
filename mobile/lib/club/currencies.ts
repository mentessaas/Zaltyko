/* Copy of src/modules/organizations/domain/currencies.ts: edit it there and run `npm run sync:club`. */
/**
 * The currencies a club can keep its fees in. Nothing is converted: every club
 * has one. Pure, for the forms and for the server.
 *
 * `scale` is roughly how many units make a euro, rounded up, and only sets how
 * high an amount can be before it is taken for a typo: five thousand is a lot of
 * euros and hardly one in Colombian pesos.
 */
export const CURRENCIES = {
  EUR: { label: "Euro (EUR)", locale: "es-ES", scale: 1 },
  MXN: { label: "Peso mexicano (MXN)", locale: "es-MX", scale: 20 },
  USD: { label: "Dólar estadounidense (USD)", locale: "es-US", scale: 1 },
  ARS: { label: "Peso argentino (ARS)", locale: "es-AR", scale: 2_000 },
  BOB: { label: "Boliviano (BOB)", locale: "es-BO", scale: 15 },
  BRL: { label: "Real brasileño (BRL)", locale: "pt-BR", scale: 10 },
  CAD: { label: "Dólar canadiense (CAD)", locale: "en-CA", scale: 2 },
  CLP: { label: "Peso chileno (CLP)", locale: "es-CL", scale: 1_200 },
  COP: { label: "Peso colombiano (COP)", locale: "es-CO", scale: 4_000 },
  CRC: { label: "Colón costarricense (CRC)", locale: "es-CR", scale: 700 },
  CUP: { label: "Peso cubano (CUP)", locale: "es-CU", scale: 500 },
  DOP: { label: "Peso dominicano (DOP)", locale: "es-DO", scale: 80 },
  GTQ: { label: "Quetzal (GTQ)", locale: "es-GT", scale: 10 },
  HNL: { label: "Lempira (HNL)", locale: "es-HN", scale: 30 },
  NIO: { label: "Córdoba (NIO)", locale: "es-NI", scale: 45 },
  PEN: { label: "Sol (PEN)", locale: "es-PE", scale: 5 },
  PYG: { label: "Guaraní (PYG)", locale: "es-PY", scale: 4_000 },
  UYU: { label: "Peso uruguayo (UYU)", locale: "es-UY", scale: 50 },
} as const satisfies Record<string, { label: string; locale: string; scale: number }>;
export type ClubCurrency = keyof typeof CURRENCIES;

const known = (currency: string) => (Object.hasOwn(CURRENCIES, currency) ? CURRENCIES[currency as ClubCurrency] : null);
export const localeOf = (currency: string) => known(currency)?.locale ?? "es-ES";

/** What fits in the columns of the database (`integer`), whatever the currency. */
export const HARD_MAX_CENTS = 2_000_000_000;
/** The limit written for euros, in this currency. */
export const maxCentsIn = (currency: string, euros: number) => Math.min(euros * (known(currency)?.scale ?? 1), HARD_MAX_CENTS);

/** The one each country uses. Only proposed: a club may keep its accounts in another. */
const BY_COUNTRY: Readonly<Record<string, ClubCurrency>> = {
  AR: "ARS", BO: "BOB", BR: "BRL", CA: "CAD", CL: "CLP", CO: "COP", CR: "CRC", CU: "CUP", DO: "DOP", EC: "USD", GT: "GTQ", HN: "HNL",
  NI: "NIO", PA: "USD", PE: "PEN", PR: "USD", PY: "PYG", SV: "USD", US: "USD", UY: "UYU", VE: "USD",
  AD: "EUR", AT: "EUR", BE: "EUR", CY: "EUR", DE: "EUR", EE: "EUR", FI: "EUR", FR: "EUR", GR: "EUR", HR: "EUR", IE: "EUR", IT: "EUR",
  LT: "EUR", LU: "EUR", LV: "EUR", MT: "EUR", NL: "EUR", PT: "EUR", SI: "EUR", SK: "EUR",
};
export const currencyOfCountry = (code: string): ClubCurrency | null => (Object.hasOwn(BY_COUNTRY, code) ? BY_COUNTRY[code]! : null);
