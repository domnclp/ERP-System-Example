"use client";

import { useState } from "react";
import { DatabaseOff, Error as ErrorIcon } from "@material-symbols-svg/react/w300";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { signInWithPassword } from "../sign-in-actions";

// A network failure (status 0) means Supabase itself didn't answer.
const isUnreachable = (error: { status?: number; name?: string }) =>
  error.status === 0 || error.name === "AuthRetryableFetchError";

const OFFLINE_MESSAGE =
  "Can't reach the database. If you're developing locally, open Docker Desktop, then run npx supabase start.";

const ERRORS: Record<string, string> = {
  "no-access":
    "This account doesn't have access. Ask the Super Admin to add your Google email.",
  "sign-in-failed":
    "Google sign-in didn't finish. Try again in a moment. If it keeps failing, ask the Super Admin to check that your Google email is added.",
};

export function SignInForm({ devLogin }: { devLogin: boolean }) {
  const errorKey = useSearchParams().get("error");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(errorKey ? (ERRORS[errorKey] ?? null) : null);

  async function signInWithGoogle() {
    setPending(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setPending(false);
      setError(
        isUnreachable(error)
          ? OFFLINE_MESSAGE
          : error.message.toLowerCase().includes("provider is not enabled")
          ? "Google sign-in isn't set up yet. See documentation/SETUP.md, step 3."
          : "Couldn't reach Google. Try again.",
      );
    }
  }

  return (
    <div className="flex flex-col">
      <h1 id="sign-in-title" className="font-display text-3xl leading-tight font-bold text-heading">
        Sign in to your account
      </h1>
      <p className="mt-2 text-sm text-ink">
        Use the Google account the Super Admin added for you. Then you&apos;ll use your second
        step, such as your security key.
      </p>

      {errorKey === "offline" ? <OfflineNotice /> : null}

      {error ? (
        <p role="alert" className="mt-6 flex items-start gap-2 rounded-md bg-danger-bg px-3 py-2.5 text-sm text-danger">
          <ErrorIcon width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}

      <button
        type="button"
        onClick={signInWithGoogle}
        disabled={pending}
        className="mt-7 flex h-12 w-full items-center justify-center gap-3 rounded-full border border-line bg-surface text-sm font-semibold text-ink transition-colors hover:border-line-strong hover:bg-mist disabled:cursor-wait disabled:opacity-70"
      >
        <GoogleMark />
        {pending ? "Opening Google…" : "Sign in with Google"}
      </button>

      {/* Full page load on purpose: a preserved two-factor screen could be stale. */}
      {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
      <PasswordSignIn onSignedIn={() => window.location.assign("/two-factor")} />

      {devLogin ? (
        // Full page load on purpose: a preserved two-factor screen could be stale.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        <DevSignIn onSignedIn={() => window.location.assign("/two-factor")} />
      ) : null}
    </div>
  );
}

// An admin's own password, a second way in when Google can't be used (ACC-2).
// Folded behind a text link so Google stays the first choice. The second step
// always follows.
function PasswordSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await signInWithPassword(email, password).catch(() => ({ error: "Couldn't sign in. Try again in a moment." }));
    if (result.error) {
      setPending(false);
      setError(result.error);
      return;
    }
    onSignedIn();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-5 self-center rounded text-sm font-medium text-link hover:text-link-hover hover:underline"
      >
        Use your email and password instead
      </button>
    );
  }

  const field = "h-12 rounded-md border border-line bg-surface px-3 text-sm text-ink hover:border-line-strong aria-[invalid=true]:border-danger";
  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-1.5" aria-label="Sign in with your password">
      <p className="mb-3 flex items-center gap-3 text-xs text-slate before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or with your password
      </p>
      <label htmlFor="sign-in-email" className="text-sm font-medium text-ink">Email</label>
      <input
        id="sign-in-email"
        type="email"
        required
        autoFocus
        autoComplete="username"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className={field}
      />
      <label htmlFor="sign-in-password" className="mt-2 text-sm font-medium text-ink">Password</label>
      <input
        id="sign-in-password"
        type="password"
        required
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className={field}
      />
      {error ? (
        <p role="alert" className="mt-1.5 flex items-start gap-2 text-sm text-danger">
          <ErrorIcon width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-3 h-12 rounded-full border border-line bg-surface text-sm font-semibold text-ink transition-colors hover:border-line-strong hover:bg-mist disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Signing in…" : "Sign in with password"}
      </button>
    </form>
  );
}

// Local development only: shown when the page guard can't reach local
// Supabase, usually because Docker Desktop isn't running.
function OfflineNotice() {
  return (
    <div role="status" className="mt-6 rounded-md border border-line bg-mist px-4 py-3 text-sm text-ink">
      <p className="flex items-center gap-2 font-semibold text-ink">
        <DatabaseOff width={16} height={16} aria-hidden="true" />
        Can&apos;t reach the local database
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink">
        <li>Open Docker Desktop and wait until it says the engine is running.</li>
        <li>
          In the project folder, run <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-ink">npx supabase start</code>
        </li>
      </ol>
      <button
        type="button"
        onClick={() => window.location.replace("/login")}
        className="mt-3 rounded-full border border-line bg-surface px-4 py-1.5 text-sm font-medium text-ink hover:border-line-strong"
      >
        Try again
      </button>
    </div>
  );
}

// Local development only: sign in to a seeded test account with the password
// from DEV_LOGIN_PASSWORD in .env.local, so the app can be used before Google
// sign-in is configured.
function DevSignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("super-admin-test@example.test");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await signInWithPassword(email, password).catch(() => ({ error: "Couldn't sign in. Try again in a moment." }));
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onSignedIn();
  }

  return (
    <details className="mt-8 rounded-md border border-dashed border-line-strong px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium text-ink">
        Local test sign-in (development only)
      </summary>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <label className="text-sm font-medium text-ink" htmlFor="dev-email">
          Test account
        </label>
        <select
          id="dev-email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="h-10 rounded-md border border-line bg-surface px-2 text-sm"
        >
          <option value="super-admin-test@example.test">Super Admin (test account)</option>
          <option value="admin-test@example.test">Admin (test account)</option>
          <option value="no-access-test@example.test">No access (test account)</option>
        </select>
        <label className="text-sm font-medium text-ink" htmlFor="dev-password">
          Password (DEV_LOGIN_PASSWORD in .env.local)
        </label>
        <input
          id="dev-password"
          type="password"
          autoComplete="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-10 rounded-md border border-line bg-surface px-3 text-sm"
        />
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="h-10 rounded-full bg-navy-800 text-sm font-semibold text-on-navy hover:bg-navy-600 disabled:opacity-70"
        >
          {pending ? "Signing in…" : "Sign in locally"}
        </button>
      </form>
    </details>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
