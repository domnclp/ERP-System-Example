import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { getCurrentAdmin } from "@/lib/auth";
import { AuthenticatorApp, Password, SecurityKeys } from "./controls";
import { loadHasPassword, loadSecondSteps } from "./data";

export const metadata: Metadata = {
  title: "Your account · Example ERP",
};

// The signed-in admin's own sign-in (ACC-2). Every admin can open it. Changes go from the
// browser with the admin's own session, and need a fresh tap of a security key (ADR 0012).
export default function AccountPage() {
  return (
    <div className="max-w-5xl">
      <PageHeader title="Your account" sub="How you sign in. Only you can see and change this." />
      <Suspense fallback={<SettingsSection title="Security keys"><div className="h-24 rounded-md bg-copy-2" /></SettingsSection>}>
        <Account />
      </Suspense>
    </div>
  );
}

async function Account() {
  const admin = await getCurrentAdmin();
  const [{ keys, code }, hasPassword] = await Promise.all([loadSecondSteps(), loadHasPassword(admin.userId)]);
  return (
    <>
      <SettingsSection title="Security keys" sub="A key you plug in or tap after Google or your password. It asks for its PIN each time.">
        <SecurityKeys keys={keys} codeId={code?.id ?? null} />
      </SettingsSection>
      <AuthenticatorApp code={code} keyId={keys[0]?.id ?? null} />
      <SettingsSection title="Password" sub="A second way in when Google can't be used. Your second step still follows.">
        <Password hasPassword={hasPassword} name={admin.displayName} email={admin.email} keyId={keys[0]?.id ?? null} codeId={code?.id ?? null} />
      </SettingsSection>
    </>
  );
}
