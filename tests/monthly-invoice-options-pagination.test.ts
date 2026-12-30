import { describe, expect, it, vi } from "vitest";

const { fixtureState, testTables } = vi.hoisted(() => {
  const tableNames = [
    "athletes",
    "classTemplates",
    "enrollmentPriceAssignments",
    "enrollments",
    "families",
    "familyGuardians",
    "familyMembers",
    "familyPayers",
    "guardians",
    "invoiceLines",
    "invoices",
    "locations",
    "people",
    "pricePlans",
    "pricePlanClassTemplateCoverage",
  ];
  const testTables = Object.fromEntries(
    tableNames.map((name) => [
      name,
      new Proxy(
        { tableName: name },
        {
          get: (target, property) =>
            property in target
              ? target[property as keyof typeof target]
              : { tableName: name, columnName: String(property) },
        }
      ),
    ])
  );
  return {
    fixtureState: {
      rows: {} as Record<string, unknown[]>,
      tx: undefined as unknown,
      pageCalls: [] as Array<{
        table: string;
        limit: number;
        cursor: string | null;
        inArraySizes: number[];
        orBranchCounts: number[];
      }>,
    },
    testTables,
  };
});

vi.mock("@/db/zaltyko-schema", () => testTables);
vi.mock("@/db", () => ({
  db: {
    transaction: (callback: (tx: unknown) => unknown) =>
      callback(fixtureState.tx),
  },
}));
vi.mock("@/modules/shared/infrastructure/operational-authorization", () => ({
  assertOperationalAccess: vi.fn(),
}));
vi.mock("drizzle-orm", () => {
  const condition =
    (op: string) =>
    (...args: unknown[]) => ({ op, args });
  return {
    and: condition("and"),
    asc: (column: unknown) => ({ op: "asc", column }),
    eq: condition("eq"),
    gt: condition("gt"),
    gte: condition("gte"),
    inArray: condition("inArray"),
    isNull: condition("isNull"),
    lte: condition("lte"),
    or: condition("or"),
    sql: Object.assign(() => ({}), { join: (values: unknown[]) => values }),
  };
});

import { getMonthlyInvoiceOptions } from "@/modules/billing/application/monthly-invoice-service";

type Condition = { op: string; args: unknown[] };
type FixtureRow = Record<string, unknown>;

function collectNodes(value: unknown, op?: string): Condition[] {
  if (!value || typeof value !== "object") return [];
  const node = value as Condition;
  if (typeof node.op !== "string") return [];
  return [
    ...(op === undefined || node.op === op ? [node] : []),
    ...node.args.flatMap((item) => collectNodes(item, op)),
  ];
}

function compilePredicate(condition: unknown): (row: FixtureRow) => boolean {
  if (!condition || typeof condition !== "object") return () => true;
  // Written by hand in SQL: this pretend database does not read it, and none of its rows depends on it.
  if (!("op" in condition)) return () => true;
  const node = condition as Condition;
  if (node.op === "and" || node.op === "or") {
    const predicates = node.args.map(compilePredicate);
    return node.op === "and"
      ? (row) => predicates.every((predicate) => predicate(row))
      : (row) => predicates.some((predicate) => predicate(row));
  }
  const [column, value] = node.args as [{ columnName: string }, unknown];
  const key = column.columnName;
  if (node.op === "eq") return (row) => row[key] === value;
  if (node.op === "gt") return (row) => String(row[key]) > String(value);
  if (node.op === "gte") return (row) => String(row[key]) >= String(value);
  if (node.op === "lte") return (row) => String(row[key]) <= String(value);
  if (node.op === "inArray") {
    const values = new Set(value as unknown[]);
    return (row) => values.has(row[key]);
  }
  if (node.op === "isNull") return (row) => row[key] === null;
  return () => true;
}

