"use client";

import { useEffect, useState } from "react";
import { Error as ErrorIcon } from "@material-symbols-svg/react/w300";
import { addKeyMessage, appSetupMessage, KEY_PROMPT_HINT, keyNameRefusal, keySignInMessage, CODE_REFUSAL } from "@/lib/second-step";
import { createClient } from "@/lib/supabase/client";
import { addSecurityKey, signInWithSecurityKey } from "@/lib/supabase/security-keys";
import { checkCode } from "../sign-in-actions";

type State =
  | { kind: "loading" }
  | { kind: "new-key" }
  | { kind: "setup"; factorId: string; qrCode: string; secret: string }
  | { kind: "verify"; keyId: string | null; codeId: string | null }
  | { kind: "failed"; message: string };

// After Google, the second step (ACC-2). With a security key, the page offers
// the key first and the authenticator code as the other choice. First time,
// set up a security key, or an authenticator app from a QR code instead.
export function TwoFactorForm() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [method, setMethod] = useState<"key" | "code">("key");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [keyName, setKeyName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [startingApp, setStartingApp] = useState(false);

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
      // Clear any half-finished setup from an earlier visit, of either kind.
      for (const factor of data.all.filter((f) => f.status === "unverified")) {
        await supabase.auth.mfa.unenroll({ factorId: factor.id });
      }
      if (cancelled) return;

      // listFactors lists only verified factors by kind.
      const keyId = data.webauthn[0]?.id ?? null;
      const codeId = data.totp[0]?.id ?? null;
      if (keyId || codeId) {
        setMethod(keyId ? "key" : "code");
        show({ kind: "verify", keyId, codeId });
        return;
      }
      show({ kind: "new-key" });
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // A full page load, so no sign-in screen stays alive in the background.
  function done() {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/dashboard");
  }

  function choose(next: "key" | "code") {
    setMethod(next);
    setError(null);
  }

  // First-time setup with a security key: a name, then the key's prompt and PIN.
  // Adding the key also finishes the second step, so the admin goes straight in.
  // No fresh tap: the admin has no key to tap yet, and the database allows a first key (ADR 0012).
  async function addKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const refusal = keyNameRefusal(keyName);
    if (refusal) {
      setError(refusal);
      return;
    }
    setPending(true);
    setError(null);
    const failed = await addSecurityKey(keyName.trim());
    if (failed) {
      setPending(false);
      setError(addKeyMessage(failed));
      return;
    }
    done();
  }

  // "Use an authenticator app instead": the QR setup. Supabase refuses it once
  // the code is switched off for the system.
  async function setUpApp() {
    setStartingApp(true);
    setError(null);
    const enrolled = await createClient().auth.mfa.enroll({
      factorType: "totp",
      // The name the authenticator app shows above the admin's email.
      // Without it, apps show the site address (e.g. "localhost:3000").
      issuer: "Example ERP",
      // Unique, because a factor name can't repeat for one account.
      friendlyName: `Authenticator app ${Date.now()}`,
    });
    setStartingApp(false);
    if (enrolled.error) {
      setError(appSetupMessage(enrolled.error));
      return;
    }
    setState({
      kind: "setup",
      factorId: enrolled.data.id,
      qrCode: enrolled.data.totp.qr_code,
      secret: enrolled.data.totp.secret,
    });
  }

  // Back to the key from the QR setup: clear the half-finished app first.
  async function setUpKey() {
    if (state.kind !== "setup") return;
    setPending(true);
    await createClient().auth.mfa.unenroll({ factorId: state.factorId });
    setPending(false);
    setError(null);
    setCode("");
    setState({ kind: "new-key" });
  }

  async function useKey() {
    if (state.kind !== "verify" || !state.keyId) return;
    setPending(true);
    setError(null);
    const failed = await signInWithSecurityKey(state.keyId);
    if (failed) {
      // A cancelled or failed tap: say so, and the button tries again.
      setPending(false);
      setError(keySignInMessage(failed));
      return;
    }
    done();
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const factorId = state.kind === "setup" ? state.factorId : state.kind === "verify" ? state.codeId : null;
    if (!factorId) return;
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setPending(true);
    setError(null);
    // The first code of a new authenticator app goes straight to Supabase Auth. Every code
    // after that goes through the server, which counts the tries (ACC-2).
    const failed =
      state.kind === "setup"
        ? (await createClient().auth.mfa.challengeAndVerify({ factorId, code })).error && CODE_REFUSAL
        : (await checkCode(code).catch(() => ({ error: "Couldn't check the code. Try again in a moment." }))).error;
    if (failed) {
      setPending(false);
      setCode("");
      setError(failed);
      return;
    }
    done();
  }

  async function useDifferentAccount() {
    await createClient().auth.signOut();
    window.location.replace("/login");
  }

  const withKey = state.kind === "verify" && Boolean(state.keyId) && method === "key";
  const withCode = state.kind === "setup" || (state.kind === "verify" && !withKey);
  const heading =
    state.kind === "new-key"
      ? "Set up your security key"
      : state.kind === "setup"
        ? "Set up your authenticator app"
        : withKey
          ? "Use your security key"
          : state.kind === "verify"
            ? "Enter your authenticator code"
            : "Second step";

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
          <ErrorIcon width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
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

      {state.kind === "new-key" ? (
        <form onSubmit={addKey} noValidate className="mt-6 flex flex-col">
          <p className="text-sm text-ink">You&apos;ll use this key and its PIN each time you sign in. Give it a name so you can tell your keys apart.</p>
          <label htmlFor="key-name" className="mt-5 mb-1.5 text-sm font-medium text-ink">
            Key name
          </label>
          <input
            id="key-name"
            autoFocus
            autoComplete="off"
            maxLength={60}
            placeholder="For example, Blue USB-C key"
            value={keyName}
            onChange={(e) => setKeyName(e.target.value)}
            className="h-12 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-placeholder focus-visible:border-link focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link"
          />
          <p className="mt-1.5 text-xs text-slate">{KEY_PROMPT_HINT}</p>
          {error ? (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">
              <ErrorIcon width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || startingApp}
            className="mt-6 h-12 w-full rounded-full bg-navy-800 text-sm font-semibold text-on-navy transition-colors hover:bg-navy-600 active:bg-navy-900 disabled:cursor-wait disabled:opacity-70"
          >
            {pending ? "Waiting for your key…" : "Set up security key"}
          </button>
        </form>
      ) : null}

      {withKey ? (
        <div className="mt-6 flex flex-col">
          <p className="text-sm text-ink">Insert your security key or hold it to the reader, then enter its PIN when asked.</p>
          {error ? (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">
              <ErrorIcon width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}
          <button
            type="button"
            autoFocus
            onClick={useKey}
            disabled={pending}
            className="mt-6 h-12 w-full rounded-full bg-navy-800 text-sm font-semibold text-on-navy transition-colors hover:bg-navy-600 active:bg-navy-900 disabled:cursor-wait disabled:opacity-70"
          >
            {pending ? "Waiting for your key…" : "Use your security key"}
          </button>
        </div>
      ) : null}

      {withCode ? (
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

      {state.kind === "new-key" || state.kind === "setup" ? (
        <button
          type="button"
          disabled={pending || startingApp}
          onClick={state.kind === "new-key" ? setUpApp : setUpKey}
          className="mt-5 self-center rounded text-sm font-medium text-link hover:text-link-hover hover:underline"
        >
          {state.kind === "new-key" ? "Use an authenticator app instead" : "Set up a security key instead"}
        </button>
      ) : null}

      {state.kind === "verify" && state.keyId && state.codeId ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => choose(withKey ? "code" : "key")}
          className="mt-5 self-center rounded text-sm font-medium text-link hover:text-link-hover hover:underline"
        >
          {withKey ? "Use your authenticator code instead" : "Use your security key instead"}
        </button>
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
