"use server";

import { type FormResult, explainDbError } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { THEMES, type Theme } from "@/lib/theme";

// Saves the signed-in admin's theme to their account (DES-8). The browser has
// already switched and set the cookie; this makes it follow them elsewhere.
export async function saveTheme(theme: Theme): Promise<FormResult> {
  if (!THEMES.includes(theme)) return { error: "Choose System, Light or Dark.", at: Date.now() };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return { error: "Sign in again to save your theme.", at: Date.now() };

  const { error } = await supabase.from("admin_preferences").upsert({ user_id: userId, theme });
  if (error) return { error: explainDbError(error, "save your theme"), at: Date.now() };
  return { ok: "Saved.", at: Date.now() };
}
