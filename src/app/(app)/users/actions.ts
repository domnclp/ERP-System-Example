"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSuperAdmin, type Action, type Module } from "@/lib/auth";
import { ACTIONS, MODULES, offersAction } from "@/lib/access-labels";
import { createAdminClient } from "@/lib/supabase/admin";
import { type FormResult, explainDbError, isId, typedValues } from "@/lib/forms";


// About 100 years: an archived account can never sign in again.
const BLOCK_SIGN_IN = "876000h";

const NewAccount = z
  .object({
    email: z.email("Enter a valid Google email address.").transform((v) => v.trim().toLowerCase()),
    displayName: z.string().trim().min(1, "Enter the person's name."),
    roleId: z.uuid("Choose a role."),
    employeeId: z.string().refine((v) => !v || isId(v), "Choose their employee record.").optional(),
    notEmployee: z.literal("on").optional(),
  })
  .refine((v) => v.notEmployee || (v.employeeId && v.employeeId.length > 0), {
    message: "Choose their employee record, or tick “Not on the employee list”.",
    path: ["employeeId"],
  });

export async function createAccount(_prev: FormResult, formData: FormData): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can add accounts.", at: Date.now() };
  }

  const typed = typedValues(formData, ["email", "displayName", "roleId", "employeeId", "notEmployee"]);
  const failed = (error: string): FormResult => ({ error, values: typed, at: Date.now() });

  const parsed = NewAccount.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  const input = parsed.data;

  const admin = createAdminClient();
  const employeeId = input.notEmployee ? null : input.employeeId;

  // Re-adding an archived account's email restores that account (archive,
  // don't delete: documentation/adr/0003). Only an active account blocks the email.
  const { data: existing, error: lookupError } = await caller.supabase
    .from("admin_accounts")
    .select("user_id, archived_at")
    .eq("email", input.email)
    .maybeSingle();
  if (lookupError) return failed("Couldn't check for an existing account. Try again.");
  if (existing && !existing.archived_at) {
    return failed("An account with that email already exists.");
  }
  if (existing?.archived_at) {
    const authError = await allowSignInAgain(existing.user_id);
    if (authError) return failed(authError);
    const { data: restored, error } = await caller.supabase
      .from("admin_accounts")
      .update({
        display_name: input.displayName,
        role_id: input.roleId,
        employee_id: employeeId,
        archived_at: null,
      })
      .eq("user_id", existing.user_id)
      .eq("archived_at", existing.archived_at)
      .select("user_id")
      .maybeSingle();
    if (error || !restored) {
      return failed(
        error?.message.includes("employee_id")
          ? "That employee already has an account."
          : "Couldn't restore the account. Try again.",
      );
    }
    revalidatePath("/users", "layout");
    redirect(`/users/${existing.user_id}?note=restored`);
  }

  const created = await admin.auth.admin.createUser({ email: input.email, email_confirm: true });
  if (created.error || !created.data.user) {
    return failed(
      created.error?.message.toLowerCase().includes("already")
        ? "An account with that email already exists."
        : "Couldn't create the account. Try again.",
    );
  }

  // Auth gave the account a random password. Clear it, so it reads "No password" (ACC-2).
  const cleared = await admin.rpc("clear_generated_password", { p_user_id: created.data.user.id });
  if (cleared.error) {
    const undo = await admin.auth.admin.deleteUser(created.data.user.id);
    return failed(
      undo.error
        ? "Couldn't finish the account, and its sign-in was left behind. In Supabase, open Authentication > Users and delete this email, then add the account again."
        : "Couldn't create the account. Try again.",
    );
  }

  // The account row is written as the Super Admin, so RLS checks it too.
  const { error } = await caller.supabase.from("admin_accounts").insert({
    user_id: created.data.user.id,
    email: input.email,
    display_name: input.displayName,
    role_id: input.roleId,
    employee_id: employeeId,
    created_by: caller.userId,
  });
  if (error) {
    // Undo the sign-in identity so the email can be added again.
    await admin.auth.admin.deleteUser(created.data.user.id);
    return failed(
      error.message.includes("employee_id")
        ? "That employee already has an account."
        : "Couldn't save the account. Try again.",
    );
  }

  revalidatePath("/users", "layout");
  redirect(`/users/${created.data.user.id}?note=added`);
}

