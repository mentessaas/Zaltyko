import { describe, expect, it } from "vitest";
import { formatSaasAccessDate, resourceCapacityLabel, saasPaymentNotice } from "@/components/owner-dashboard/owner-saas-presentation";

describe("presentación SaaS sin decidir derechos", () => {
  it.each([null, undefined, "", "not-a-date"])("no inventa fecha para %s", value => {
    expect(formatSaasAccessDate(value)).toBeNull();
  });
  it("incluye hora y zona explícita en verano", () => {
    const label = formatSaasAccessDate("2026-10-22T19:01:00Z");
    expect(label).toContain("22 de octubre de 2026");
    expect(label).toContain("21:01");
    expect(label).toContain("hora de Madrid");
  });
  it("respeta el cambio de horario y no fija un desfase UTC", () => {
    expect(formatSaasAccessDate("2026-10-26T19:01:00Z")).toContain("20:01");
    expect(formatSaasAccessDate("2026-10-22T21:01:00+02:00")).toContain("21:01");
  });
  const club = { planCode: "starter", source: "stripe_subscription", effectiveUntil: "2027-01-04T09:22:00Z" };
  const free = { planCode: "free", source: "bootstrap", effectiveUntil: null };
  const periodEnd = "2026-12-28T09:22:00Z";
  const notice = (status: string, entitlement: typeof club | typeof free = club) =>
    saasPaymentNotice({ status, currentPeriodEndsAt: periodEnd }, entitlement);

  it("un pago fallido dice hasta cuándo sigue en Club, y no manda a unas facturas que no se ven", () => {
    expect(notice("past_due")).toContain("tu club sigue en Club hasta el 4 de enero.");
    expect(notice("past_due")).not.toMatch(/facturas|portal/);
  });
  it("pasado el margen dice que está en Gratis y que no se ha borrado nada", () => {
    expect(notice("past_due", free)).toContain("ha vuelto a Gratis. No se ha borrado nada");
    expect(notice("past_due", free)).not.toContain("sigue en Club");
  });
  it("no resuelve unpaid iniciando otra contratación", () => {
    expect(notice("unpaid")).toContain("No contrates el plan otra vez");
    expect(notice("unpaid")).not.toMatch(/facturas|portal/);
  });
  it("mientras se cobra la renovación lo explica, sin hablar de impago", () => {
    expect(notice("active")).toContain("Estamos cobrando la renovación");
    expect(notice("active")).not.toContain("No hemos podido");
  });
  it("dentro del periodo pagado no dice nada", () => {
    expect(notice("active", { ...club, effectiveUntil: periodEnd })).toBeNull();
  });
  it.each(["canceled", "trialing", "unknown"])("no inventa impago para %s", status => {
    expect(notice(status)).toBeNull();
  });
  it("distingue límite alcanzado de excedente", () => {
    expect(resourceCapacityLabel(30, 30, 0)).toBe("Límite alcanzado");
    expect(resourceCapacityLabel(31, 30, 1)).toBe("Excedente: 1");
    expect(resourceCapacityLabel(29, 30, 0)).toBeNull();
  });
  it("no trata un límite explícito ilimitado como lleno", () => {
    expect(resourceCapacityLabel(999, null, 0)).toBeNull();
    expect(resourceCapacityLabel(0, 0, 0)).toBe("Límite alcanzado");
  });
});
