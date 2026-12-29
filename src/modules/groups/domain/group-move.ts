import { z } from "zod";

import type { InvoiceMonth } from "@/modules/billing/domain/invoice-outlook";

import type { JoinFee } from "./join-fee";

/** Query of `GET` and body of `POST /groups/{groupId}/moves`; `groupId` is the new group. */
export const groupMoveSchema = z
  .object({ organizationId: z.guid(), athleteId: z.guid(), fromGroupId: z.guid() })
  .strict();
export type GroupMoveRequest = z.infer<typeof groupMoveSchema>;

/** Query of `GET` and body of `POST /groups/{groupId}/leave`; `groupId` is the group she leaves. */
export const groupLeaveSchema = groupMoveSchema.omit({ fromGroupId: true });

type MoveClass = { classTemplateId: string; name: string };

export type GroupMovePreview = {
  athleteId: string;
  athleteName: string;
  fromGroupId: string;
  /** Null: she only leaves. */
  toGroupId: string | null;
  /** Today at the site: last day in the old group and first in the new one. */
  movesOn: string;
  /** Classes of the old group she leaves. */
  leaves: MoveClass[];
  /** Classes of the old group she stays in: the new group, or another of hers, has them too. */
  keeps: MoveClass[];
  /** Classes of the new group she joins. `startsOn` is later when the class has not started yet. */
  joins: Array<MoveClass & { startsOn: string; full: boolean }>;
  /** True when she ends in no class of the new group's site, so no invoice is made for her there. */
  leftWithoutClass: boolean;
  /**
   * Money: these four are left out of the answer for who does not see it (a manager).
   * What she pays today in the classes she leaves: her own amount, not today's price of the plan. Null when they have
   * no fee or not the same one.
   */
  currentAmountCents?: number | null;
  /**
   * Her fee in the classes she joins, or why there is none; null when she joins none.
   */
  fee?: JoinFee | null;
  /** First month invoiced with it (YYYY-MM); null when there is none or she already pays it. */
  feeFrom?: string | null;
  /** Her family's invoices of this month and the next, before and after. Not when she cannot move. */
  invoices?: InvoiceMonth[];
  /** False when the group or one of the classes in `joins` is full: moving would answer 409. */
  canMove: boolean;
  /** The new group has no free place. */
  groupFull: boolean;
};

export type GroupLeaveResult = Pick<GroupMovePreview, "athleteId" | "fromGroupId" | "movesOn"> & { replayed: boolean };

export type GroupMoveResult = Omit<GroupMovePreview, "canMove" | "groupFull" | "invoices" | "currentAmountCents"> & {
  membershipId: string;
  replayed: boolean;
};