describe("fixture predicate compiler", () => {
  it("preserves comparisons, membership and nested boolean conditions", () => {
    const column = { columnName: "value" };
    const condition = (op: string, ...args: unknown[]): Condition => ({
      op,
      args,
    });
    const cases: Array<[unknown, FixtureRow, boolean]> = [
      [undefined, {}, true],
      [condition("eq", column, "a"), { value: "a" }, true],
      [condition("eq", column, "a"), { value: "b" }, false],
      [condition("gt", column, "a"), { value: "b" }, true],
      [condition("gt", column, "a"), { value: "a" }, false],
      [condition("gte", column, "a"), { value: "a" }, true],
      [condition("gte", column, "b"), { value: "a" }, false],
      [condition("lte", column, "b"), { value: "b" }, true],
      [condition("lte", column, "a"), { value: "b" }, false],
      [condition("inArray", column, ["a", "b"]), { value: "b" }, true],
      [condition("inArray", column, ["a", "b"]), { value: "c" }, false],
      [condition("inArray", column, []), { value: "a" }, false],
      [condition("inArray", column, [undefined]), {}, true],
      [condition("inArray", column, [Number.NaN]), { value: Number.NaN }, true],
      [condition("inArray", column, [null]), { value: null }, true],
      [condition("isNull", column), { value: null }, true],
      [condition("isNull", column), {}, false],
      [condition("and"), {}, true],
      [condition("or"), {}, false],
    ];
    for (const [predicate, row, expected] of cases) {
      expect(compilePredicate(predicate)(row)).toBe(expected);
    }
    const nested = condition(
      "and",
      condition("gte", column, "b"),
      condition(
        "or",
        condition("eq", column, "b"),
        condition("eq", column, "d")
      )
    );
    expect(
      ["a", "b", "c", "d"].filter((value) =>
        compilePredicate(nested)({ value })
      )
    ).toEqual(["b", "d"]);
  });
});

/**
 * This unit mock evaluates the built WHERE predicate trees against fixture rows.
 * Compile each query once, including membership sets, instead of interpreting
 * every predicate and scanning each IN list again for every fixture row.
 * It does not execute SQL or model join semantics; passing these tests does not
 * validate the generated query against PostgreSQL.
 */
function makeTx() {
  return {
    select: vi.fn(() => {
      let tableName = "";
      let where: unknown;
      let order: Array<{ columnName: string }> = [];
      let pageSize = 0;
      const query: Record<string, unknown> = {
        from: (table: { tableName: string }) => {
          tableName = table.tableName;
          return query;
        },
        innerJoin: () => query,
        leftJoin: () => query,
        where: (condition: unknown) => {
          where = condition;
          return query;
        },
        groupBy: () => query,
        orderBy: (
          ...columns: Array<{
            columnName?: string;
            column?: { columnName: string };
          }>
        ) => {
          order = columns.map(
            (item) => item.column ?? (item as { columnName: string })
          );
          return query;
        },
        limit: (limit: number) => {
          pageSize = limit;
          return query;
        },
        then: (
          resolve: (value: FixtureRow[]) => unknown,
          reject?: (reason: unknown) => unknown
        ) => {
          try {
            const nodes = collectNodes(where);
            const cursorNode = nodes.find((node) => node.op === "gt");
            fixtureState.pageCalls.push({
              table: tableName,
              limit: pageSize,
              cursor: cursorNode ? String(cursorNode.args[1]) : null,
              inArraySizes: nodes
                .filter((node) => node.op === "inArray")
                .map((node) => (node.args[1] as unknown[]).length),
              orBranchCounts: nodes
                .filter((node) => node.op === "or")
                .map((node) => node.args.length),
            });
            const rows = ((fixtureState.rows[tableName] ?? []) as FixtureRow[])
              .filter(compilePredicate(where))
              .sort((left, right) => {
                for (const column of order) {
                  const comparison = String(
                    left[column.columnName] ?? ""
                  ).localeCompare(String(right[column.columnName] ?? ""));
                  if (comparison) return comparison;
                }
                return 0;
              })
              .slice(0, pageSize);
            return Promise.resolve(rows).then(resolve, reject);
          } catch (error) {
            return Promise.reject(error).then(resolve, reject);
          }
        },
      };
      return query;
    }),
  };
}

function setFixture(rows: Record<string, FixtureRow[]>, tx: unknown) {
  fixtureState.rows = rows;
  fixtureState.tx = tx;
  fixtureState.pageCalls = [];
}

