// Module and permission names as admins see them. Shared by server and client code.
import type { Database } from "@/lib/supabase/database.types";

type Module = Database["public"]["Enums"]["app_module"];
type Action = Database["public"]["Enums"]["app_action"];

export const MODULES: { key: Module; label: string }[] = [
  { key: "employees", label: "Employees" },
  { key: "payroll", label: "Payroll" },
  { key: "attendance", label: "Attendance" },
  { key: "inventory", label: "Inventory" },
  { key: "maintenance", label: "Maintenance" },
  { key: "itinerary", label: "Itinerary" },
  { key: "documents", label: "Documents" },
  { key: "audit", label: "Audit" },
  { key: "users", label: "Users and roles" },
];

export const ACTIONS: { key: Action; label: string }[] = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Archive" },
  { key: "approve", label: "Approve" },
  { key: "export", label: "Export" },
];

/** Attendance has no Export and Itinerary no Approve (ACC-5); the database refuses them too. */
export const offersAction = (module: Module, action: Action) =>
  !(module === "attendance" && action === "export") && !(module === "itinerary" && action === "approve");
