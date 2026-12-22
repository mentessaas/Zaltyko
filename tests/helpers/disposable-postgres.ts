/**
 * Guard shared by PostgreSQL suites that write. They run in the GitHub
 * "Postgres integration" job or, with ZALTYKO_PG_LOCAL_DISPOSABLE=1, against a
 * throwaway local container. Never against a linked project, and never against
 * the default ports of a local Supabase or PostgreSQL that somebody uses.
 */
const inGithub = process.env.GITHUB_ACTIONS === "true" && process.env.RUNNER_OS === "Linux";
const inLocalContainer = process.env.ZALTYKO_PG_LOCAL_DISPOSABLE === "1";

export const disposablePgEnabled =
  process.env.ZALTYKO_PG_INTEGRATION === "1" &&
  process.env.NODE_ENV === "test" &&
  (inGithub || inLocalContainer);

export function assertDisposablePostgres(): void {
  const connection = process.env.ZALTYKO_PG_INTEGRATION_DATABASE_URL;
  let target: URL;
  try {
    target = new URL(connection ?? "");
  } catch {
    throw new Error("The disposable PostgreSQL target is invalid");
  }
  if (
    !disposablePgEnabled ||
    !["postgres:", "postgresql:"].includes(target.protocol) ||
    !["127.0.0.1", "localhost", "::1", "[::1]"].includes(target.hostname) ||
    target.username !== "supabase_admin" ||
    !target.port ||
    (!inGithub && ["5432", "54322"].includes(target.port)) ||
    target.pathname !== "/postgres" ||
    [process.env.DATABASE_URL, process.env.DATABASE_URL_POOL, process.env.DATABASE_URL_DIRECT].some(
      (value) => value !== connection
    )
  ) {
    throw new Error("A disposable loopback PostgreSQL is required");
  }
  for (const name of [
    "SUPABASE_ACCESS_TOKEN",
    "SUPABASE_DB_PASSWORD",
    "SUPABASE_DB_URL",
    "SUPABASE_PROJECT_REF",
    "SUPABASE_SERVICE_ROLE_KEY",
    "E2E_TARGET_SUPABASE_PROJECT_REF",
    "STRIPE_SAAS_TEST_SECRET_KEY",
    "STRIPE_SAAS_LIVE_SECRET_KEY",
    "VERCEL_TOKEN",
  ]) {
    if (process.env[name]) throw new Error("External credentials are forbidden");
  }
}