function buildLargeFixture() {
  const orgId = "org-1";
  const locationId = "location-1";
  const plans = Array.from({ length: 201 }, (_, index) => ({
    id: `plan-${String(index + 1).padStart(3, "0")}`,
    organizationId: orgId,
    isActive: true,
    cadence: "monthly",
    name: `Plan ${String(index + 1).padStart(3, "0")}`,
    amountCents: 10000,
    currency: "EUR",
  }));
  plans.push({
    id: "plan-z-foreign-org",
    organizationId: "org-other",
    isActive: true,
    cadence: "monthly",
    name: "Plan de otra organización",
    amountCents: 10000,
    currency: "EUR",
  });
  const enrollments = Array.from({ length: 4001 }, (_, index) => {
    const suffix = String(index + 1).padStart(4, "0");
    return {
      id: `enrollment-${suffix}`,
      enrollmentId: `enrollment-${suffix}`,
      organizationId: orgId,
      locationId,
      status: "active",
      startsOn: "2026-10-01",
      endsOn: null,
      athleteId: `athlete-${suffix}`,
      classTemplateId: `template-${suffix}`,
      className: "Grupo",
      classEffectiveFrom: "2026-01-01",
      classEffectiveTo: null,
      athleteName: `Atleta ${suffix}`,
      familySortName: "Atleta",
      givenSortName: suffix,
    };
  });
  const familyMembers = enrollments.map((enrollment, index) => ({
    id: `member-${String(index + 1).padStart(4, "0")}`,
    memberId: `member-${String(index + 1).padStart(4, "0")}`,
    organizationId: orgId,
    athleteId: enrollment.athleteId,
    familyId: `family-${String(index + 1).padStart(4, "0")}`,
    startsOn: "2026-01-01",
    endsOn: null,
    familyIsActive: true,
  }));
  const assignments = enrollments.map((enrollment, index) => ({
    id: `assignment-${String(index + 1).padStart(4, "0")}`,
    organizationId: orgId,
    locationId,
    enrollmentId: enrollment.enrollmentId,
    pricePlanId: "plan-001",
    currency: "EUR",
    unitAmountCents: 10000,
    startsOn: "2026-01-01",
    endsOn: null,
  }));
  const families = familyMembers.map((member) => member.familyId);
  const familyPayers = families.map((familyId, index) => ({
    id: `payer-${String(index + 1).padStart(4, "0")}`,
    familyPayerId: `payer-${String(index + 1).padStart(4, "0")}`,
    organizationId: orgId,
    familyId,
    startsOn: "2026-01-01",
    endsOn: null,
    isPrimary: true,
    displayName: "Tutor",
  }));
  const invoices = families.map((familyId, index) => ({
    id: `invoice-${String(index + 1).padStart(4, "0")}`,
    invoiceId: `invoice-${String(index + 1).padStart(4, "0")}`,
    organizationId: orgId,
    locationId,
    familyId,
    status: "due",
    voidedAt: null,
    lineType: "monthly_fee",
    servicePeriodStart: "2026-10-01",
    servicePeriodEnd: "2026-10-31",
  }));
  const coverage = enrollments.map((enrollment, index) => ({
    id: `coverage-${String(index + 1).padStart(4, "0")}`,
    organizationId: orgId,
    locationId,
    pricePlanId: "plan-001",
    classTemplateId: enrollment.classTemplateId,
    startsOn: "2026-01-01",
    endsOn: null,
  }));
  enrollments.push(
    {
      id: "enrollment-z-foreign-org",
      enrollmentId: "enrollment-z-foreign-org",
      organizationId: "org-other",
      locationId,
      status: "active",
      startsOn: "2026-10-01",
      endsOn: null,
      athleteId: "athlete-z-foreign-org",
      classTemplateId: "template-z",
      className: "Grupo",
      classEffectiveFrom: "2026-01-01",
      classEffectiveTo: null,
      athleteName: "Otro tenant",
      familySortName: "Otro",
      givenSortName: "Tenant",
    },
    {
      id: "enrollment-z-foreign-site",
      enrollmentId: "enrollment-z-foreign-site",
      organizationId: orgId,
      locationId: "location-other",
      status: "active",
      startsOn: "2026-10-01",
      endsOn: null,
      athleteId: "athlete-z-foreign-site",
      classTemplateId: "template-z",
      className: "Grupo",
      classEffectiveFrom: "2026-01-01",
      classEffectiveTo: null,
      athleteName: "Otra sede",
      familySortName: "Otra",
      givenSortName: "Sede",
    }
  );
  familyMembers.push({
    id: "member-z-foreign-site",
    memberId: "member-z-foreign-site",
    organizationId: orgId,
    athleteId: "athlete-z-foreign-site",
    familyId: "family-z-foreign-site",
    startsOn: "2026-01-01",
    endsOn: null,
    familyIsActive: true,
  });
  return {
    orgId,
    locationId,
    rows: {
      locations: [
        {
          id: locationId,
          organizationId: orgId,
          isActive: true,
          timezone: "Europe/Madrid",
        },
      ],
      pricePlans: plans,
      enrollments,
      familyMembers,
      enrollmentPriceAssignments: assignments,
      pricePlanClassTemplateCoverage: coverage,
      familyPayers,
      invoices,
    },
  };
}

