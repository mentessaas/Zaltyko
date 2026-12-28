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
 * number of its own cannot be mistaken for anything else; in the others the prefix has to be written.
 */
const INSIDE: Readonly<Record<string, readonly [prefix: string, whole: RegExp, withPrefix?: RegExp]>> = {
  ES: ["34", /^[6-9]\d{8}$/u],
  MX: ["52", /^[1-9]\d{9}$/u],
  CO: ["57", /^[36]\d{9}$/u],
  CL: ["56", /^[2-9]\d{8}$/u],
  // A landline of Peru could be anything without its prefix; with it, it is whole.
  PE: ["51", /^9\d{8}$/u, /^(?:9\d{8}|[1-8]\d{7})$/u],
};

/**
 * A telephone as people write it in a list («612 34 56 78», «0034 612…», two in the same cell), with the prefix it is stored with.
 * `country` is the one the club has said it is in. Null when the number is not whole: nothing is made up.
 */
export function readWrittenPhone(written: string, country: string | null): string | null {
  for (const one of written.split(/[/;,|]|\s[yo]\s/u)) {
    // Mexico wrote its mobiles «+52 1 55…» until 2019: that 1 is no longer dialled.
    const number = one.replace(/[\s().\-–]/gu, "").replace(/^00/u, "+").replace(/^\+521(?=\d{10}$)/u, "+52");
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
