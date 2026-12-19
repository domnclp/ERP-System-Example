import type { Metadata } from "next";
import { AuthCard } from "../auth-card";
import { TwoFactorForm } from "./two-factor-form";

// The address stays /two-factor: the firewall's rate limit (ACC-14) and the
// proxy's page guard name it.
export const metadata: Metadata = {
  title: "Second step · Example ERP",
};

export default function TwoFactorPage() {
  return (
    <AuthCard titleId="two-factor-title">
      <TwoFactorForm />
    </AuthCard>
  );
}