describe("monthly invoice options keyset pagination", () => {
  it("returns every option and relationship beyond prior fixed limits", async () => {
    const fixture = buildLargeFixture();
    const tx = makeTx();
    setFixture(fixture.rows, tx);

    const result = await getMonthlyInvoiceOptions({
      organizationId: fixture.orgId,
      locationId: fixture.locationId,
      servicePeriod: "2026-10",
      actor: { userId: "user-1", memberId: "member-1", role: "owner" },
    });

    expect(result.pricePlans).toHaveLength(201);
    expect(result.families).toHaveLength(4001);
    expect(result.families.every((family) => family.existingInvoiceId)).toBe(
      true
    );
    expect(result.unassignedEnrollments).toHaveLength(0);
    const lastFamily = result.families.at(-1);
    expect(lastFamily).toMatchObject({
      familyId: "family-4001",
      existingInvoiceId: "invoice-4001",
      existingInvoiceVoided: false,
    });
    expect(lastFamily?.payers.map((payer) => payer.familyPayerId)).toEqual([
      "payer-4001",
    ]);
    expect(lastFamily?.enrollments[0].assignedPrice).toMatchObject({
      pricePlanId: "plan-001",
      name: "Plan 001",
      amountCents: 10000,
      currency: "EUR",
    });
    expect(lastFamily?.lines[0].pricePlanId).toBe("plan-001");
    expect(lastFamily?.blockingReasons).toContain("PERIOD_ALREADY_INVOICED");
    expect(
      fixtureState.pageCalls.some(
        (call) => call.table === "pricePlans" && call.cursor !== null
      )
    ).toBe(true);
    expect(
      fixtureState.pageCalls.some(
        (call) => call.table === "enrollments" && call.cursor !== null
      )
    ).toBe(true);
    for (const table of ["enrollmentPriceAssignments", "familyPayers"]) {
      const calls = fixtureState.pageCalls.filter(
        (call) => call.table === table
      );
      expect(calls.length).toBeGreaterThan(40);
      expect(calls.some((call) => call.cursor !== null)).toBe(true);
    }
    const coverageCalls = fixtureState.pageCalls.filter(
      (call) => call.table === "pricePlanClassTemplateCoverage"
    );
    expect(coverageCalls.length).toBeGreaterThan(40);
    expect(
      Math.max(...coverageCalls.map((call) => call.orBranchCounts.at(-1) ?? 0))
    ).toBeLessThanOrEqual(100);
    expect(
      Math.max(...fixtureState.pageCalls.flatMap((call) => call.inArraySizes))
    ).toBeLessThanOrEqual(200);
  });

  it("keeps organization and location filters while paging", async () => {
    const orgId = "org-1";
    const locationId = "location-1";
    const rows = {
      locations: [
        {
          id: locationId,
          organizationId: orgId,
          isActive: true,
          timezone: "Europe/Madrid",
        },
      ],
      pricePlans: [
        {
          id: "plan-valid",
          organizationId: orgId,
          isActive: true,
          cadence: "monthly",
          name: "Cuota",
          amountCents: 10000,
          currency: "EUR",
        },
        {
          id: "plan-foreign",
          organizationId: "org-other",
          isActive: true,
          cadence: "monthly",
          name: "Ajeno",
          amountCents: 10000,
          currency: "EUR",
        },
      ],
      enrollments: [
        {
          id: "enrollment-valid",
          enrollmentId: "enrollment-valid",
          organizationId: orgId,
          locationId,
          status: "active",
          startsOn: "2026-10-01",
          endsOn: null,
          athleteId: "athlete-valid",
          classTemplateId: "template-valid",
          className: "Grupo",
          classEffectiveFrom: "2026-01-01",
          classEffectiveTo: null,
          athleteName: "Atleta",
          familySortName: "Atleta",
          givenSortName: "Uno",
        },
        {
          id: "enrollment-foreign-org",
          enrollmentId: "enrollment-foreign-org",
          organizationId: "org-other",
          locationId,
          status: "active",
          startsOn: "2026-10-01",
          endsOn: null,
          athleteId: "athlete-foreign-org",
          classTemplateId: "template-valid",
          className: "Ajeno",
          classEffectiveFrom: "2026-01-01",
          classEffectiveTo: null,
          athleteName: "No incluir",
          familySortName: "Ajeno",
          givenSortName: "Dos",
        },
        {
          id: "enrollment-foreign-site",
          enrollmentId: "enrollment-foreign-site",
          organizationId: orgId,
          locationId: "location-other",
          status: "active",
          startsOn: "2026-10-01",
          endsOn: null,
          athleteId: "athlete-foreign-site",
          classTemplateId: "template-valid",
          className: "Ajeno",
          classEffectiveFrom: "2026-01-01",
          classEffectiveTo: null,
          athleteName: "No incluir",
          familySortName: "Ajeno",
          givenSortName: "Tres",
        },
      ],
      familyMembers: [
        {
          id: "membership-valid",
          memberId: "membership-valid",
          organizationId: orgId,
          athleteId: "athlete-valid",
          familyId: "family-valid",
          startsOn: "2026-01-01",
          endsOn: null,
          familyIsActive: true,
        },
        {
          id: "membership-foreign",
          memberId: "membership-foreign",
          organizationId: "org-other",
          athleteId: "athlete-valid",
          familyId: "family-foreign",
          startsOn: "2026-01-01",
          endsOn: null,
          familyIsActive: true,
        },
      ],
      enrollmentPriceAssignments: [
        {
          id: "assignment-valid",
          organizationId: orgId,
          locationId,
          enrollmentId: "enrollment-valid",
          pricePlanId: "plan-valid",
          currency: "EUR",
          unitAmountCents: 10000,
          startsOn: "2026-01-01",
          endsOn: null,
        },
        {
          id: "assignment-foreign",
          organizationId: "org-other",
          locationId,
          enrollmentId: "enrollment-valid",
          pricePlanId: "plan-foreign",
          currency: "EUR",
          unitAmountCents: 20000,
          startsOn: "2026-01-01",
          endsOn: null,
        },
      ],
      pricePlanClassTemplateCoverage: [
        {
          id: "coverage-valid",
          organizationId: orgId,
          locationId,
          pricePlanId: "plan-valid",
          classTemplateId: "template-valid",
          startsOn: "2026-01-01",
          endsOn: null,
        },
        {
          id: "coverage-foreign-org",
          organizationId: "org-other",
          locationId,
          pricePlanId: "plan-valid",
          classTemplateId: "template-valid",
          startsOn: "2026-01-01",
          endsOn: null,
        },
        {
          id: "coverage-foreign-site",
          organizationId: orgId,
          locationId: "location-other",
          pricePlanId: "plan-valid",
          classTemplateId: "template-valid",
          startsOn: "2026-01-01",
          endsOn: null,
        },
      ],
      familyPayers: [
        {
          id: "payer-valid",
          familyPayerId: "payer-valid",
          organizationId: orgId,
          familyId: "family-valid",
          startsOn: "2026-01-01",
          endsOn: null,
          isPrimary: true,
          displayName: "Tutor",
        },
        {
          id: "payer-foreign",
          familyPayerId: "payer-foreign",
          organizationId: "org-other",
          familyId: "family-valid",
          startsOn: "2026-01-01",
          endsOn: null,
          isPrimary: true,
          displayName: "Ajeno",
        },
      ],
      invoices: [
        {
          id: "invoice-foreign-org",
          invoiceId: "invoice-foreign-org",
          organizationId: "org-other",
          locationId,
          familyId: "family-valid",
          status: "due",
          voidedAt: null,
          lineType: "monthly_fee",
          servicePeriodStart: "2026-10-01",
          servicePeriodEnd: "2026-10-31",
        },
        {
          id: "invoice-foreign-site",
          invoiceId: "invoice-foreign-site",
          organizationId: orgId,
          locationId: "location-other",
          familyId: "family-valid",
          status: "due",
          voidedAt: null,
          lineType: "monthly_fee",
          servicePeriodStart: "2026-10-01",
          servicePeriodEnd: "2026-10-31",
        },
      ],
    };
    const tx = makeTx();
    setFixture(rows, tx);

    const result = await getMonthlyInvoiceOptions({
      organizationId: orgId,
      locationId,
      servicePeriod: "2026-10",
      actor: { userId: "user-1", memberId: "member-1", role: "owner" },
    });

    expect(result.pricePlans.map((plan) => plan.id)).toEqual(["plan-valid"]);
    expect(result.families).toHaveLength(1);
    expect(result.families[0]).toMatchObject({
      familyId: "family-valid",
      existingInvoiceId: null,
      canIssue: true,
    });
    expect(
      result.families[0].payers.map((payer) => payer.familyPayerId)
    ).toEqual(["payer-valid"]);
  });

  it("blocks adjacent historical assignments that both overlap the service month", async () => {
    const orgId = "org-1";
    const locationId = "location-1";
    const rows = {
      locations: [
        {
          id: locationId,
          organizationId: orgId,
          isActive: true,
          timezone: "Europe/Madrid",
        },
      ],
      pricePlans: [
        {
          id: "plan-old",
          organizationId: orgId,
          isActive: true,
          cadence: "monthly",
          name: "Cuota anterior",
          amountCents: 10000,
          currency: "EUR",
        },
        {
          id: "plan-current",
          organizationId: orgId,
          isActive: true,
          cadence: "monthly",
          name: "Cuota actual",
          amountCents: 12000,
          currency: "EUR",
        },
      ],
      enrollments: [
        {
          id: "enrollment-1",
          enrollmentId: "enrollment-1",
          organizationId: orgId,
          locationId,
          status: "active",
          startsOn: "2026-01-01",
          endsOn: null,
          athleteId: "athlete-1",
          classTemplateId: "template-1",
          className: "Grupo",
          classEffectiveFrom: "2026-01-01",
          classEffectiveTo: null,
          athleteName: "Atleta Uno",
          familySortName: "Uno",
          givenSortName: "Atleta",
        },
      ],
      familyMembers: [
        {
          id: "membership-1",
          memberId: "membership-1",
          organizationId: orgId,
          athleteId: "athlete-1",
          familyId: "family-1",
          startsOn: "2026-01-01",
          endsOn: null,
          familyIsActive: true,
        },
      ],
      enrollmentPriceAssignments: [
        {
          id: "assignment-1-old",
          organizationId: orgId,
          locationId,
          enrollmentId: "enrollment-1",
          pricePlanId: "plan-old",
          currency: "EUR",
          unitAmountCents: 10000,
          startsOn: "2026-01-01",
          endsOn: "2026-10-15",
        },
        {
          id: "assignment-2-current",
          organizationId: orgId,
          locationId,
          enrollmentId: "enrollment-1",
          pricePlanId: "plan-current",
          currency: "EUR",
          unitAmountCents: 12000,
          startsOn: "2026-10-16",
          endsOn: null,
        },
      ],
      pricePlanClassTemplateCoverage: [
        {
          id: "coverage-old",
          organizationId: orgId,
          locationId,
          pricePlanId: "plan-old",
          classTemplateId: "template-1",
          startsOn: "2026-01-01",
          endsOn: null,
        },
        {
          id: "coverage-current",
          organizationId: orgId,
          locationId,
          pricePlanId: "plan-current",
          classTemplateId: "template-1",
          startsOn: "2026-01-01",
          endsOn: null,
        },
      ],
      familyPayers: [
        {
          id: "payer-1",
          familyPayerId: "payer-1",
          organizationId: orgId,
          familyId: "family-1",
          startsOn: "2026-01-01",
          endsOn: null,
          isPrimary: true,
          displayName: "Tutor",
        },
      ],
      invoices: [],
    };
    setFixture(rows, makeTx());

    const result = await getMonthlyInvoiceOptions({
      organizationId: orgId,
      locationId,
      servicePeriod: "2026-10",
      actor: { userId: "user-1", memberId: "member-1", role: "owner" },
    });

    expect(result.families[0].enrollments[0]).toMatchObject({
      assignedPrice: null,
      blockingReasons: ["PRICE_ASSIGNMENT_AMBIGUOUS"],
    });
    expect(result.families[0].blockingReasons).toContain(
      "PRICE_ASSIGNMENT_AMBIGUOUS"
    );
  });

  it.each([
    {
      name: "class ending 4 November does not cover December",
      servicePeriod: "2026-12",
      classEffectiveFrom: "2026-11-01",
      classEffectiveTo: "2026-11-04",
      enrollmentStartsOn: "2026-11-01",
      canIssue: false,
    },
    {
      name: "class starting after the first day does not cover the month",
      servicePeriod: "2026-10",
      classEffectiveFrom: "2026-10-02",
      classEffectiveTo: null,
      canIssue: false,
    },
    {
      name: "inclusive class bounds cover the full month",
      servicePeriod: "2026-10",
      classEffectiveFrom: "2026-10-01",
      classEffectiveTo: "2026-10-31",
      canIssue: true,
    },
    {
      name: "an open-ended class covers the month",
      servicePeriod: "2026-10",
      classEffectiveFrom: "2026-10-01",
      classEffectiveTo: null,
      canIssue: true,
    },
  ])("$name", async (input) => {
    const fixture = buildClassPeriodFixture(input);
    setFixture(fixture.rows, makeTx());

    const result = await getMonthlyInvoiceOptions({
      organizationId: fixture.orgId,
      locationId: fixture.locationId,
      servicePeriod: input.servicePeriod,
      actor: { userId: "user-1", memberId: "member-1", role: "owner" },
    });
    const family = result.families[0];

    expect(family?.canIssue).toBe(input.canIssue);
    if (input.canIssue) {
      expect(family?.blockingReasons).not.toContain(
        "CLASS_PERIOD_INCOMPLETE"
      );
      expect(family?.totalAmountCents).toBe(10000);
    } else {
      expect(family?.blockingReasons).toContain("CLASS_PERIOD_INCOMPLETE");
      expect(family?.lines).toEqual([]);
      expect(family?.enrollments[0]).toMatchObject({ billable: false });
    }
  });
});

