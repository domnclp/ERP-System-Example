import "server-only";
import { createClient } from "@/lib/supabase/server";
import { parseTheme } from "@/lib/theme";

// The signed-in admin's saved theme (DES-8); System until they choose one.
// RLS shows each admin only their own row, so no id is needed.
export async function loadMyTheme() {
  const supabase = await createClient();
  const { data } = await supabase.from("admin_preferences").select("theme").maybeSingle();
  return parseTheme(data?.theme);
}