// Leaves Google as the only way back in (ACC-9): until a new second step is set up, a password
// or an open sign-in alone could add a key. They go first, so a failure partway leaves the
// account still asking for its second step.
async function clearSecondStep(userId: string) {
  const admin = createAdminClient();
  const cleared = await admin.rpc("clear_password_and_sessions", { p_user_id: userId });
  if (cleared.error) return false;
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId });
  if (error) return false;
  for (const factor of data.factors) {
    const { error } = await admin.auth.admin.mfa.deleteFactor({ userId, id: factor.id });
    if (error) return false;
  }
  return true;
}

// Keep the account archived until Auth is ready for a fresh sign-in.
async function allowSignInAgain(userId: string) {
  if (!(await clearSecondStep(userId))) {
    return "The account is still archived. Couldn't clear its second step and password. Try restoring it again.";
  }
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "none" });
  return error ? "The account is still archived. Couldn't unblock sign-in. Try restoring it again." : null;
}

// One-click restore from the Archived accounts page: same name, role, and
// employee link as before it was archived.
export async function restoreAccount(userId: string): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can restore accounts." };
  }
  if (!isId(userId)) return { error: "Refresh the page and try again." };

  const { data: account, error: lookupError } = await caller.supabase
    .from("admin_accounts").select("archived_at").eq("user_id", userId).maybeSingle();
  if (lookupError) return { error: "Couldn't load the account. Try again." };
  if (!account?.archived_at) return { error: "Choose an archived account to restore." };
  const authError = await allowSignInAgain(userId);
  if (authError) return { error: authError };

  const { data: restored, error } = await caller.supabase
    .from("admin_accounts")
    .update({ archived_at: null })
    .eq("user_id", userId)
    .eq("archived_at", account.archived_at)
    .select("user_id")
    .maybeSingle();
  if (error || !restored) {
    return {
      error: error?.message.includes("employee_id")
        ? "Their employee record now belongs to another account. Re-add their email on the Users page and pick a different record."
        : "Couldn't restore the account. Try again.",
    };
  }

  revalidatePath("/users", "layout");
  revalidatePath("/users/archived");
  return { ok: "Restored. They can sign in with Google again and will set up a new second step. Any password they had is cleared." };
}

export async function archiveAccount(userId: string): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can archive accounts." };
  }
  if (!isId(userId)) return { error: "Refresh the page and try again." };
  if (userId === caller.userId) return { error: "You can't archive your own account." };

  const { data: account, error: lookupError } = await caller.supabase
    .from("admin_accounts").select("archived_at").eq("user_id", userId).maybeSingle();
  if (lookupError || !account) return { error: "Couldn't load the account. Try again." };

  if (!account.archived_at) {
    const { data: archived, error } = await caller.supabase
      .from("admin_accounts")
      .update({ archived_at: new Date().toISOString() })
      .eq("user_id", userId)
      .is("archived_at", null)
      .select("user_id")
      .maybeSingle();
    if (error || !archived) return { error: "Couldn't archive the account. Try again." };
  }

  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: BLOCK_SIGN_IN });
  revalidatePath("/users", "layout");
  if (error) return { error: "Account archived. Couldn't block sign-in. Try blocking sign-in again." };
  return { ok: "Account archived. They can no longer sign in." };
}

// REC-1: any archived account can be deleted, which frees its email for a new
// invite. One that never did anything goes completely. One that entered,
// checked or decided things keeps its name on those records: Auth soft-deletes
// the sign-in and the account row is marked deleted.
export async function deleteAccount(userId: string): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can delete accounts." };
  }
  if (!isId(userId)) return { error: "Choose an account to delete." };

  const [account, inUse, employer] = await Promise.all([
    caller.supabase.from("admin_accounts").select("archived_at, deleted_at").eq("user_id", userId).maybeSingle(),
    caller.supabase.rpc("archived_accounts_in_use"),
    caller.supabase.from("employer").select("approved_by, prepared_by").maybeSingle(),
  ]);
  if (account.error || inUse.error || employer.error || !account.data || account.data.deleted_at) {
    return { error: "Couldn't load the account. Try again." };
  }
  if (!account.data.archived_at) return { error: "Archive the account before deleting it." };
  // Checked before Auth: a deleted sign-in can't be brought back.
  if (employer.data?.approved_by === userId || employer.data?.prepared_by === userId) {
    return { error: "This account signs payslips. Choose another signatory on the Employer page, then delete it." };
  }
  const used = Boolean(inUse.data?.includes(userId));

  // REC-4: Auth removes an unused account's row itself, so the row says who asked.
  const askedBy = (by: string | null) => caller.supabase.from("admin_accounts").update({ delete_requested_by: by }).eq("user_id", userId);
  if (!used) {
    const { error } = await askedBy(caller.userId);
    if (error) return { error: "Couldn't delete the account. Try again." };
  }
  // Auth goes first, so a failed second step leaves the account listed to delete again.
  const { error } = await createAdminClient().auth.admin.deleteUser(userId, used);
  if (error) {
    // Left set, a later delete by a script would be logged under this admin.
    if (!used) await askedBy(null);
    return { error: "Couldn't delete the account. Try again." };
  }

  if (used) {
    const { data, error } = await caller.supabase
      .from("admin_accounts")
      .update({ deleted_at: new Date().toISOString(), email: `deleted:${userId}`, role_id: null, employee_id: null })
      .eq("user_id", userId)
      .select("user_id");
    if (error || !data?.length) return { error: "The sign-in is deleted, but the account is still listed. Select Delete again." };
  }

  revalidatePath("/users", "layout");
  return { ok: "Account deleted. Its email can be invited again." };
}