function buildClassPeriodFixture(input: {
  servicePeriod: string;
  classEffectiveFrom: string;
  classEffectiveTo: string | null;
  enrollmentStartsOn?: string;
}) {
  const orgId = "org-period";
  const locationId = "location-period";
  const periodStart = `${input.servicePeriod}-01`;
  return {
    orgId,
    locationId,
    rows: {
      locations: [
        {
          id: locationId,
          organizationId: orgId,
          isActive: true,
          timezone: "Europe/Madrid",
        },
      ],
      pricePlans: [
        {
          id: "plan-period",
          organizationId: orgId,
          isActive: true,
          cadence: "monthly",
          name: "Cuota mensual",
          amountCents: 10000,
          currency: "EUR",
        },
      ],
      enrollments: [
        {
          id: "enrollment-period",
          enrollmentId: "enrollment-period",
          organizationId: orgId,
          locationId,
          status: "active",
          startsOn: input.enrollmentStartsOn ?? periodStart,
          endsOn: null,
          athleteId: "athlete-period",
          classTemplateId: "template-period",
          className: "Grupo mensual",
          classEffectiveFrom: input.classEffectiveFrom,
          classEffectiveTo: input.classEffectiveTo,
          athleteName: "Gimnasta",
          familySortName: "Tutor",
          givenSortName: "Gimnasta",
        },
      ],
      familyMembers: [
        {
          id: "member-period",
          memberId: "member-period",
          organizationId: orgId,
          athleteId: "athlete-period",
          familyId: "family-period",
          startsOn: "2026-01-01",
          endsOn: null,
          familyIsActive: true,
        },
      ],
      enrollmentPriceAssignments: [
        {
          id: "assignment-period",
          organizationId: orgId,
          locationId,
          enrollmentId: "enrollment-period",
          pricePlanId: "plan-period",
          currency: "EUR",
          unitAmountCents: 10000,
          startsOn: "2026-01-01",
          endsOn: null,
        },
      ],
      pricePlanClassTemplateCoverage: [
        {
          id: "coverage-period",
          organizationId: orgId,
          locationId,
          pricePlanId: "plan-period",
          classTemplateId: "template-period",
          startsOn: "2026-01-01",
          endsOn: null,
        },
      ],
      familyPayers: [
        {
          id: "payer-period",
          familyPayerId: "payer-period",
          organizationId: orgId,
          familyId: "family-period",
          startsOn: "2026-01-01",
          endsOn: null,
          isPrimary: true,
          displayName: "Tutor",
        },
      ],
      invoices: [],
    },
  };
}

