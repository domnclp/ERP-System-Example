import type { Metadata } from "next";
import { AuthCard } from "../auth-card";
import { TwoFactorForm } from "./two-factor-form";

export const metadata: Metadata = {
  title: "Authenticator code · Example ERP",
};

export default function TwoFactorPage() {
  return (
    <AuthCard titleId="two-factor-title">
      <TwoFactorForm />
    </AuthCard>
  );
}
