/**
 * Validación de variables de entorno usando Zod
 * Garantiza que todas las variables requeridas estén presentes y tengan el tipo correcto
 *
 * Importamos la configuración de dotenv aquí para asegurarnos de que
 * las variables de entorno de `.env` y `.env.local` estén cargadas
 * antes de que Zod las valide, independientemente del orden de imports.
 */
import "dotenv/config";
import { z } from "zod";

/**
 * Schema de validación para variables de entorno del servidor
 */
const serverEnvSchema = z.object({
  // Base de datos (no usar .url() porque PostgreSQL URLs no son válidas para el validador URL estándar)
  DATABASE_URL: z.string().min(1).optional(),
  DATABASE_URL_POOL: z.string().min(1).optional(),
  DATABASE_URL_DIRECT: z.string().min(1).optional(),
  DATABASE_POOL_MAX: z.string().regex(/^\d+$/).optional(),
  DATABASE_CA_CERT_PATH: z.string().min(1).optional(),
  NODE_EXTRA_CA_CERTS: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().min(1).optional()
  ),

  // Supabase
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),

  // Brevo email transaccional
  BREVO_API_KEY: z.string().min(1).optional(),
  BREVO_SENDER_EMAIL: z.string().email().optional(),
  BREVO_SENDER_NAME: z.string().min(1).optional(),
  BREVO_REPLY_TO: z.string().email().optional(),

  // Contact-only delivery QA permit, OFF by default. Combination/context/window
  // validation is fail-closed in preflight and the exclusive runtime adapter.
  // Never add this namespace to shared email readiness or NEXT_PUBLIC variables.
  ZALTYKO_DELIVERY_CONTACT_EMAIL_ENABLED: z.enum(["true", "false"]).optional(),
  DELIVERY_CONTACT_EMAIL_API_KEY: z.string().optional(),
  DELIVERY_CONTACT_EMAIL_QA_EMAIL: z.union([z.literal(""), z.string().email()]).optional(),
  DELIVERY_CONTACT_EMAIL_QA_AUTH_USER_ID: z.union([z.literal(""), z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)]).optional(),
  DELIVERY_CONTACT_EMAIL_RUN_ID: z.union([z.literal(""), z.string().regex(/^[a-z0-9][a-z0-9_-]{15,79}$/)]).optional(),
  DELIVERY_CONTACT_EMAIL_REQUEST_SHA256: z.union([z.literal(""), z.string().regex(/^[0-9a-f]{64}$/)]).optional(),
  DELIVERY_CONTACT_EMAIL_APPROVED_COMMIT_SHA: z.union([z.literal(""), z.string().regex(/^[0-9a-f]{40}$/)]).optional(),
  DELIVERY_CONTACT_EMAIL_EXPIRES_AT: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/)]).optional(),

  // Mailgun solo se conserva para el webhook inbound legado (/api/mailgun)
  MAILGUN_SIGNING_KEY: z.string().min(1).optional(),

  // Stripe
  STRIPE_SECRET_KEY: z.string().min(1).optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  // Webhook de cuentas conectadas (Stripe Connect) — secret de firma propio.
  STRIPE_CONNECT_WEBHOOK_SECRET: z.string().optional(),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().optional(),

  // SaaS Billing platform configuration, isolated by Stripe environment.
  STRIPE_SAAS_ENVIRONMENT: z.enum(["test", "live"]).optional(),
  STRIPE_SAAS_TEST_SECRET_KEY: z.string().optional(),
  STRIPE_SAAS_LIVE_SECRET_KEY: z.string().optional(),
  STRIPE_SAAS_TEST_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_SAAS_LIVE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_SAAS_TEST_ACCOUNT_REFERENCE: z.string().optional(),
  STRIPE_SAAS_TEST_PORTAL_ENABLED: z.enum(["true", "false"]).optional(),
  STRIPE_SAAS_LIVE_ACCOUNT_REFERENCE: z.string().optional(),
  STRIPE_SAAS_LIVE_PORTAL_ENABLED: z.enum(["true", "false"]).optional(),
  STRIPE_SAAS_TEST_PRICE_STARTER_MONTH: z.string().optional(),
  STRIPE_SAAS_TEST_PRICE_STARTER_YEAR: z.string().optional(),
  STRIPE_SAAS_TEST_PRICE_GROWTH_MONTH: z.string().optional(),
  STRIPE_SAAS_TEST_PRICE_GROWTH_YEAR: z.string().optional(),
  STRIPE_SAAS_LIVE_PRICE_STARTER_MONTH: z.string().optional(),
  STRIPE_SAAS_LIVE_PRICE_STARTER_YEAR: z.string().optional(),
  STRIPE_SAAS_LIVE_PRICE_GROWTH_MONTH: z.string().optional(),
  STRIPE_SAAS_LIVE_PRICE_GROWTH_YEAR: z.string().optional(),
  // Tax Rate de Stripe (txr_…) del IVA general español 21 % exclusivo.
  STRIPE_SAAS_TEST_TAX_RATE_ES_IVA21: z.string().optional(),
  STRIPE_SAAS_LIVE_TAX_RATE_ES_IVA21: z.string().optional(),

  // Identidad fiscal pública del vendedor (perfil de lanzamiento comercial).
  // Solo servidor y solo en Vercel: el repositorio es público, nunca en el
  // código ni en .env versionados. Ausente o vacía = pendiente; el formato lo
  // valida getCommercialLaunchReadiness, no este esquema.
  ZALTYKO_SELLER_TAX_ID: z.string().optional(),
  ZALTYKO_SELLER_PROFESSIONAL_ADDRESS: z.string().optional(),
  ZALTYKO_SELLER_PHONE: z.string().optional(),

  // App
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().url().optional(),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  // Feature flags
  DISABLE_ONBOARDING_AUTOMATIONS: z.string().optional(),
  NEXT_PUBLIC_DISABLE_ANALYTICS: z.string().optional(),

  // Sentry
  SENTRY_DSN: z.string().url().optional(),
  SENTRY_AUTH_TOKEN: z.string().min(1).optional(),
  SENTRY_ORG: z.string().optional(),
  SENTRY_PROJECT: z.string().optional(),
  NEXT_PUBLIC_SENTRY_DSN: z.string().url().optional(),

  // Cron Jobs
  CRON_SECRET: z.string().min(1).optional(),

  // Seed overrides
  SEED_STRIPE_PRICE_PRO: z.string().optional(),
  SEED_STRIPE_ANNUAL_PRICE_PRO: z.string().optional(),
  SEED_STRIPE_PRODUCT_PRO: z.string().optional(),
  SEED_STRIPE_PRICE_PREMIUM: z.string().optional(),
  SEED_STRIPE_ANNUAL_PRICE_PREMIUM: z.string().optional(),
  SEED_STRIPE_PRODUCT_PREMIUM: z.string().optional(),
}).superRefine((environment, context) => {
  const fields = ["DELIVERY_CONTACT_EMAIL_API_KEY", "DELIVERY_CONTACT_EMAIL_QA_EMAIL", "DELIVERY_CONTACT_EMAIL_QA_AUTH_USER_ID", "DELIVERY_CONTACT_EMAIL_RUN_ID", "DELIVERY_CONTACT_EMAIL_REQUEST_SHA256", "DELIVERY_CONTACT_EMAIL_APPROVED_COMMIT_SHA", "DELIVERY_CONTACT_EMAIL_EXPIRES_AT"] as const;
  const enabled = environment.ZALTYKO_DELIVERY_CONTACT_EMAIL_ENABLED === "true";
  if (enabled ? fields.some((key) => !environment[key]) : fields.some((key) => Boolean(environment[key]))) {
    context.addIssue({ code: "custom", path: ["ZALTYKO_DELIVERY_CONTACT_EMAIL_ENABLED"], message: "Contact QA requires a complete permit when ON and an empty namespace when OFF" });
  }
});