export async function resetTwoFactor(userId: string): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can reset a second step." };
  }
  if (!isId(userId)) return { error: "Refresh the page and try again." };

  if (!(await clearSecondStep(userId))) return { error: "Couldn't reset the second step. Try again." };
  // REC-4: Auth holds the second step, so no trigger sees this change.
  const { error } = await caller.supabase.rpc("audit_two_factor_reset", { p_user: userId });
  if (error) return { error: "The second step was reset, but the audit log didn't record it. Select Reset second step again." };

  revalidatePath("/users", "layout");
  return { ok: "Second step reset. Their security keys, authenticator code and password are cleared, and they're signed out everywhere. They'll sign in with Google and set up a new second step." };
}

export async function createRole(_prev: FormResult, formData: FormData): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can create roles." };
  }
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Enter a role name.", at: Date.now() };

  const { data, error } = await caller.supabase.from("roles").insert({ name }).select("id").single();
  if (error || !data) {
    return {
      error: error?.code === "23505" ? "A role with that name already exists." : "Couldn't create the role.",
      values: { name },
      at: Date.now(),
    };
  }
  revalidatePath("/users", "layout");
  // values.id lets the Roles page pick the new role.
  return { ok: `Role “${name}” created. Tick its permissions.`, values: { id: data.id }, at: Date.now() };
}

// REC-1: an archived role no account holds can be deleted; archive comes first.
export async function deleteRole(roleId: string): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can delete roles." };
  }
  if (!isId(roleId)) return { error: "Refresh the page and try again." };
  const { data, error } = await caller.supabase.from("roles").delete().eq("id", roleId).not("archived_at", "is", null).select("id");
  if (error?.code === "23503") {
    return { error: "An account holds this role. Give it another role first. Archived accounts count too." };
  }
  if (error || !data?.length) return { error: "Couldn't delete the role. Try again." };

  revalidatePath("/users", "layout");
  return { ok: "Role deleted." };
}

// Archived first (adr/0003). Admins who still hold it keep their
// accounts but lose every permission until they get another role; the
// database guards the Super Admin role (protect_super_admin_role).
export async function setRoleArchived(roleId: string, archived: boolean): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can archive or restore roles." };
  }
  if (!isId(roleId) || typeof archived !== "boolean") return { error: "Refresh the page and try again." };
  const { error } = await caller.supabase
    .from("roles")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", roleId);
  if (error) {
    return {
      error: error.code === "23505"
        ? "Another role already has that name, so this one can't be restored."
        : archived ? "Couldn't archive the role. Try again." : "Couldn't restore the role. Try again.",
    };
  }
  revalidatePath("/users", "layout");
  return { ok: archived ? "Role archived." : "Role restored." };
}

export async function setRolePermission(
  roleId: string,
  module: Module,
  action: Action,
  enabled: boolean,
): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can change roles." };
  }
  if (!isId(roleId) || typeof enabled !== "boolean" || !MODULES.some((m) => m.key === module) || !ACTIONS.some((a) => a.key === action)) {
    return { error: "Refresh the page and try again." };
  }

  const { error } = enabled
    ? await caller.supabase.from("role_permissions").upsert({ role_id: roleId, module, action })
    : await caller.supabase
        .from("role_permissions")
        .delete()
        .match({ role_id: roleId, module, action });
  if (error) return { error: "Couldn't save that permission. Try again." };

  revalidatePath("/users", "layout");
  return {};
}

