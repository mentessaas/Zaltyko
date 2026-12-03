# Changelog

All notable changes to Zaltyko are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/).

> SHA referenced corresponds to commits on `zaltyko-onboarding-ZAL-137`.
> For commits on previous branches, refer to the git history directly.

## 2026-12-03 — Plantillas de niveles RFEG 2027 (fase D, local)

### Añadido

- Datos de hechos RFEG 2027: GAF Base 1–10 (296) y GAM Base 1–5 (276), con página y URL oficial; es la única edición ofrecida.
- Prueba anti-copia de 2027 con `RFEG_2027_GAF_TEXT_PATH` y `RFEG_2027_GAM_TEXT_PATH`, y comparación con los niveles Base de los perfiles `ES:*`.
- Cambios 2026 → 2027 confirmados contra los PDF en `docs/producto/niveles-y-progresion.md`.

### Retirado

- Plantillas RFEG 2026 (`rfeg-2026/`), retiradas antes de activarse: sus datos GAM Base 3–4 no coincidían con el PDF. La clave de importación solo admite `rfeg_2027_(gaf|gam)_base`. Los PDF 2026 versionados se conservan.

### Límites

- Bandera `ZALTYKO_FEDERATION_LEVEL_TEMPLATES_ENABLED` apagada; no hay SQL nueva ni se aplicó la candidata de 2026. `catalog.ts` sin cambios. Vía Olímpica fuera.

## 2026-11-24 — Plantillas de niveles RFEG 2026 (fase D, local)

### Añadido

- Datos de hechos RFEG GAF Base 1–10 y GAM Base 1–5, versionados por edición, con referencia visible de página y prueba local anti-copia.
- Opción de importación como copia de academia tras activar `ZALTYKO_FEDERATION_LEVEL_TEMPLATES_ENABLED` (apagada por defecto).
- Límite por nivel y por envío de evaluación de 64 elementos para admitir requisitos atómicos; el máximo de 400 marcas y 300 elementos por plantilla se mantiene.
- Candidata no aplicada para admitir `source = 'federation'` en `skill_templates`.

### Límites

- FMG excluida por licencia. La edición 2027 queda pendiente del PDF y revisión; no se descargaron documentos ni se aplicó SQL.
- No se verificó una URL oficial en el material local, por lo que se conserva el nombre del documento.

## 2026-10-06 — Nuevo núcleo PR-09: cutover prepiloto

### Changed

- Arranque limpio decidido: sin dual-write ni importación de clientes
  inexistentes.
- Entradas owner heredadas redirigen a `/owner`; navegación y home de
  owner/admin convergen en la Mesa de dirección.
- Threat model, RGPD inicial, observabilidad, backup/restore, matriz de retirada
  y gate automatizado añadidos.
- Bootstrap idempotente organización+sede+owner y entrada `/owner/setup`, sin
  crear entidades legacy.

### Gate

- `NO-GO` para datos reales: bootstrap remoto, sandbox, E2E autenticado,
  workers, restore, carga y aprobación RGPD siguen pendientes.

## 2026-10-06 — Nuevo núcleo PR-08: Insights y acciones

### Added

- Reglas versionadas, ejecuciones idempotentes, deduplicación por serie,
  prioridad explícita, cooldown, snooze, descarte y resolución trazable.
- Acciones y outcomes con evidencia antes/después, actor, ventana de evaluación
  e historial inmutable.
- APIs protegidas y bandeja `/owner/insights` responsive con evidencia,
  supuestos e hipótesis de valor etiquetadas.

### Límites

- Solo `excess_demand` tiene evaluador conectado. Sin scheduler, digest externo,
  E2E autenticado, carga objetivo, datos reales, despliegue ni producción.

## 2026-10-06 — Nuevo núcleo PR-07: Owner Dashboard

### Added

- Query layer agregada y API `/api/v1/owner/dashboard` con auth antes de
  validación, scope de sede y errores problem+json.
- `/owner` mobile-first con score explicable, prioridades, KPIs, tendencia,
  cobros, calidad, estados degradados y tabla accesible equivalente.
- Preview exclusivamente local y gate de contrato cross-tenant/sede con
  20 lecturas concurrentes.

### Límites

- P95 a volumen objetivo, filtros por programa/grupo, VoiceOver humano, E2E
  autenticado, cache remoto, despliegue y producción no verificados.

## 2026-10-06 — Nuevo núcleo PR-06: Academy Health Score

### Added

- Perfiles benchmark y targets versionados, versión de score, pesos de
  dimensión/métrica y snapshots explicables.
- Gates de publicación por cobertura y datos insuficientes, normalización
  higher/lower y bandas de presentación.
- Evidencia local para AC-01, AC-02 y AC-13 con perfil exclusivamente sintético.

### Límites

- Sin benchmark España validado, Workforce Health, API, UI, despliegue ni
  calibración con datos reales.

