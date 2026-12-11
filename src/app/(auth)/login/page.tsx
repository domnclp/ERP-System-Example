import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthCard } from "../auth-card";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: "Sign in · Acme Enterprises",
};

// The password shortcut exists only while the app points at local Supabase,
// so it can never appear against the cloud project.
const devLogin = /^http:\/\/(127\.0\.0\.1|localhost):/.test(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
);

export default function LoginPage() {
  return (
    <AuthCard titleId="sign-in-title">
      <Suspense>
        <SignInForm devLogin={devLogin} />
      </Suspense>
    </AuthCard>
  );
}
