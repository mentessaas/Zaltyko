import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";
import { resolve } from "node:path";

import {
  assertLocalPlaywrightTarget,
  assertLocalSupabasePlaywrightTarget,
} from "./scripts/lib/e2e-sandbox-target";
import { localCliEntrypoint } from "./scripts/lib/local-e2e-preflight";

const isLocalSupabaseRun = process.env.E2E_LOCAL_SUPABASE === "true";

// The isolated local harness passes its own explicit environment. Do not
// hydrate it with workstation credentials from dotenv files.
if (!isLocalSupabaseRun) {
  config({ path: resolve(process.cwd(), ".env.local") });
  config({ path: resolve(process.cwd(), ".env") });
}

const baseURL = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const isCI = Boolean(process.env.CI);
const nextCli = localCliEntrypoint(process.cwd(), "next");
const quoteShellArgument = (value: string) =>
  `'${value.replace(/'/g, "'\\''")}'`;
// Pin the synthetic server to the same validated loopback hostname used by
// the browser. Next constructs the route Request URL from its server hostname;
// leaving it implicit can differ from Origin and correctly fail CSRF guards.
const localServerHostnameArgument = isLocalSupabaseRun
  ? ` --hostname ${quoteShellArgument(new URL(baseURL).hostname)}`
  : "";
const nextServerCommand = `${quoteShellArgument(process.execPath)} ${quoteShellArgument(nextCli)} ${isCI || isLocalSupabaseRun ? "start" : "dev"}${localServerHostnameArgument}`;

const isPublicReadOnlyRun = process.env.E2E_PUBLIC_READ_ONLY === "true";

if (isPublicReadOnlyRun) {
  const targetHost = new URL(baseURL).hostname;
  const allowedReadOnlyHosts = new Set([
    "zaltyko.com",
    "localhost",
    "127.0.0.1",
    "::1",
  ]);
  if (!allowedReadOnlyHosts.has(targetHost)) {
    throw new Error(
      "Read-only public E2E is restricted to Zaltyko production or localhost."
    );
  }
} else if (isLocalSupabaseRun) {
  assertLocalSupabasePlaywrightTarget({
    baseUrl: baseURL,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    databaseUrl: process.env.DATABASE_URL ?? "",
    stripeSecretKey: process.env.STRIPE_SECRET_KEY,
    stripePublishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  });
} else {
  assertLocalPlaywrightTarget({
    baseUrl: baseURL,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    databaseUrl: process.env.DATABASE_URL ?? "",
    databaseUrlPool: process.env.DATABASE_URL_POOL,
    databaseUrlDirect: process.env.DATABASE_URL_DIRECT,
    expectedProjectRef: process.env.E2E_TARGET_SUPABASE_PROJECT_REF,
    stripeSecretKey: process.env.STRIPE_SECRET_KEY,
    stripePublishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  });
}

export default defineConfig({
  testDir: "./tests",
  // Route assertions must allow in-flight browser navigation to settle before reporting missing UI.
  expect: { timeout: 15_000 },
  // Playwright suites use .spec.ts; Vitest contracts use .test.ts and must
  // never be loaded by the Playwright collector.
  testMatch: isPublicReadOnlyRun
    ? "**/e2e-zaltyko-public.spec.ts"
    : "**/*.spec.ts",
  testIgnore: [".claude/**", ".worktrees/**", "node_modules/**"],
  // En CI habilitamos paralelismo para reducir tiempo de ejecucion.
  // The local authenticated suite uses a production build so HMR/chunk
  // recompilation cannot race the login and bootstrap browser flow.
  fullyParallel: isCI,
  workers: isLocalSupabaseRun ? 1 : isCI ? 3 : 1,
  retries: isLocalSupabaseRun ? 0 : isCI ? 2 : 1,
  // Limite de fail-fast para no quemar minutos en CI si el setup falla.
  maxFailures: isCI ? 5 : undefined,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["github" as never],
  ],
  use: {
    baseURL,
    ...(isPublicReadOnlyRun || isLocalSupabaseRun
      ? { serviceWorkers: "block" as const }
      : {}),
    // globals.css scrolls smoothly unless reduced motion is requested. Playwright
    // treats scrolling as instant: it reads the button's position, presses, and
    // checks the target only on pointerdown. While the page still glides, the
    // release lands outside the button and the click is lost without any error
    // (WebKit on busy runners). Reduced motion makes every scroll instant.
    ...(isLocalSupabaseRun
      ? { contextOptions: { reducedMotion: "reduce" as const } }
      : {}),
    navigationTimeout: 60_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  webServer:
    process.env.BASE_URL && !isLocalSupabaseRun
      ? undefined
      : {
          command: nextServerCommand,
          ...(isLocalSupabaseRun ? { env: { NODE_ENV: "production" } } : {}),
          url: baseURL,
          reuseExistingServer: !isLocalSupabaseRun && !isCI,
          timeout: 240_000,
        },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "firefox",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
    },
  ],
});