// ---------------------------------------------------------------------------
// One admin's access: their role, and permissions granted on top of it.
// ---------------------------------------------------------------------------

export async function changeRole(userId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can change access.", at: Date.now() };
  }
  if (!isId(userId)) return { error: "Refresh the page and try again.", at: Date.now() };
  if (userId === caller.userId) return { error: "You can't change your own role.", at: Date.now() };

  const roleId = z.uuid().safeParse(formData.get("roleId"));
  if (!roleId.success) return { error: "Choose a role.", at: Date.now() };

  const { error } = await caller.supabase.from("admin_accounts").update({ role_id: roleId.data }).eq("user_id", userId);
  if (error) {
    return {
      error: error.message.includes("Super Admin")
        ? "At least one active Super Admin is required."
        : "Couldn't change the role. Try again.",
      at: Date.now(),
    };
  }

  revalidatePath("/users", "layout");
  return { ok: "Role changed.", at: Date.now() };
}

const GrantInput = z.object({
  module: z.enum(["employees", "payroll", "attendance", "inventory", "maintenance", "itinerary", "audit", "users"], "Choose a module."),
  action: z.enum(["view", "create", "edit", "delete", "approve", "export"], "Choose a permission."),
  until: z
    .string()
    .trim()
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Enter a valid date."),
}).refine((g) => offersAction(g.module, g.action), "Attendance has no Export, Itinerary no Approve, and Admins, Employer and Roles only View. Choose another permission.");

export async function addGrant(userId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can change access.", at: Date.now() };
  }
  if (!isId(userId)) return { error: "Refresh the page and try again.", at: Date.now() };
  if (userId === caller.userId) return { error: "You can't change your own access.", at: Date.now() };

  const typed = typedValues(formData, ["module", "action", "until"]);
  const parsed = GrantInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };
  const { module, action, until } = parsed.data;

  // "Until Nov 30" means through the end of that day in Manila.
  const expiresAt = until ? new Date(`${until}T23:59:59+08:00`) : null;
  if (expiresAt && expiresAt <= new Date()) {
    return { error: "Choose an end date that hasn't passed.", values: typed, at: Date.now() };
  }

  const { error } = await caller.supabase.from("permission_grants").insert({
    user_id: userId,
    module,
    action,
    expires_at: expiresAt?.toISOString() ?? null,
    granted_by: caller.userId,
  });
  if (error) return { error: "Couldn't add the permission. Try again.", values: typed, at: Date.now() };

  revalidatePath(`/users/${userId}`);
  return { ok: "Permission added.", at: Date.now() };
}

export async function removeGrant(userId: string, grantId: string): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can change access." };
  }
  if (!isId(userId) || !isId(grantId)) return { error: "Refresh the page and try again." };

  // Archived, not deleted, so the record of who had what stays (adr/0003).
  const { error } = await caller.supabase
    .from("permission_grants")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", grantId)
    .eq("user_id", userId);
  if (error) return { error: "Couldn't remove the permission. Try again." };

  revalidatePath(`/users/${userId}`);
  return { ok: "Permission removed." };
}

// ACC-3: the Super Admin links any other account to its employee record, or
// marks it as not on the employee list (an empty choice). The database refuses
// their own account.
export async function linkEmployee(userId: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  let caller;
  try {
    caller = await requireSuperAdmin();
  } catch {
    return { error: "Only the Super Admin can change an account's employee record.", at: Date.now() };
  }
  if (!isId(userId)) return { error: "Refresh the page and try again.", at: Date.now() };
  const chosen = formData.get("employeeId");
  const employeeId = typeof chosen === "string" && chosen ? chosen : null;
  if (employeeId && !isId(employeeId)) return { error: "Choose an employee record.", at: Date.now() };

  const { error } = await caller.supabase.from("admin_accounts").update({ employee_id: employeeId }).eq("user_id", userId);
  if (error) {
    return {
      error: explainDbError(error, "change the employee record", {
        employee_id: "That employee already has an account, maybe an archived one. Choose another record.",
      }),
      at: Date.now(),
    };
  }
  revalidatePath("/users", "layout");
  return { ok: employeeId ? "Employee record saved." : "Saved as not on the employee list.", at: Date.now() };
}
