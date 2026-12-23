/** What a gymnast finds on her family's monthly invoice at a site. */
export type InvoiceOutlook = {
  /**
   * - `issued`: the family's invoice of that month is already out. Nothing changes it.
   * - `goes_out`: it can be issued, with her on it for `amountCents`.
   * - `waits`: it cannot be issued until somebody looks at it, for her or for a sister.
   * - `not_on_it`: nothing is charged for her that month.
   */
  state: "issued" | "goes_out" | "waits" | "not_on_it";
  amountCents: number | null;
};

/** One month (YYYY-MM), as it is and as it would be. */
export type InvoiceMonth = { month: string; before: InvoiceOutlook; after: InvoiceOutlook };
