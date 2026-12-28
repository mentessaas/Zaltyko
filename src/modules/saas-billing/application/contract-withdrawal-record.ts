import { sql } from "drizzle-orm";

import type { DatabaseClient } from "@/lib/db-transactions";
import type { SaasStripeEnvironment } from "./saas-billing-config";

/** One entry of the club's audit log, which nobody can change, for each contract. */
export function withdrawalRecordKey(environment: SaasStripeEnvironment, subscriptionReference: string): string {
  return `saas-contract-withdrawal:${environment}:${subscriptionReference}`;
}

/** What the plan of a club says it comes from once it has left the contract. */
export function withdrawnPlanReference(subscriptionReference: string): string {
  return `contract-withdrawal:${subscriptionReference}`;
}

/**
 * The club left this contract. An event of it that Stripe delivers late may not
 * give the plan back.
 */
export async function isContractWithdrawn(
  client: DatabaseClient,
  contract: { organizationId: string; environment: SaasStripeEnvironment; subscriptionReference: string }
): Promise<boolean> {
  const result = await client.execute(sql`
    select 1 as withdrawn from zaltyko.audit_log
    where organization_id = ${contract.organizationId}::uuid
      and idempotency_key = ${withdrawalRecordKey(contract.environment, contract.subscriptionReference)}
    limit 1
  `);
  return result.rows.length > 0;
}
