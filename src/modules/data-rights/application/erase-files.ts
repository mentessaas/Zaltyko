import { sql } from "drizzle-orm";

import { db } from "@/db";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/** Whatever is kept under the id of the club, or of a person, in any bucket. Not the evidence Zaltyko keeps of a dispute about its directory. */
export async function removeFiles(owner: string): Promise<void> {
  const present = await db.execute(sql`select to_regclass('storage.objects') is not null as present`);
  if (present.rows[0]?.present !== true) return;
  const files = await db.execute(sql`
    select bucket_id, array_agg(name) as names from storage.objects
    where position(${owner} in name) > 0
      and not exists (select 1 from public.directory_claims kept where kept.retain_evidence and kept.evidence_path = name)
    group by bucket_id
  `);
  for (const { bucket_id: bucket, names } of files.rows as { bucket_id: string; names: string[] }[]) {
    for (let from = 0; from < names.length; from += 100) {
      const { error } = await getSupabaseAdminClient().storage.from(bucket).remove(names.slice(from, from + 100));
      if (error) throw new Error(`storage:${error.message}`);
    }
  }
}
