import type { getOwnerEnrollmentsPageData } from "@/modules/enrollments/application/enrollment-query-service";

export type EnrollmentBundle = Awaited<
  ReturnType<typeof getOwnerEnrollmentsPageData>
> & { filterLocationId: string | null };

export type Candidate = { id: string; name: string };

export type PricePlanOption = {
  id: string;
  name: string;
  /** Only for whoever sees money in the academy. */
  price: { amountCents: number; currency: string } | null;
  cadence: string;
};

export type StatusFilter =
  | "all"
  | "pending"
  | "trial"
  | "active"
  | "paused"
  | "cancelled"
  | "completed";

export type ChangeableStatus = "active" | "paused" | "cancelled" | "completed";
