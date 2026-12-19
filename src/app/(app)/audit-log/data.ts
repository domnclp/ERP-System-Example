import "server-only";
import { addDays } from "@/lib/cutoffs";
import { selectAll } from "@/lib/select-all";
import { readData } from "@/lib/supabase/read-data";
import { createClient } from "@/lib/supabase/server";

// The log's entries for Manila days `start` to `end`, newest first (REC-4).
export async function loadAuditLog({ start, end }: { start: string; end: string }) {
  const supabase = await createClient();
  return readData(await selectAll((from, to) =>
    supabase
      .from("audit_log")
      .select("id, happened_at, table_name, action, record_id, subject, old, new, actor_name, source")
      .gte("happened_at", `${start}T00:00:00+08:00`)
      .lt("happened_at", `${addDays(end, 1)}T00:00:00+08:00`)
      .order("id", { ascending: false })
      .range(from, to),
  ));
}
