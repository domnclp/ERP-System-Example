import type { Metadata } from "next";
import { AuthCard } from "../auth-card";
import { TwoFactorForm } from "./two-factor-form";

export const metadata: Metadata = {
  title: "Authenticator code · Acme Enterprises",
};

export default function TwoFactorPage() {
  return (
    <AuthCard titleId="two-factor-title">
      <TwoFactorForm />
    </AuthCard>
  );
}
