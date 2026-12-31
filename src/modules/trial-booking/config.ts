import { isClubRulesEnabled } from "@/modules/club-rules/config";

/**
 * The trial that a family books by itself (docs/producto/reservar-prueba.md). Server-only. It reads the rules of the club, so it needs their
 * switch too, and the table of docs/deployment/candidates/20261231150000_trial_bookings_candidate.sql. Off, the form that asks for a trial is
 * the one of always.
 */
export const TRIAL_BOOKING_FLAG = "ZALTYKO_TRIAL_BOOKING_ENABLED";
export const isTrialBookingEnabled = (env: Readonly<Record<string, string | undefined>> = process.env): boolean =>
  env[TRIAL_BOOKING_FLAG] === "true" && isClubRulesEnabled(env);