## 2026-10-06 — Nuevo núcleo PR-05: motor de métricas

### Added

- Definiciones y ejecuciones versionadas, valores actuales, evidencia inmutable,
  watermarks, calidad, invalidaciones y consumo idempotente de outbox.
- Doce métricas de enrollment, ocupación, asistencia, cohorte, finanzas y
  waitlist, con fixture golden y property tests.

### Límites

- Sin scheduler desplegado, API, cache remoto, score, UI, datos reales ni
  cambios en producción.

## 2026-10-06 — Nuevo núcleo PR-04: ledger interno

### Added

- Facturas, líneas, cargos, pagos, intentos, asignaciones, refunds e inbox
  idempotente de proveedor bajo el esquema canónico `zaltyko`.
- Servicios transaccionales de emisión, asignación, ingestión sandbox y
  conciliación por organización, moneda, período y watermark.
- Gates PostgreSQL locales para RLS/grants, tenant, moneda, pagos parciales,
  reintentos, refund y triple entrega concurrente.

### Límites

- Sin llamadas a Stripe, credenciales, migraciones remotas, despliegue ni
  producción. Impuestos, descuentos, prorrateos, API y UI quedan pendientes.

## 2026-08-15 — ZAL-556 A3 alias/order hardening

### Cambios

- El gate A3 resuelve aliases declarados en el mismo `route.ts`,
  reconoce `withBearerTenant`, `requireAuth` y
  `supabase.auth.getUser(...)`, y compara posiciones AST para no ocultar
  una validación anterior a una autenticación posterior.
- El runner de gates y el harness focal usan `node --import tsx`,
  evitando el IPC local que el CLI de `tsx` rechaza con `EPERM`
  en este sandbox.
- Fixtures añadidos: alias no autenticado y doble validación (negativo), más
  alias bearer autenticado (positivo).

### Evidencia literal

Todo lo siguiente es local/sandbox; no es evidencia de producción, readiness,
adopción ni validación humana.

```text
$ ls -la /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/package.json
-rw-r--r--@ 1 elvisvaldesinerarte  staff  8823 Aug 15 12:32 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/package.json
$ wc -l /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/package.json
     222 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/package.json
$ ls -la /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/auth-before-validate.ts
-rw-r--r--@ 1 elvisvaldesinerarte  staff 12593 Aug 15 12:30 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/auth-before-validate.ts
$ wc -l /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/auth-before-validate.ts
     382 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/auth-before-validate.ts
$ ls -la /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/lib/run-tsx.ts
-rw-r--r--@ 1 elvisvaldesinerarte  staff 1982 Aug 15 12:32 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/lib/run-tsx.ts
$ wc -l /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/lib/run-tsx.ts
      46 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/lib/run-tsx.ts
$ ls -la /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/negative/auth-order/route.ts
-rw-r--r--@ 1 elvisvaldesinerarte  staff 2764 Aug 15 12:31 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/negative/auth-order/route.ts
$ wc -l /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/negative/auth-order/route.ts
      60 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/negative/auth-order/route.ts
$ ls -la /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/positive/auth-order/route.ts
-rw-r--r--@ 1 elvisvaldesinerarte  staff 2961 Aug 15 12:31 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/positive/auth-order/route.ts
$ wc -l /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/positive/auth-order/route.ts
      64 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/scripts/gates/__fixtures__/positive/auth-order/route.ts
$ ls -la /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/tests/gates-static.test.ts
-rw-r--r--@ 1 elvisvaldesinerarte  staff 1211 Aug 15 12:34 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/tests/gates-static.test.ts
$ wc -l /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/tests/gates-static.test.ts
      33 /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/tests/gates-static.test.ts
$ grep -c "  it(" /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko/tests/gates-static.test.ts
4
$ git -C /Users/elvisvaldesinerarte/Desktop/_PROYECTOS/Zaltyko log --oneline -1 a36857b2f
a36857b2f fix(gates): resolve auth aliases before body validation

$ node --import tsx scripts/gates/__tests__/gates.test.ts
...
17/17 passed.

$ CI=1 pnpm exec vitest run tests/gates-static.test.ts --config vitest.gates.config.ts --reporter=verbose
...
 Test Files  1 passed (1)
      Tests  4 passed (4)
...
close timed out after 1000ms
Tests closed successfully but something prevents Vite server from exiting
```

No se tocaron producción, dominios, secretos, datos reales, Stripe live,
pricing, campañas, publicaciones, stores ni migraciones remotas.

## 2026-08-11 — ZAL-556 gate runner hardening

### Fixed

- `scripts/gates/run-all.ts` no longer shells out to `npx --no-install tsx`.
  `npx` resolution is cwd-sensitive and hangs reproducibly inside this repo
  (>7 min at 0% CPU, no child process spawned), which left `pnpm gate:all` —
  the CI entrypoint — unusable. tsx is now resolved through Node's own
  resolver (`require.resolve("tsx/cli")`) and run with `process.execPath`.