/**
 * Schema de validación para variables de entorno públicas (cliente)
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().url().optional(),
  NEXT_PUBLIC_DISABLE_ANALYTICS: z.string().optional(),
  NEXT_PUBLIC_SENTRY_DSN: z.string().url().optional(),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().optional(),
});

function isMissingEnvironmentIssue(
  issue: z.ZodError["issues"][number],
  environment: Record<string, unknown>
): boolean {
  const key = issue.path[0];
  return (
    issue.code === "invalid_type" &&
    typeof key === "string" &&
    environment[key] === undefined
  );
}

/**
 * Valida y parsea las variables de entorno del servidor
 * Usa safeParse para no fallar si faltan variables opcionales
 */
function validateServerEnv() {
  // Limpiar valores que puedan tener comillas extra
  const cleanedEnv = Object.fromEntries(
    Object.entries(process.env).map(([key, value]) => [
      key,
      typeof value === "string" ? value.replace(/^["']|["']$/g, "") : value,
    ])
  );

  const result = serverEnvSchema.safeParse(cleanedEnv);
  if (!result.success) {
    // Solo lanzar error si hay variables requeridas faltantes
    // Las variables opcionales no causarán error
    const requiredErrors = result.error.issues.filter((issue) =>
      isMissingEnvironmentIssue(issue, cleanedEnv)
    );
    if (requiredErrors.length > 0) {
      const missingVars = requiredErrors
        .map((issue) => issue.path.join("."))
        .join(", ");
      throw new Error(`Required environment variables missing: ${missingVars}`);
    }
    // Si hay errores de validación pero no son de variables requeridas, usar los valores
    // originales pero loguear los errores en desarrollo
    if (process.env.NODE_ENV === "development") {
      console.warn(
        "Algunas variables de entorno tienen problemas de validación:",
        result.error.issues
      );
    }
    return cleanedEnv as z.infer<typeof serverEnvSchema>;
  }
  // Advertir sobre variables críticas no configuradas
  const criticalMissing = [
    ["STRIPE_SECRET_KEY", result.data.STRIPE_SECRET_KEY],
    [
      "DATABASE_URL_POOL o DATABASE_URL",
      result.data.DATABASE_URL_POOL ?? result.data.DATABASE_URL,
    ],
    ["SUPABASE_SERVICE_ROLE_KEY", result.data.SUPABASE_SERVICE_ROLE_KEY],
  ]
    .filter(([, val]) => !val)
    .map(([key]) => key);

  if (criticalMissing.length > 0 && process.env.NODE_ENV === "production") {
    console.warn(
      `[env] Variables críticas no configuradas en producción: ${criticalMissing.join(", ")}`
    );
  }

  // Retornar valores parseados
  return result.data;
}

/**
 * Valida y parsea las variables de entorno públicas
 * Usa safeParse para no fallar si faltan variables opcionales
 */
function validatePublicEnv() {
  const result = publicEnvSchema.safeParse(process.env);
  if (!result.success) {
    // Solo lanzar error si hay variables requeridas faltantes
    const requiredErrors = result.error.issues.filter((issue) =>
      isMissingEnvironmentIssue(issue, process.env)
    );
    if (requiredErrors.length > 0) {
      const missingVars = requiredErrors
        .map((issue) => issue.path.join("."))
        .join(", ");
      throw new Error(
        `Required public environment variables missing: ${missingVars}`
      );
    }
  }
  // Retornar valores parseados o valores por defecto
  return result.success ? result.data : publicEnvSchema.parse({});
}

/**
 * Variables de entorno validadas del servidor
 *
 * Este módulo puede terminar en el bundle del cliente si algo lo importa
 * transitivamente (p.ej. logger.ts, usado desde error.tsx). En el navegador
 * las variables server-only nunca están presentes (Next.js no las inyecta),
 * así que validarlas ahí solo produce falsos positivos ruidosos en consola.
 */
export const serverEnv =
  typeof window === "undefined"
    ? validateServerEnv()
    : ({ NODE_ENV: process.env.NODE_ENV } as z.infer<typeof serverEnvSchema>);

/**
 * Variables de entorno públicas validadas
 */
export const publicEnv = validatePublicEnv();

/**
 * Helper para obtener variables de entorno con valores por defecto seguros
 */
export function getEnvVar(
  key: keyof typeof serverEnv,
  defaultValue?: string
): string {
  const value = serverEnv[key];
  if (value) {
    return value;
  }
  if (defaultValue !== undefined) {
    return defaultValue;
  }
  throw new Error(`Environment variable ${key} is required but not set`);
}

/**
 * Helper para obtener variables de entorno opcionales
 */
export function getOptionalEnvVar(
  key: keyof typeof serverEnv
): string | undefined {
  return serverEnv[key];
}

/**
 * Helper para verificar si estamos en producción
 */
export function isProduction(): boolean {
  return serverEnv.NODE_ENV === "production";
}

/**
 * Helper para verificar si estamos en desarrollo
 */
export function isDevelopment(): boolean {
  return serverEnv.NODE_ENV === "development";
}

/**
 * Helper para verificar si estamos en modo test
 */
export function isTest(): boolean {
  return serverEnv.NODE_ENV === "test";
}

/**
 * Obtiene la URL de conexión a la base de datos según el entorno
 * Durante el build o desarrollo sin variables, retorna un valor dummy si no hay variables configuradas
 */
export function getDatabaseUrl(): string {
  // Durante el build de Next.js, puede que no haya variables de entorno
  // Retornar un valor dummy para permitir que el build continúe
  const isBuildTime =
    typeof window === "undefined" &&
    (process.env.NEXT_PHASE === "phase-production-build" ||
      process.env.NEXT_PHASE === "phase-development-build");

  if (isBuildTime) {
    return "postgresql://dummy:dummy@localhost:5432/dummy";
  }

  // En desarrollo, permitir valor dummy si no hay variables configuradas
  const allowDummyInDev =
    isDevelopment() &&
    !serverEnv.DATABASE_URL_DIRECT &&
    !serverEnv.DATABASE_URL;

  if (isProduction()) {
    // En producción, usar el pooler por defecto
    const url = serverEnv.DATABASE_URL_POOL ?? serverEnv.DATABASE_URL;
    if (!url) {
      throw new Error(
        "DATABASE_URL_POOL or DATABASE_URL must be set in production"
      );
    }
    return url;
  }
  // En desarrollo, intentar primero el pooler (más compatible con IPv4)
  // y luego la conexión directa como fallback
  // Si DATABASE_URL_DIRECT contiene "db." (conexión directa IPv6), preferir el pooler
  const hasDirectConnection =
    serverEnv.DATABASE_URL_DIRECT?.includes("db.") &&
    serverEnv.DATABASE_URL_DIRECT?.includes(".supabase.co:5432");
  const url =
    hasDirectConnection && serverEnv.DATABASE_URL_POOL
      ? serverEnv.DATABASE_URL_POOL
      : (serverEnv.DATABASE_URL_POOL ??
        serverEnv.DATABASE_URL_DIRECT ??
        serverEnv.DATABASE_URL);
  if (!url) {
    if (allowDummyInDev) {
      // Retornar un valor dummy que no causará errores de conexión inmediatos
      // pero permitirá que el código se ejecute
      return "postgresql://dummy:dummy@localhost:5432/dummy";
    }
    throw new Error(
      "DATABASE_URL_POOL, DATABASE_URL_DIRECT or DATABASE_URL must be set"
    );
  }
  return url;
}

/**
 * Obtiene la URL base de la aplicación
 */
export function getAppUrl(): string {
  return (
    serverEnv.NEXT_PUBLIC_APP_URL ??
    serverEnv.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}

export type TransactionalFeature =
  | "stripe"
  | "stripeConnect"
  | "stripePlatformWebhook"
  | "stripeConnectWebhook"
  | "cron"
  | "email"
  | "push"
  | "rateLimit";

const FEATURE_REQUIREMENTS: Record<TransactionalFeature, readonly string[]> = {
  stripe: ["STRIPE_SECRET_KEY", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"],
  stripeConnect: ["STRIPE_SECRET_KEY", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"],
  stripePlatformWebhook: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  stripeConnectWebhook: ["STRIPE_SECRET_KEY", "STRIPE_CONNECT_WEBHOOK_SECRET"],
  cron: ["CRON_SECRET"],
  email: [
    "BREVO_API_KEY",
    "BREVO_SENDER_EMAIL",
    "BREVO_SENDER_NAME",
    "BREVO_REPLY_TO",
  ],
  push: [
    "VAPID_PUBLIC_KEY",
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
    "VAPID_PRIVATE_KEY",
    "VAPID_SUBJECT",
  ],
  rateLimit: ["KV_REST_API_URL", "KV_REST_API_TOKEN"],
};

export function getFeatureReadiness(
  feature: TransactionalFeature,
  env: NodeJS.ProcessEnv = process.env
): { ready: boolean; missing: string[] } {
  const missing = FEATURE_REQUIREMENTS[feature].filter(
    (name) => !env[name]?.trim()
  );
  return { ready: missing.length === 0, missing };
}
