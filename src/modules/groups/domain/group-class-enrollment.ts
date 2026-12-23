/**
 * Server flag, off by default. With it off nothing reads or writes the link
 * between groups and classes: joining a group behaves exactly as before and
 * the new routes answer 503.
 */
export const GROUP_CLASS_ENROLLMENT_ENV_FLAG = "ZALTYKO_GROUP_CLASS_ENROLLMENT_ENABLED";

export function isGroupClassEnrollmentEnabled(
  env: Readonly<Record<string, string | undefined>> = process.env
): boolean {
  return env[GROUP_CLASS_ENROLLMENT_ENV_FLAG] === "true";
}

/** Most pairs (gymnast, class) one confirmation may enroll. */
export const MAX_GROUP_CLASS_CONFIRMATION = 100;
/** Most pairs one proposal lists; `truncated` says there are more. */
export const MAX_GROUP_CLASS_PROPOSAL = 500;
export const MAX_CLASSES_PER_GROUP = 50;
