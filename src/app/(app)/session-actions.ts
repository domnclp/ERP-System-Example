"use server";

import { createClient } from "@/lib/supabase/server";

// Signs out on the server, which clears the session cookies. The button then
// does a full page load, so signed-in pages don't need the Supabase browser
// client just for this.
export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
