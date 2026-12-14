import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = {
  title: "Dashboard · Example ERP",
};

// The screen everyone opens on after signing in (DES-9). Empty until the new
// Dashboard is designed (DES-10).
export default function DashboardPage() {
  return <PageHeader title="Dashboard" />;
}
