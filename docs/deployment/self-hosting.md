# Zaltyko on a server of our own

Written on 2026-12-30, while Vercel has the account blocked (its free plan). Nothing here is switched on: the build for Vercel does not change unless
`ZALTYKO_SELF_HOSTED=true`. The database, the accounts and the files stay in Supabase; only what serves the pages moves.

## What changes outside Vercel

| Vercel did it | On our server |
|---|---|
| Certificates and `www` | The proxy (Coolify brings one). It must answer only to the hosts of Zaltyko |
| Telling the program its own address | `trustHostHeader` and `patches/next@15.5.29.patch`. Without them every change of a club is refused («Origen de la solicitud no válido») |
| Writing the real address of the visitor in `x-forwarded-for` | The proxy has to **replace** what the visitor sends, not add to it: the limits against abuse read the first one. Traefik and Caddy do it by default. Behind Cloudflare it needs its own rule |
| Cutting a request at 60 or 300 seconds | Nobody: the proxy needs a time limit of 300 seconds, for the scheduled jobs and the exports |
| Several copies and none when idle | One copy, always on. While it changes to a new version the proxy waits for `/api/health/live` |
| Counters against abuse | The same Upstash. **In production without `KV_REST_API_URL` and `KV_REST_API_TOKEN` everything that is limited answers 429** |
| Scheduled jobs | They never were in Vercel: Supabase calls `https://zaltyko.com/api/cron/…`, and goes on doing it at the new server |

## Build

About 6 GB of memory, so never on the small server that runs it. `docker/prod/Dockerfile` copies no file of variables: `.dockerignore` leaves them out.

```bash
docker build -f docker/prod/Dockerfile -t zaltyko \
  --build-arg NEXT_PUBLIC_APP_URL=https://zaltyko.com \
  --build-arg NEXT_PUBLIC_SITE_URL=https://zaltyko.com \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=… --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=… \
  --build-arg NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=… --build-arg NEXT_PUBLIC_SENTRY_DSN=… .
```

What starts with `NEXT_PUBLIC_` is fixed in the image, and anybody can read it in the browser. Everything else is given when it runs: the names are those of
`.env.example`, and none of the `VERCEL_…` ones.

## What was tried on 2026-12-30

The Linux image built by GitHub, on a Mac, behind Caddy with TLS and a throwaway Supabase with the tables of today: a new account, a club with six gymnasts, its
timetable, an absence saved, a coach and a family who come in by their links (the last four with the same build outside Docker), the scheduled clean-up with its key
and without it. A visitor that invents a new `x-forwarded-for` in each request is stopped all the same. Files of the server are not reachable.

- 300 visits to the front page and 200 to «Hoy», 20 at once: none failed. Memory: 640 MB after a sign-up, 1.1 GB after that load. A server with 4 GB is enough.
- A restart takes about 6 seconds, and answers 502 meanwhile if there is only one copy. Whoever was inside stays inside.
- Not tried: a real server, real keys, emails, payments, Google sign-in, uploads, the phone app, and a day of real use.

## Moving zaltyko.com (each step with Elvis's yes)

1. A new server in the European Union with 4 GB, and Coolify in it. Not the one of n8n. Its company goes into `/politica-privacidad` and `/contrato-datos`, whose
   clubs are told 30 days before; its data contract is signed.
2. The image is published for that server, and `.env` is written in Coolify by Elvis. Some keys of Vercel cannot be read back: they are made again.
3. Try it at an address of its own, first against staging.
4. DNS of `@` and `www`, with the static copy still there to go back to. Allow the new address in Supabase Auth only if it is not zaltyko.com.
5. Watch the scheduled jobs, the emails and Stripe's webhooks for a day.
