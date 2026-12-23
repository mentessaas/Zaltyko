import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const runSandboxReadonlyPostgresSuites =
  process.env.ZALTYKO_SANDBOX_READONLY_TESTS === "1" &&
  process.env.CI_ISOLATED !== "1";

export default defineConfig({
  test: {
    // API-heavy suites import large route graphs. Keep one worker globally;
    // project-level configs do not accept maxWorkers (vitest 4 removed
    // minWorkers — see vitest 4 migration guide).
    maxWorkers: 1,
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html", "lcov"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.d.ts",
        "src/**/*.stories.tsx",
        "src/**/index.ts",
        "src/types/**",
      ],
    },
    projects: [
      {
        plugins: [react()],
        resolve: {
          alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
          },
        },
        test: {
          name: "web",
          root: ".",
          environment: "node",
          globals: true,
          setupFiles: ["./tests/setup.ts"],
          include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
          // Las suites Web no deben descubrir las pruebas del proyecto Mobile.
          // Todas las suites web forman parte del gate principal. Las pruebas
          // del proyecto Mobile se ejecutan en su propio proyecto Vitest.
          exclude: [
            "node_modules",
            ".next",
            "coverage",
            "mobile/**",
            ...(process.env.ZALTYKO_PG_INTEGRATION === "1"
              ? []
              : [
                  "tests/saas-capacity-postgres.integration.test.ts",
                  "tests/billing-ledger-postgres.integration.test.ts",
                  "tests/owner-family-onboarding-postgres.integration.test.ts",
                  "tests/owner-guardian-contacts-postgres.integration.test.ts",
                  "tests/owner-attendance-sessions-postgres.integration.test.ts",
                  "tests/owner-guardian-profile-postgres.integration.test.ts",
                  "tests/owner-athlete-profile-isolation-pg.test.ts",
                  "tests/owner-athlete-archive-pg.test.ts",
                  "tests/owner-athlete-intake-pg.test.ts",
                  "tests/owner-regularization-dates-pg.test.ts",
                  "tests/canonical-academy-data-export-pg.test.ts",
                  "tests/canonical-athlete-recovery-pg.test.ts",
                  "tests/product-discovery-pg.test.ts",
                  "tests/owner-directory-pg.test.ts",
                  "tests/international-bootstrap-pg.test.ts",
                  "tests/general-market-bootstrap-pg.test.ts",
                  "tests/canonical-team-access-pg.test.ts",
                  "tests/market-access-contact-postgres.integration.test.ts",
                  "tests/owner-dashboard-today-attention-pg.test.ts",
                  "tests/family-portal-isolation-pg.test.ts",
                  "tests/admission-requests-pg.test.ts",
                  "tests/athlete-import-classes-pg.test.ts",
                  "tests/athlete-progress-pg.test.ts",
                  "tests/skill-levels-pg.test.ts",
                  "tests/session-plans-pg.test.ts",
                  "tests/coach-assignment-pg.test.ts",
                  "tests/schedule-conflicts-pg.test.ts",
                  "tests/saas-reconciliation-service-pg.test.ts",
                  "tests/monthly-invoice-service-pg.test.ts",
                  "tests/monthly-first-month-pg.test.ts",
                  "tests/habitual-use-pg.test.ts",
                  "tests/group-leotard-pg.test.ts",
                  "tests/payment-reminders-pg.test.ts",
                  "tests/family-access-pg.test.ts",
                  "tests/group-fee-pg.test.ts",
                  "tests/director-steps-pg.test.ts",
                  "tests/owner-academy-settings-pg.test.ts",
                  "tests/owner-summary-charts-pg.test.ts",
                  "tests/group-class-enrollment-pg.test.ts",
                  "tests/club-day-pg.test.ts",
                  "tests/club-gymnasts-screen-pg.test.ts",
                  "tests/club-week-pg.test.ts",
                  "tests/club-fees-pg.test.ts",
                  "tests/club-group-fees-pg.test.ts",
                  "tests/club-home-pg.test.ts",
                  "tests/family-home-pg.test.ts",
                  "tests/club-setup-pg.test.ts",
                ]),
            ...(!runSandboxReadonlyPostgresSuites
              ? [
                  "tests/saas-preview-regularization-pg.test.ts",
                  "tests/saas-preview-readonly-boundaries-pg.test.ts",
                ]
              : []),
          ],
        },
      },
      {
        resolve: {
          alias: {
            "@": fileURLToPath(new URL("./mobile", import.meta.url)),
          },
        },
        test: {
          name: "mobile",
          root: "./mobile",
          environment: "node",
          globals: true,
          include: ["**/*.test.ts"],
          // Security regressions import dev dependencies installed only by the
          // dedicated Mobile CI job. The mobile Vitest config still runs both.
          exclude: [
            "node_modules",
            "dist",
            ".expo",
            "android",
            "ios",
            "tests/braces-nesting-regression.test.ts",
            "tests/node-forge-signature-regression.test.ts",
          ],
        },
      },
    ],
  },
});
