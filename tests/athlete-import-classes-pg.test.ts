import { sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/db";
import {
  confirmAthleteImport,
  previewAthleteImport,
} from "@/modules/athlete-import/application/athlete-import-service";
import {
  createAthleteForGroupWithClasses,
  previewGroupClassEnrollments,
} from "@/modules/groups/application/group-class-enrollment-service";
import { GROUP_CLASS_ENROLLMENT_ENV_FLAG } from "@/modules/groups/domain/group-class-enrollment";

import { assertDisposablePostgres, disposablePgEnabled } from "./helpers/disposable-postgres";
import { addDays, commandKey, seedAcademy } from "./helpers/group-class-fixture";

type Academy = Awaited<ReturnType<typeof seedAcademy>>;

/** Import of files and pasted lists that also enrolls in the group's classes, on a disposable PostgreSQL. */
describe.skipIf(!disposablePgEnabled)("import with classes and pasted lists on disposable PostgreSQL", () => {
  beforeAll(assertDisposablePostgres);
  beforeEach(() => vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "true"));
  afterEach(() => vi.unstubAllEnvs());

  const source = (academy: Academy, text: string, pasted: { groupId: string | null } | null = null) => ({
    organizationId: academy.organizationId,
    userId: academy.owner.userId,
    actor: academy.owner,
    fileBytes: new Uint8Array(new TextEncoder().encode(text)),
    pasted,
  });
  async function importAll(academy: Academy, text: string, pasted: { groupId: string | null } | null = null, key = commandKey()) {
    const input = source(academy, text, pasted);
    const preview = await previewAthleteImport(input);
    const command = {
      ...input,
      mapping: preview.mapping,
      previewToken: preview.previewToken,
      idempotencyKey: key,
      legalBasisConfirmed: true as const,
    };
    return { preview, command, result: await confirmAthleteImport(command) };
  }

  it("enrolls each imported gymnast, up to the last place, and offers the rest later", async () => {
    const academy = await seedAcademy("import");
    const groupId = await academy.group("Alevín");
    const small = await academy.classTemplate("Lunes", { capacity: 2 });
    const next = await academy.classTemplate("Enero", { from: addDays(academy.today, 15) });
    await academy.link(groupId, small);
    await academy.link(groupId, next);
    await academy.group("Sin clases");
    const file = "Nombre;Apellidos;Grupo\nAna;Uno;Alevín\nBea;Dos;Alevín\nEva;Tres;Alevín\nIris;Cuatro;Sin clases\nOlga;Cinco;";

    const { preview, command, result } = await importAll(academy, file);

    expect(preview.summary).toMatchObject({ toCreate: 5, groupMemberships: 4, classEnrollments: 5 });
    expect(preview.rows.map((row) => row.issues.some((item) => item.code === "CLASS_FULL"))).toEqual([false, false, true, false, false]);
    expect(result.created.map((item) => item.enrollmentIds?.length ?? 0)).toEqual([2, 2, 1, 0, 0]);
    const enrolled = await academy.enrollments();
    expect(enrolled.filter((item) => item.classTemplateId === small)).toHaveLength(2);
    expect(enrolled.filter((item) => item.classTemplateId === next).map((item) => item.startsOn)).toEqual(
      Array(3).fill(addDays(academy.today, 15))
    );

    const before = await academy.counts();
    await expect(confirmAthleteImport(command)).resolves.toEqual({ ...result, replayed: true });
    expect(await academy.counts()).toEqual(before);

    const proposal = await previewGroupClassEnrollments({ organizationId: academy.organizationId, groupId, actor: academy.owner });
    expect(proposal.enrollments.map((item) => [item.athleteName, item.classTemplateId])).toEqual([["Eva Tres", small]]);
  });

  it("leaves the same rows as enrolling one by one", async () => {
    const academy = await seedAcademy("equivalence");
    const groupId = await academy.group("Igual");
    await academy.link(groupId, await academy.classTemplate("Clase"));
    await importAll(academy, "Nombre;Apellidos;Grupo\nAna;Importada;Igual");
    await createAthleteForGroupWithClasses({
      organizationId: academy.organizationId,
      groupId,
      givenName: "Ana",
      familyName: "Manual",
      idempotencyKey: commandKey(),
      actor: academy.owner,
    });

    const ids = (await academy.enrollments()).map((item) => item.id);
    expect(ids).toHaveLength(2);
    const trace = async (id: string) => {
      const result = await db.execute(sql`
        select
          (select to_jsonb(e) - array['id', 'athlete_id', 'source', 'created_at', 'updated_at'] from zaltyko.enrollments e where e.id = ${id}::uuid) as enrollment,
          (select jsonb_agg(to_jsonb(h) - array['id', 'enrollment_id', 'idempotency_key', 'changed_at']) from zaltyko.enrollment_status_history h where h.enrollment_id = ${id}::uuid) as history,
          (select jsonb_agg(to_jsonb(o) - array['id', 'aggregate_id', 'idempotency_key', 'payload', 'occurred_at', 'available_at', 'created_at', 'updated_at']) from zaltyko.outbox_events o where o.aggregate_id = ${id}::uuid) as events,
          (select jsonb_agg(o.payload - array['enrollmentId', 'athleteId', 'source']) from zaltyko.outbox_events o where o.aggregate_id = ${id}::uuid) as payloads,
          (select jsonb_agg(to_jsonb(a) - array['id', 'target_id', 'idempotency_key', 'created_at']) from zaltyko.audit_log a where a.target_id = ${id}::uuid) as audit,
          (select jsonb_agg(length(h.idempotency_key) = length(o.idempotency_key) and h.idempotency_key = o.idempotency_key)
             from zaltyko.enrollment_status_history h join zaltyko.outbox_events o on o.aggregate_id = h.enrollment_id
             where h.enrollment_id = ${id}::uuid) as same_key
      `);
      return result.rows[0];
    };
    const [imported, manual] = [await trace(ids[0]!), await trace(ids[1]!)];
    expect(imported).toEqual(manual);
    expect(imported).toMatchObject({ same_key: [true], events: [expect.objectContaining({ event_name: "enrollment.activated" })] });
  });

  it("imports a pasted list into the chosen group, enrolled, with its line numbers", async () => {
    const academy = await seedAcademy("pasted");
    const groupId = await academy.group("Infantil");
    await academy.link(groupId, await academy.classTemplate("Martes"));
    const text = "[12/9/26, 17:32] Marta: 1. Lucía Pérez García ✅\n\n2. Sanz Gil, Bea 01/02/2016\n3. Vera";

    const { preview, command, result } = await importAll(academy, text, { groupId });

    expect(preview).toMatchObject({ format: "text", summary: { toCreate: 2, errors: 1, classEnrollments: 2 } });
    expect(preview.rows.map((row) => [row.row, row.values.givenName, row.values.familyName, row.values.group])).toEqual([
      [1, "Lucía", "Pérez García", "Infantil"],
      [3, "Bea", "Sanz Gil", "Infantil"],
      [4, "Vera", "", "Infantil"],
    ]);
    expect(result.created.map((item) => item.row)).toEqual([1, 3]);
    expect(await academy.counts()).toMatchObject({ athletes: 2, memberships: 2, enrollments: 2 });
    await expect(confirmAthleteImport(command)).resolves.toMatchObject({ replayed: true });

    // The confirmation is tied to the text and to the group that were previewed.
    const other = await academy.group("Otro");
    await expect(
      confirmAthleteImport({ ...command, pasted: { groupId: other }, idempotencyKey: commandKey() })
    ).rejects.toMatchObject({ code: "IMPORT_PREVIEW_STALE" });
  });

  it("asks for a new preview when a new group changes how the same text reads", async () => {
    const academy = await seedAcademy("reread");
    await academy.group("Cometas");
    const text = "Ana Uno, Lunas\nBea Dos, Soles\nEva Tres, Mareas";
    const input = source(academy, text, { groupId: null });
    const preview = await previewAthleteImport(input);
    // With no known group, three different words read as names.
    expect(preview.rows[0]!.values).toMatchObject({ givenName: "Lunas", familyName: "Ana Uno", group: null });
    for (const name of ["Lunas", "Soles", "Mareas"]) await academy.group(name);
    const command = { mapping: preview.mapping, idempotencyKey: commandKey(), legalBasisConfirmed: true as const };
    await expect(confirmAthleteImport({ ...input, ...command, previewToken: preview.previewToken })).rejects.toMatchObject({
      code: "IMPORT_PREVIEW_STALE",
    });
    expect((await academy.counts()).athletes).toBe(0);
    const again = await previewAthleteImport(input);
    expect(again.rows.map((row) => row.values.group)).toEqual(["Lunas", "Soles", "Mareas"]);
    const result = await confirmAthleteImport({ ...input, ...command, previewToken: again.previewToken });
    expect(result.created).toHaveLength(3);
  });

  it("refuses another academy's group for a pasted list", async () => {
    const [mine, theirs] = [await seedAcademy("mine"), await seedAcademy("theirs")];
    const foreign = await theirs.group("Ajeno");
    const before = [await mine.counts(), await theirs.counts()];
    await expect(previewAthleteImport(source(mine, "Ana López", { groupId: foreign }))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect([await mine.counts(), await theirs.counts()]).toEqual(before);
  });

  it("does not touch classes while the flag is off", async () => {
    vi.stubEnv(GROUP_CLASS_ENROLLMENT_ENV_FLAG, "false");
    const academy = await seedAcademy("flag off");
    const groupId = await academy.group("Alevín");
    await academy.link(groupId, await academy.classTemplate("Lunes"));
    const { preview, result } = await importAll(academy, "Nombre;Apellidos;Grupo\nAna;Uno;Alevín");
    expect(preview.summary.classEnrollments).toBe(0);
    expect(result.created[0]).not.toHaveProperty("enrollmentIds");
    expect(await academy.counts()).toMatchObject({ memberships: 1, enrollments: 0 });
  });
});
