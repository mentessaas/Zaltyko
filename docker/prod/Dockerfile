# Zaltyko on a server of our own. How to use it: docs/deployment/self-hosting.md
# The build needs about 6 GB of memory; running it, less than 1 GB. Build it somewhere else than on a small server.
FROM node:22-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=4096 ZALTYKO_SELF_HOSTED=true
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml pnpmfile.cjs .npmrc ./
COPY patches ./patches
RUN pnpm install --frozen-lockfile
COPY . .
# What the browser reads is fixed here, so an image is for one address and one database. None of these is a secret.
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SENTRY_DSN
RUN pnpm build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 ZALTYKO_SELF_HOSTED=true HOSTNAME=0.0.0.0 PORT=3000 \
    DATABASE_CA_CERT_PATH=/app/certs/supabase-root-ca.crt
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/certs ./certs
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health/live`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server.js"]
