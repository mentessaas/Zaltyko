// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  OwnerMonthlyInvoiceWorkspace,
  type MonthlyInvoiceOptionsResponse,
} from "@/components/owner-dashboard/OwnerMonthlyInvoiceWorkspace";

const familyId = "10000000-0000-4000-8000-000000000101";
const payerId = "10000000-0000-4000-8000-000000000102";
const enrollmentA = "10000000-0000-4000-8000-000000000103";
const enrollmentB = "10000000-0000-4000-8000-000000000104";

function options(
  overrides: Partial<MonthlyInvoiceOptionsResponse> = {}
): MonthlyInvoiceOptionsResponse {
  return {
    organizationId: "10000000-0000-4000-8000-000000000111",
    locationId: "10000000-0000-4000-8000-000000000112",
    servicePeriod: "2026-10",
    servicePeriodStart: "2026-10-01",
    servicePeriodEnd: "2026-10-31",
    timezone: "Europe/Madrid",
    pricingNote: "Tarifa mensual completa; no se prorratea.",
    pricePlans: [],
    families: [
      {
        familyId,
        athleteNames: ["Gimnasta sintética A", "Gimnasta sintética B"],
        payers: [
          {
            familyPayerId: payerId,
            displayName: "Pagador adulto sintético",
            isPrimary: true,
          },
        ],
        enrollments: [
          {
            enrollmentId: enrollmentA,
            athleteId: "10000000-0000-4000-8000-000000000201",
            athleteName: "Gimnasta sintética A",
            status: "active",
            billable: true,
            blockingReasons: [],
            assignedPrice: {
              pricePlanId: "plan-a",
              name: "Tarifa mensual sintética A",
              amountCents: 1500,
              currency: "EUR",
              startsOn: "2026-09-01",
              endsOn: null,
            },
          },
          {
            enrollmentId: enrollmentB,
            athleteId: "10000000-0000-4000-8000-000000000202",
            athleteName: "Gimnasta sintética B",
            status: "active",
            billable: true,
            blockingReasons: [],
            assignedPrice: {
              pricePlanId: "plan-b",
              name: "Tarifa mensual sintética B",
              amountCents: 1200,
              currency: "EUR",
              startsOn: "2026-09-01",
              endsOn: null,
            },
          },
        ],
        lines: [
          {
            athleteId: "10000000-0000-4000-8000-000000000201",
            athleteName: "Gimnasta sintética A",
            pricePlanId: "plan-a",
            pricePlanName: "Tarifa mensual sintética A",
            amountCents: 3500,
            currency: "EUR",
            coveredEnrollments: [
              {
                enrollmentId: enrollmentA,
                classTemplateId: "10000000-0000-4000-8000-000000000301",
                className: "Precompetición",
                assignmentId: "10000000-0000-4000-8000-000000000401",
              },
              {
                enrollmentId: "10000000-0000-4000-8000-000000000105",
                classTemplateId: "10000000-0000-4000-8000-000000000302",
                className: "Aro avanzado",
                assignmentId: "10000000-0000-4000-8000-000000000402",
              },
            ],
          },
          {
            athleteId: "10000000-0000-4000-8000-000000000202",
            athleteName: "Gimnasta sintética B",
            pricePlanId: "plan-b",
            pricePlanName: "Tarifa mensual sintética B",
            amountCents: 2000,
            currency: "EUR",
            coveredEnrollments: [
              {
                enrollmentId: enrollmentB,
                classTemplateId: "10000000-0000-4000-8000-000000000303",
                className: "Sábados",
                assignmentId: "10000000-0000-4000-8000-000000000403",
              },
            ],
          },
        ],
        conflicts: [],
        totalAmountCents: 5200,
        currency: "EUR",
        blockingReasons: [],
        canIssue: true,
        quoteHash: "synthetic-server-quote-hash",
        existingInvoiceId: null,
        existingInvoiceVoided: false,
      },
    ],
    unassignedEnrollments: [],
    ...overrides,
  };
}

