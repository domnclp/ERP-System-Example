import "server-only";
import { selectAll } from "@/lib/select-all";
import { readData } from "@/lib/supabase/read-data";
import { createClient } from "@/lib/supabase/server";

// A cutoff's unused punches (ATT-11): every terminal punch on its days that
// didn't fill an attendance day, newest first. RLS limits it to Attendance View.
export async function loadUnusedPunches(start: string, end: string) {
  const supabase = await createClient();
  return readData(await selectAll((from, to) =>
    supabase
      .from("terminal_punches")
      .select("id, work_date, punch_time, terminal_id, employee_id, problem, employees(first_name, last_name, name_extension)")
      .eq("used", false)
      .gte("work_date", start)
      .lte("work_date", end)
      .order("work_date", { ascending: false })
      .order("punch_time", { ascending: false })
      .order("id")
      .range(from, to),
  ));
}

// How many there are, for the Attendance page's button.
export async function countUnusedPunches(start: string, end: string) {
  const supabase = await createClient();
  const { count } = await supabase
    .from("terminal_punches")
    .select("id", { count: "exact", head: true })
    .eq("used", false)
    .gte("work_date", start)
    .lte("work_date", end);
  return count ?? 0;
}