function buildTwoAthleteCurrencyFixture(secondCurrency: "EUR" | "MXN") {
  const fixture = buildClassPeriodFixture({
    servicePeriod: "2026-10",
    classEffectiveFrom: "2026-01-01",
    classEffectiveTo: null,
  });
  const firstEnrollment = fixture.rows.enrollments[0];
  const firstMember = fixture.rows.familyMembers[0];
  const firstAssignment = fixture.rows.enrollmentPriceAssignments[0];
  const firstCoverage = fixture.rows.pricePlanClassTemplateCoverage[0];
  const secondAmountCents = secondCurrency === "EUR" ? 5000 : 2500;
  const secondPricePlanId =
    secondCurrency === "EUR" ? "plan-eur-second" : "plan-mxn";

  fixture.rows.pricePlans.push({
    ...fixture.rows.pricePlans[0],
    id: secondPricePlanId,
    name: `Cuota mensual ${secondCurrency}`,
    currency: secondCurrency,
    amountCents: secondAmountCents,
  });
  fixture.rows.pricePlanClassTemplateCoverage.push({
    ...firstCoverage,
    id: `coverage-${secondCurrency.toLowerCase()}-second`,
    pricePlanId: secondPricePlanId,
  });

  fixture.rows.enrollments.push({
    ...firstEnrollment,
    id: "enrollment-second",
    enrollmentId: "enrollment-second",
    athleteId: "athlete-second",
    athleteName: "Gimnasta Dos",
    givenSortName: "Dos",
  });
  fixture.rows.familyMembers.push({
    ...firstMember,
    id: "member-second",
    memberId: "member-second",
    athleteId: "athlete-second",
  });
  fixture.rows.enrollmentPriceAssignments.push({
    ...firstAssignment,
    id: "assignment-second",
    enrollmentId: "enrollment-second",
    pricePlanId: secondPricePlanId,
    currency: secondCurrency,
    unitAmountCents: secondAmountCents,
  });

  return fixture;
}