function renderWorkspace(
  props: Partial<React.ComponentProps<typeof OwnerMonthlyInvoiceWorkspace>> = {}
) {
  const handlers = {
    onFamilyChange: vi.fn(),
    onServicePeriodChange: vi.fn(),
    onDueDateChange: vi.fn(),
    onRetry: vi.fn(),
    onAssignTariff: vi.fn(),
    onLinkFamily: vi.fn(),
    onAssignPayer: vi.fn(),
    onIssue: vi.fn(),
  };
  render(
    <OwnerMonthlyInvoiceWorkspace
      state="ready"
      options={options()}
      selectedFamilyId={familyId}
      dueDate="2026-10-31"
      {...handlers}
      {...props}
    />
  );
  return handlers;
}

afterEach(cleanup);

describe("OwnerMonthlyInvoiceWorkspace", () => {
  it("explica la vigencia incompleta de la clase y bloquea la emisión", async () => {
    const user = userEvent.setup();
    const base = options();
    const family = base.families[0]!;
    const handlers = renderWorkspace({
      options: options({
        families: [
          {
            ...family,
            blockingReasons: ["CLASS_PERIOD_INCOMPLETE"],
            enrollments: family.enrollments.map((enrollment) => ({
              ...enrollment,
              billable: false,
              blockingReasons: ["CLASS_PERIOD_INCOMPLETE"],
            })),
            lines: [],
            totalAmountCents: 0,
            canIssue: false,
            quoteHash: null,
          },
        ],
      }),
    });

    expect(
      screen.getAllByText("La clase no está vigente durante todo este periodo.")
        .length
    ).toBeGreaterThan(0);
    await user.selectOptions(screen.getByLabelText("Quién paga"), payerId);
    expect(
      screen.getByRole("button", { name: /Emitir cuota pendiente/ })
    ).toBeDisabled();
    expect(handlers.onIssue).not.toHaveBeenCalled();
  });

  it("enseña antes de emitir las clases que empiezan a contar el mes siguiente", async () => {
    const user = userEvent.setup();
    const family = options().families[0]!;
    const handlers = renderWorkspace({
      options: options({
        families: [
          {
            ...family,
            enrollments: [
              ...family.enrollments,
              {
                ...family.enrollments[0]!,
                enrollmentId: "10000000-0000-4000-8000-000000000106",
                billable: false,
                assignedPrice: null,
              },
            ],
            countingFromNextMonth: [
              {
                enrollmentId: "10000000-0000-4000-8000-000000000106",
                athleteName: "Gimnasta sintética A",
                className: "Refuerzo",
                startsOn: "2026-10-12",
                countsFrom: "2026-11-01",
              },
            ],
          },
        ],
      }),
    });

    const notice = screen.getByRole("region", { name: "Clases que todavía no cuentan" });
    expect(notice).toHaveTextContent(
      "Gimnasta sintética A, Refuerzo: empezó el 12 de octubre y cuenta desde noviembre de 2026."
    );
    // Este mes no se le pide nada a esa clase, tampoco una tarifa.
    expect(screen.queryByText("Inscripciones que requieren atención")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Quién paga"), payerId);
    await user.click(screen.getByRole("button", { name: /Emitir cuota pendiente/ }));
    expect(handlers.onIssue).toHaveBeenCalledTimes(1);
  });

  it("enseña antes de emitir quién cambió de clase y la cuota que tenía", () => {
    const family = options().families[0]!;
    renderWorkspace({
      options: options({
        families: [
          {
            ...family,
            changedClass: [
              {
                athleteId: "10000000-0000-4000-8000-000000000201",
                athleteName: "Gimnasta sintética A",
                leftClasses: [
                  { enrollmentId: enrollmentA, className: "Precompetición", leftOn: "2026-10-10" },
                  { enrollmentId: enrollmentB, className: "Sábados", leftOn: "2026-10-11" },
                ],
                newClassNames: ["Refuerzo"],
                amountCents: 3500,
                currency: "EUR",
              },
            ],
          },
        ],
      }),
    });
    expect(screen.getByRole("region", { name: "Han cambiado de clase" })).toHaveTextContent(
      /Gimnasta sintética A estaba en Precompetición hasta el 10 de octubre y Sábados hasta el 11 de octubre y ahora va a Refuerzo\. Este mes paga la cuota que tenía en Precompetición y Sábados: 35,00\s€\./
    );
  });

  it("no repite ese aviso cuando la cuota del mes ya está emitida", () => {
    const family = options().families[0]!;
    renderWorkspace({
      options: options({
        families: [
          {
            ...family,
            canIssue: false,
            existingInvoiceId: "10000000-0000-4000-8000-000000000900",
            blockingReasons: ["PERIOD_ALREADY_INVOICED"],
            changedClass: [
              {
                athleteId: "10000000-0000-4000-8000-000000000201",
                athleteName: "Gimnasta sintética A",
                leftClasses: [{ enrollmentId: enrollmentA, className: "Precompetición", leftOn: "2026-10-10" }],
                newClassNames: ["Refuerzo"],
                amountCents: 3500,
                currency: "EUR",
              },
            ],
          },
        ],
      }),
    });
    expect(screen.queryByText("Han cambiado de clase")).toBeNull();
  });

  it.each([
    ["CLASS_CHANGE_FEE_UNCLEAR", /no se puede tomar del recibo del mes pasado/],
    ["CLASS_CHANGE_NOT_INVOICED", /ya se emitió y no la incluye/],
    ["CLASS_CHANGE_AFTER_PAUSE", /Tenía su clase en pausa/],
    ["CLASS_CHANGE_AFTER_GAP", /más de una semana sin clase/],
  ])("explica la duda %s", (reason, text) => {
    const family = options().families[0]!;
    renderWorkspace({ options: options({ families: [{ ...family, blockingReasons: [reason], canIssue: false }] }) });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("explica que este mes no hay cuota cuando todas las clases son nuevas", () => {
    const family = options().families[0]!;
    renderWorkspace({
      options: options({
        families: [{ ...family, lines: [], blockingReasons: ["COUNTING_FROM_NEXT_MONTH"], canIssue: false }],
      }),
    });
    expect(
      screen.getByText("Sus clases empiezan a contar el mes que viene: este mes no hay cuota que emitir.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Clases que todavía no cuentan" })).toBeNull();
  });

  it.each([
    [
      "PERIOD_INVOICED_WITHOUT_SITE",
      "Esta familia ya tiene una cuota de este periodo sin sede asignada; revísala antes de emitir otra.",
    ],
    [
      "PERIOD_INVOICED_WITHOUT_SITE_VOIDED",
      "Esta familia tiene una cuota de este periodo sin sede asignada que está anulada; no se puede emitir otra desde esta pantalla.",
    ],
  ])(
    "explica %s con su propio texto y no deja emitir",
    async (reason, text) => {
      const user = userEvent.setup();
      const family = options().families[0]!;
      const handlers = renderWorkspace({
        options: options({
          families: [
            { ...family, blockingReasons: [reason], canIssue: false },
          ],
        }),
      });

      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
      await user.selectOptions(screen.getByLabelText("Quién paga"), payerId);
      expect(
        screen.getByRole("button", { name: /Emitir cuota pendiente/ })
      ).toBeDisabled();
      expect(handlers.onIssue).not.toHaveBeenCalled();
    }
  );

  it("muestra una tarifa por gimnasta y clases cubiertas sin recalcular el total del servidor", () => {
    renderWorkspace();

    const breakdown = screen.getByRole("list", {
      name: "Desglose por gimnasta",
    });
    const athleteLines = within(breakdown).getAllByRole("listitem");
    expect(athleteLines).toHaveLength(2);
    expect(athleteLines[0]).toHaveTextContent("Gimnasta sintética A");
    expect(athleteLines[0]).toHaveTextContent("Precompetición");
    expect(athleteLines[0]).toHaveTextContent("Aro avanzado");
    expect(athleteLines[0]).toHaveTextContent(/35,00\s*€/);
    expect(within(athleteLines[0]!).getAllByText(/35,00\s*€/)).toHaveLength(1);
    expect(athleteLines[0]).not.toHaveTextContent(/70,00\s*€/);
    expect(athleteLines[1]).toHaveTextContent("Gimnasta sintética B");
    expect(athleteLines[1]).toHaveTextContent("Sábados");
    expect(athleteLines[1]).toHaveTextContent(/20,00\s*€/);
    expect(athleteLines[0]).toHaveClass("sm:grid-cols-[minmax(0,1fr)_auto]");
    expect(
      screen.getByText("Total de la cuota").parentElement
    ).toHaveTextContent(/52,00\s*€/);
    expect(
      screen.getByRole("button", { name: /Emitir cuota pendiente · 52,00/ })
    ).toBeDisabled();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Registrar pago/ })
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Quién paga")).toHaveValue("");
    expect(
      screen.queryByRole("group", { name: /¿Emitir/ })
    ).not.toBeInTheDocument();
  });

  it.each([
    [
      "tarifas distintas",
      "ATHLETE_TARIFF_CONFLICT" as const,
      "Esta gimnasta tiene tarifas distintas entre sus clases mensuales.",
    ],
    [
      "cobertura incompleta",
      "TARIFF_COVERAGE_INCOMPLETE" as const,
      "La tarifa no cubre todas las clases mensuales de esta gimnasta.",
    ],
  ])(
    "bloquea la emisión con conflicto de %s aunque canIssue y quoteHash lleguen habilitados",
    async (_label, code, conflictMessage) => {
      const user = userEvent.setup();
      renderWorkspace({
        options: options({
          families: [
            {
              ...options().families[0]!,
              conflicts: [
                {
                  athleteId: "10000000-0000-4000-8000-000000000201",
                  code,
                  enrollmentIds: [enrollmentA, enrollmentB],
                },
              ],
            },
          ],
        }),
      });

      expect(await screen.findByRole("alert")).toHaveTextContent(
        conflictMessage
      );
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Gimnasta sintética A"
      );
      await user.selectOptions(screen.getByLabelText("Quién paga"), payerId);
      expect(
        screen.getByRole("button", { name: /Emitir cuota pendiente/ })
      ).toBeDisabled();
    }
  );

  it("emite con un clic la familia, pagador, periodo, fecha y quoteHash sin mandar importe ni líneas", async () => {
    const user = userEvent.setup();
    const handlers = renderWorkspace();

    await user.selectOptions(screen.getByLabelText("Quién paga"), payerId);
    await user.click(
      screen.getByRole("button", { name: /Emitir cuota pendiente/ })
    );

    expect(handlers.onIssue).toHaveBeenCalledWith({
      organizationId: "10000000-0000-4000-8000-000000000111",
      locationId: "10000000-0000-4000-8000-000000000112",
      familyId,
      familyPayerId: payerId,
      servicePeriod: "2026-10",
      dueDate: "2026-10-31",
      quoteHash: "synthetic-server-quote-hash",
    });
  });

  it("restablece el pagador cuando se guarda un vínculo familiar, aunque la familia no cambie", async () => {
    const user = userEvent.setup();
    const handlers = {
      onFamilyChange: vi.fn(),
      onDueDateChange: vi.fn(),
      onRetry: vi.fn(),
      onAssignTariff: vi.fn(),
      onLinkFamily: vi.fn(),
      onAssignPayer: vi.fn(),
      onIssue: vi.fn(),
    };
    const renderWorkspaceWithResetKey = (payerResetKey: number) => (
      <OwnerMonthlyInvoiceWorkspace
        state="ready"
        options={options()}
        selectedFamilyId={familyId}
        payerResetKey={payerResetKey}
        dueDate="2026-10-31"
        {...handlers}
      />
    );
    const view = render(renderWorkspaceWithResetKey(0));

    await user.selectOptions(screen.getByLabelText("Quién paga"), payerId);
    expect(screen.getByLabelText("Quién paga")).toHaveValue(payerId);

    view.rerender(renderWorkspaceWithResetKey(1));

    expect(screen.getByLabelText("Quién paga")).toHaveValue("");
    expect(
      screen.getByRole("button", { name: /Emitir cuota pendiente/ })
    ).toBeDisabled();
  });

  it("usa canIssue y bloqueo de servidor; los unassigned avisan sin bloquear otras familias", async () => {
    const user = userEvent.setup();
    const handlers = renderWorkspace({
      options: options({
        unassignedEnrollments: [
          {
            enrollmentId: enrollmentA,
            athleteId: "10000000-0000-4000-8000-000000000201",
            athleteName: "Gimnasta sin familia",
            status: "active",
            blockingReasons: ["FAMILY_REQUIRED"],
          },
        ],
      }),
    });
    await user.selectOptions(screen.getByLabelText("Quién paga"), payerId);
    expect(screen.getByText("Inscripciones sin familia")).toBeVisible();
    expect(
      screen.getByRole("button", { name: /Emitir cuota pendiente/ })
    ).toBeEnabled();
    await user.click(
      screen.getByRole("button", {
        name: /Vincular a una familia a Gimnasta sin familia/,
      })
    );
    expect(handlers.onLinkFamily).toHaveBeenCalledWith(enrollmentA);

    cleanup();
    renderWorkspace({
      options: options({
        families: [
          {
            ...options().families[0],
            canIssue: false,
            blockingReasons: ["PRICE_ASSIGNMENT_REQUIRED"],
          },
        ],
      }),
    });
    expect(
      screen.getByRole("button", { name: /Emitir cuota pendiente/ })
    ).toBeDisabled();
    expect(screen.getByText("Falta asignar una tarifa mensual.")).toBeVisible();
  });

  it("ofrece corregir tarifa, familia y pagador de una familia seleccionada", async () => {
    const user = userEvent.setup();
    const handlers = renderWorkspace({
      options: options({
        families: [
          {
            ...options().families[0],
            payers: [],
            enrollments: [
              {
                ...options().families[0].enrollments[0],
                assignedPrice: null,
                blockingReasons: [
                  "PRICE_ASSIGNMENT_REQUIRED",
                  "FAMILY_REQUIRED",
                ],
              },
            ],
            lines: [],
            totalAmountCents: null,
            currency: null,
            blockingReasons: ["FAMILY_PAYER_REQUIRED"],
            canIssue: false,
            quoteHash: null,
          },
        ],
      }),
    });
    await user.click(
      screen.getByRole("button", {
        name: /Asignar tarifa mensual a Gimnasta sintética A/,
      })
    );
    await user.click(
      screen.getByRole("button", {
        name: /Vincular a una familia a Gimnasta sintética A/,
      })
    );
    await user.click(
      screen.getByRole("button", { name: "Asignar un pagador adulto" })
    );
    expect(handlers.onAssignTariff).toHaveBeenCalledWith(enrollmentA);
    expect(handlers.onLinkFamily).toHaveBeenCalledWith(enrollmentA);
    expect(handlers.onAssignPayer).toHaveBeenCalledWith(familyId);
  });

  it("expone carga y permite reintentar errores; muestra actualización de cotización", async () => {
    const user = userEvent.setup();
    const handlers = renderWorkspace({ state: "loading", options: undefined });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Cargando cuotas mensuales"
    );

    cleanup();
    const errorHandlers = renderWorkspace({
      state: "error",
      options: undefined,
      errorMessage: "No disponible.",
    });
    expect(screen.getByRole("alert")).toHaveTextContent("No disponible.");
    await user.click(screen.getByRole("button", { name: "Volver a intentar" }));
    expect(errorHandlers.onRetry).toHaveBeenCalledOnce();
    expect(handlers.onRetry).not.toHaveBeenCalled();

    cleanup();
    renderWorkspace({ quoteNeedsReview: true });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "La cuota ha cambiado."
    );
  });
});
