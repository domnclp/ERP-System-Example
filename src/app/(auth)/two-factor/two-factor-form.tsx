"use client";

import { useEffect, useState } from "react";
import { WarningCircle } from "iconoir-react";
import { createClient } from "@/lib/supabase/client";

type State =
  | { kind: "loading" }
  | { kind: "setup"; factorId: string; qrCode: string; secret: string }
  | { kind: "verify"; factorId: string }
  | { kind: "failed"; message: string };

// After Google: first time, set up an authenticator app from a QR code;
// every time after, enter the 6-digit code it shows.
export function TwoFactorForm() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // Runs every time this screen is shown, not once: Next.js keeps visited
  // screens alive in the background, so a stale "setup" state could come back
  // after someone has already set up their authenticator.
  useEffect(() => {
    let cancelled = false;
    const show = (next: State) => {
      if (!cancelled) setState(next);
    };

    (async () => {
      const supabase = createClient();
      const { data: user } = await supabase.auth.getUser();
      if (!cancelled) setEmail(user.user?.email ?? "");

      const { data, error } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (error) {
        show({ kind: "failed", message: "Couldn't load your sign-in. Sign in again." });
        return;
      }
      const verified = data.totp.find((f) => f.status === "verified");
      if (verified) {
        show({ kind: "verify", factorId: verified.id });
        return;
      }

      // Clear any half-finished setup from an earlier visit.
      for (const factor of data.all.filter((f) => f.status === "unverified")) {
        await supabase.auth.mfa.unenroll({ factorId: factor.id });
      }
      if (cancelled) return;
      const enrolled = await supabase.auth.mfa.enroll({
        factorType: "totp",
        // The name the authenticator app shows above the admin's email.
        // Without it, apps show the site address (e.g. "localhost:3000").
        issuer: "Example ERP",
        // Unique, because a factor name can't repeat for one account.
        friendlyName: `Authenticator app ${Date.now()}`,
      });
      if (enrolled.error) {
        show({ kind: "failed", message: "Couldn't start the authenticator setup. Try again." });
        return;
      }
      show({
        kind: "setup",
        factorId: enrolled.data.id,
        qrCode: enrolled.data.totp.qr_code,
        secret: enrolled.data.totp.secret,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind !== "setup" && state.kind !== "verify") return;
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setPending(true);
    setError(null);
    const { error } = await createClient().auth.mfa.challengeAndVerify({
      factorId: state.factorId,
      code,
    });
    if (error) {
      setPending(false);
      setCode("");
      setError("That code didn't work. Codes change every 30 seconds; enter the current one.");
      return;
    }
    // A full page load, so no sign-in screen stays alive in the background.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/dashboard");
  }

  async function useDifferentAccount() {
    await createClient().auth.signOut();
    window.location.replace("/login");
  }

  const heading =
    state.kind === "setup" ? "Set up your authenticator app" : "Enter your authenticator code";

  return (
    <div className="flex flex-col">
      <h1 id="two-factor-title" className="font-display text-3xl leading-tight font-bold text-heading">
        {heading}
      </h1>
      {email ? (
        <p className="mt-2 text-sm text-ink">
          Signed in as <span className="font-medium text-ink">{email}</span>
        </p>
      ) : null}

      {state.kind === "loading" ? <p className="mt-7 text-sm text-ink">Loading…</p> : null}

      {state.kind === "failed" ? (
        <p role="alert" className="mt-7 flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">
          <WarningCircle width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {state.message}
        </p>
      ) : null}

      {state.kind === "setup" ? (
        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL from Supabase */}
          <img
            src={state.qrCode}
            alt="QR code to add this account to your authenticator app"
            width={148}
            height={148}
            className="shrink-0 rounded-md border border-line bg-surface p-1"
          />
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink">
            <li>Open Google Authenticator (or any authenticator app) on your phone.</li>
            <li>Tap + and scan this QR code.</li>
            <li>Enter the 6-digit code it shows.</li>
            <li className="list-none pt-1 text-xs">
              Can&apos;t scan? Enter this key:{" "}
              <code className="font-mono break-all text-ink">{state.secret}</code>
            </li>
          </ol>
        </div>
      ) : null}

      {state.kind === "setup" || state.kind === "verify" ? (
        <form onSubmit={submit} noValidate className="mt-6 flex flex-col">
          <label htmlFor="code" className="mb-1.5 text-sm font-medium text-ink">
            Authenticator code
          </label>
          <input
            id="code"
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "code-error" : undefined}
            className="h-12 w-full rounded-md border border-line bg-surface px-3 text-center text-xl font-medium tracking-[0.5em] text-ink tabular-nums placeholder:text-placeholder focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link aria-[invalid=true]:border-danger"
          />
          {error ? (
            <p id="code-error" role="alert" className="mt-1.5 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            className="mt-6 h-12 w-full rounded-full bg-navy-800 text-sm font-semibold text-on-navy transition-colors hover:bg-navy-600 active:bg-navy-900 disabled:cursor-wait disabled:opacity-70"
          >
            {pending ? "Checking…" : state.kind === "setup" ? "Finish setup" : "Verify and continue"}
          </button>
        </form>
      ) : null}

      <button
        type="button"
        onClick={useDifferentAccount}
        className="mt-5 self-center rounded text-sm font-medium text-link hover:text-link-hover hover:underline"
      >
        Use a different account
      </button>
    </div>
  );
}
