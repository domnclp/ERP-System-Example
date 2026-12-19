// Module and permission names as admins see them. Shared by server and client code.
import type { Database } from "@/lib/supabase/database.types";

type Module = Database["public"]["Enums"]["app_module"];
type Action = Database["public"]["Enums"]["app_action"];

// In the order the permission grid shows them (ACC-5). "users" covers the Admins, Employer and Roles pages.
// shortcut: Documents is left out until its module is built; add { key: "documents", label: "Documents" } back then.
export const MODULES: { key: Module; label: string }[] = [
  { key: "itinerary", label: "Itinerary" },
  { key: "payroll", label: "Payroll" },
  { key: "attendance", label: "Attendance" },
  { key: "employees", label: "Employees" },
  { key: "inventory", label: "Inventory" },
  { key: "maintenance", label: "Maintenance" },
  { key: "users", label: "Admins, Employer and Roles" },
  { key: "audit", label: "Audit logs" },
];

export const ACTIONS: { key: Action; label: string }[] = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Archive" },
  { key: "approve", label: "Approve" },
  { key: "export", label: "Export" },
];

/** Attendance has no Export, Itinerary no Approve, and Admins, Employer and Roles only View,
 * since only the Super Admin changes them (ACC-5). The database refuses the rest too. */
export const offersAction = (module: Module, action: Action) =>
  !(module === "attendance" && action === "export") &&
  !(module === "itinerary" && action === "approve") &&
  !(module === "users" && action !== "view");

// Nobody changes their own record or its pay (ACC-3). The database raises the same sentences.
export const OWN_PAY = "You can't change your own pay or employee record. Ask another admin with Payroll access.";
export const OWN_RECORD = "You can't change your own pay or employee record. Ask another admin with Employees access.";
export const OWN_LINK = "You can't change your own account's employee record. Ask another Super Admin.";