describe("monthly invoice currency totals", () => {
  it("does not sum a mixed-currency family total and preserves each line", async () => {
    const fixture = buildTwoAthleteCurrencyFixture("MXN");
    setFixture(fixture.rows, makeTx());

    const result = await getMonthlyInvoiceOptions({
      organizationId: fixture.orgId,
      locationId: fixture.locationId,
      servicePeriod: "2026-10",
      actor: { userId: "user-1", memberId: "member-1", role: "owner" },
    });
    const family = result.families[0];

    expect(family).toMatchObject({
      currency: null,
      totalAmountCents: null,
      canIssue: false,
    });
    expect(family?.blockingReasons).toContain("CURRENCY_MISMATCH");
    expect(family?.quoteHash).toEqual(expect.any(String));
    expect(
      family?.lines.map(({ athleteId, pricePlanId, amountCents, currency }) => ({
        athleteId,
        pricePlanId,
        amountCents,
        currency,
      }))
    ).toEqual([
      {
        athleteId: "athlete-period",
        pricePlanId: "plan-period",
        amountCents: 10000,
        currency: "EUR",
      },
      {
        athleteId: "athlete-second",
        pricePlanId: "plan-mxn",
        amountCents: 2500,
        currency: "MXN",
      },
    ]);
  });

  it("keeps the total for a family whose lines use one currency", async () => {
    const fixture = buildTwoAthleteCurrencyFixture("EUR");
    setFixture(fixture.rows, makeTx());

    const result = await getMonthlyInvoiceOptions({
      organizationId: fixture.orgId,
      locationId: fixture.locationId,
      servicePeriod: "2026-10",
      actor: { userId: "user-1", memberId: "member-1", role: "owner" },
    });
    const family = result.families[0];

    expect(family).toMatchObject({
      currency: "EUR",
      totalAmountCents: 15000,
      canIssue: true,
    });
    expect(family?.blockingReasons).not.toContain("CURRENCY_MISMATCH");
    expect(family?.lines.map((line) => line.amountCents)).toEqual([10000, 5000]);
  });
});
