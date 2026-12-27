import { describe, expect, it, vi } from "vitest";

import { retrieveWholeInvoice } from "@/modules/saas-billing/application/stripe-invoice";

type Client = Parameters<typeof retrieveWholeInvoice>[0];

describe("an invoice with all its lines", () => {
  const all = vi.fn(async () => [{ id: "proration" }, { id: "plan" }]);
  const stripe = (has_more: boolean) => {
    const invoices = {
      retrieve: vi.fn(async (_reference: string, ..._more: unknown[]) => ({ id: "in_1", lines: { has_more, data: [{ id: "proration" }] } })),
      listLineItems: vi.fn((_reference: string, _params: unknown) => ({ autoPagingToArray: all })),
    };
    return { invoices, client: { invoices } as unknown as Client };
  };

  it("reads the other pages when there are more", async () => {
    const { client, invoices } = stripe(true);
    expect(await retrieveWholeInvoice(client, "in_1")).toEqual({ id: "in_1", lines: { has_more: false, data: [{ id: "proration" }, { id: "plan" }] } });
    expect(invoices.listLineItems).toHaveBeenCalledWith("in_1", { limit: 100 });
  });

  it("asks once when they all came, and never expands `price`, which lines no longer have", async () => {
    const { client, invoices } = stripe(false);
    expect(await retrieveWholeInvoice(client, "in_1")).toMatchObject({ lines: { data: [{ id: "proration" }] } });
    expect(invoices.retrieve.mock.calls).toEqual([["in_1"]]);
    expect(invoices.listLineItems).not.toHaveBeenCalled();
  });
});
