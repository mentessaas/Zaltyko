import { z } from "zod";

/**
 * Normalization of a guardian contact, shared by the contact editor and the
 * athlete import so both accept exactly the same values. Pure: safe to load
 * in the browser.
 */
export type NormalizedOwnerGuardianContact =
  | { success: true; value: string; normalizedValue: string }
  | { success: false; message: string };

/**
 * Contact writes do not trigger delivery or verification. Email is normalized
 * for matching; phone numbers must already be explicit E.164 values rather
 * than guessing a country code from an academy or browser locale.
 */
export function normalizeOwnerGuardianContact(
  kind: "email" | "phone",
  value: string
): NormalizedOwnerGuardianContact {
  const trimmed = value.trim();
  if (kind === "email") {
    const normalizedValue = trimmed.toLowerCase();
    if (
      normalizedValue.length > 254 ||
      !z.string().email().safeParse(normalizedValue).success
    ) {
      return { success: false, message: "Indica un correo válido de hasta 254 caracteres." };
    }
    return { success: true, value: normalizedValue, normalizedValue };
  }

  if (!/^\+[1-9]\d{7,14}$/u.test(trimmed)) {
    return {
      success: false,
      message: "Indica el teléfono completo con prefijo internacional en formato E.164.",
    };
  }
  return { success: true, value: trimmed, normalizedValue: trimmed };
}

/**
 * How the telephones of a country are written inside it: its prefix, and what a whole number looks like. Only countries where a
 * number of its own cannot be mistaken for anything else; in the others the prefix has to be written. Argentina is one of them: its
 * mobiles need a 9 after the prefix that nobody writes, and a landline looks the same.
 */
/** Ten figures: neither the area nor the number begin with 0 or 1. */
const NORTH = /^[2-9]\d{2}[2-9]\d{6}$/u;
const INSIDE: Readonly<Record<string, readonly [prefix: string, whole: RegExp, withPrefix?: RegExp]>> = {
  ES: ["34", /^[6-9]\d{8}$/u],
  MX: ["52", /^[1-9]\d{9}$/u],
  CO: ["57", /^[36]\d{9}$/u],
  CL: ["56", /^[2-9]\d{8}$/u],
  // A landline of Peru could be anything without its prefix; with it, it is whole.
  PE: ["51", /^9\d{8}$/u, /^(?:9\d{8}|[1-8]\d{7})$/u],
  US: ["1", NORTH],
  CA: ["1", NORTH],
  PR: ["1", NORTH],
  DO: ["1", NORTH],
  // From here, only mobiles without the prefix: a landline is shorter or looks like one of another place.
  EC: ["593", /^9\d{8}$/u, /^\d{8,9}$/u],
  VE: ["58", /^4[12]\d{8}$/u, /^\d{10}$/u],
  UY: ["598", /^9\d{7}$/u, /^\d{8}$/u],
  PY: ["595", /^9\d{8}$/u, /^\d{8,9}$/u],
  BO: ["591", /^[67]\d{7}$/u, /^\d{8}$/u],
  CU: ["53", /^[56]\d{7}$/u, /^\d{8}$/u],
  // Eight figures and no code of area.
  CR: ["506", /^[2-8]\d{7}$/u],
  GT: ["502", /^[2-7]\d{7}$/u],
  SV: ["503", /^[2-7]\d{7}$/u],
  HN: ["504", /^[2-9]\d{7}$/u],
  NI: ["505", /^[2-8]\d{7}$/u],
  PA: ["507", /^6\d{7}$/u, /^\d{7,8}$/u],
};
/** Where a number is dialled inside the country with a 0 before it, that goes away with the prefix. */
const WITH_ZERO: ReadonlySet<string> = new Set(["EC", "PY", "UY", "VE"]);

/**
 * A telephone as people write it in a list («612 34 56 78», «0034 612…», two in the same cell), with the prefix it is stored with.
 * `country` is the one the club has said it is in. Null when the number is not whole: nothing is made up.
 */
export function readWrittenPhone(text: string, country: string | null): string | null {
  for (const one of text.split(/[/;,|]|\s[yo]\s/u)) {
    // Mexico wrote its mobiles «+52 1 55…» until 2019: that 1 is no longer dialled.
    const written = one.replace(/[\s().\-–]/gu, "").replace(/^00/u, "+").replace(/^\+521(?=\d{10}$)/u, "+52");
    const number = country && WITH_ZERO.has(country) ? written.replace(/^0/u, "") : written;
    const inside = country ? INSIDE[country] : undefined;
    const whole = inside?.[1].test(number)
      ? `+${inside[0]}${number}`
      : inside && number.startsWith(inside[0]) && inside[1].test(number.slice(inside[0].length))
        ? `+${number}`
        : number;
    // With the prefix of this country the rest has to be whole too: «+34 61234567» lacks a figure.
    const short = inside && whole.startsWith(`+${inside[0]}`) && !(inside[2] ?? inside[1]).test(whole.slice(inside[0].length + 1));
    if (!short && normalizeOwnerGuardianContact("phone", whole).success) return whole;
  }
  return null;
}
