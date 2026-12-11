import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { getCurrentAdmin } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { MaintenanceControls } from "./controls";
import { loadEquipment } from "./data";

export const metadata: Metadata = { title: "Maintenance · Acme Enterprises" };

export default function MaintenancePage() {
  return (
    <Suspense fallback={<><PageHeader title="Maintenance" /><div className="h-40 rounded-lg bg-copy-2" /></>}>
      <Maintenance />
    </Suspense>
  );
}

async function Maintenance() {
  const admin = await getCurrentAdmin();
  if (!admin.can("maintenance", "view")) {
    return <><PageHeader title="Maintenance" /><EmptyState title="You don't have access to Maintenance">Ask the Super Admin if you need access.</EmptyState></>;
  }
  const items = await loadEquipment().catch(() => null);
  if (!items) {
    return <><PageHeader title="Maintenance" /><EmptyState title="Couldn't load equipment">Refresh the page to try again.</EmptyState></>;
  }
  return <MaintenanceControls items={items} today={todayInManila()} access={{
    create: admin.can("maintenance", "create"),
    edit: admin.can("maintenance", "edit"),
    archive: admin.can("maintenance", "delete"),
  }} />;
}