- `run-all.ts` conflated a gate that _found violations_ with a gate that
  _failed to launch_: both collapsed into exit 1 via `proc.status ?? 1`. A
  launch failure is now reported explicitly on stderr.
- `gates.test.ts` spawned its end-to-end smoke tests with `cwd` set to the
  repo's **parent** directory (`path.join(ROOT, "..", "..", "..")` where
  `ROOT` is `scripts/gates`), so they never exercised the failing path.
- `gates.test.ts` asserted `status !== 0` for the negative fixtures. A spawn
  that never ran reports `status === null`, which satisfies that assertion —
  a total failure to execute scored as a pass. Now asserts `status === 1` and
  fails explicitly on launch errors.
- Removed a dead, non-functional `tsx` helper in `gates.test.ts`.

### Added

- `scripts/gates/lib/run-tsx.ts` — deterministic tsx invocation shared by the
  runner and the tests.
- Self-test coverage for `run-all.ts` itself (2 new cases, 10/10 total).
  Nothing previously covered the CI entrypoint, which is why a broken
  `gate:all` shipped twice behind a green self-test run.

### Notes

- 394 of the 1.356 `src/**/*.ts{,x}` files in the local working copy are
  iCloud-evicted (`compressed,dataless`); reading one blocks indefinitely at
  0% CPU. Full-tree local scans cannot complete until they are materialised.
  This affects `tsc` and `npx` equally and does not apply to CI. See
  `docs/audit/STATIC_GATES.md`.
- Re-measured over the 962 readable files: A2 = 401 findings, A3 = 21,
  proportionally consistent with the earlier full-tree 514 / 28.

## 2026-08-10 — ZAL-556 static gates

### Added

- `scripts/gates/unbounded-reads.ts` — A2 gate detecting Drizzle-style
  list reads without `.limit(N)`, `.offset(M)` or `cursor`. Pure TS compiler
  API; uses regex only for the escape-hatch matcher. Reports file, line,
  rule, and actionable hint.
- `scripts/gates/auth-before-validate.ts` — A3 gate detecting handlers
  that parse or validate the body before any auth primitive in
  `src/app/api/**/route.ts`. Pure TS compiler API (no regex). Honour the
  outer wrapping HOFs (`withTenant`, `withSuperAdmin`) and the
  `@auth-flexible route-guard-reason:` escape hatch.
- `scripts/gates/lib/{walker,report}.ts` — shared walker + reporter.
- `scripts/gates/run-all.ts` — aggregate runner.
- `scripts/gates/__fixtures__/{positive,negative}/{unbounded,auth-order}`
  — manual fixtures for both gates.
- `scripts/gates/__tests__/gates.test.ts` — self-test runner that runs
  each gate in-process against the fixtures plus an end-to-end smoke test
  via `npx tsx` (replaced by a deterministic runner on 2026-08-11).
- `pnpm gate:reads`, `pnpm gate:reads:strict`, `pnpm gate:auth`,
  `pnpm gate:auth:strict`, `pnpm gate:all`, `pnpm gate:test`.
- `docs/audit/STATIC_GATES.md` — full operator guide, including limits
  and known false positives.

### Not changed

- `scripts/audit-api-routes.ts` — the existing auth-class/resource-scope
  audit is intentionally complementary, not a duplicate. The new gates
  cover two distinct risk classes (unbounded reads + body-validate
  before auth) that the existing audit does not.

### Operator notes

- Initial scan (SHA 3bef295af, branch `zaltyko-onboarding-ZAL-137`):
  - A2: 514 findings across 1.356 TS files.
  - A3: 28 findings across 245 `route.ts`.
- These are advisory by default. Use the `--strict` flag in CI to fail
  on any finding.

## 2026-08-15 — ZAL-556 local re-verification after adapter handoff

### Verified

- The implementation commit `0233de493ebd913602816e66638d55b262af8477`
  remains an ancestor of the active `gates/ZAL-556` branch; later gate-runner
  hardening is also present.
- Fresh local scans report A2: 1,380 files / 515 findings; A3: 307
  `route.ts` files / 28 findings; A4: 65 `page.tsx` files / 0 findings.
  A2/A3 remain advisory because the current tree contains findings; strict
  mode correctly exits non-zero and reports file, line, rule, reason and hint.
- `pnpm gate:test` now exercises A2, A3, A4, the aggregate runner and retention:
  17/17 custom checks passed. The focal Vitest suite emitted `Tests  4 passed
(4)`, then the local runner reported a close timeout; it is retained as a
  fixture contract but is not treated as an overall CI green result.
- No production, external domain, Stripe live, secrets, real data, pricing,
  campaigns, publications or remote migrations were touched. This is local
  evidence only and does not represent production readiness or human
  validation.
