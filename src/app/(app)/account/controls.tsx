"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Add, MobileLockPortrait, Password as PasswordIcon, SecurityKey, Visibility, VisibilityOff } from "@material-symbols-svg/react/w300";
import { useConfirm } from "@/components/confirm-dialog";
import { SettingsSection } from "@/components/settings-section";
import { btnOutline, btnPrimary, btnRowDanger, btnSecondary, card, input } from "@/components/ui";
import { formatStampDate } from "@/lib/dates";
import { loadPasswordChecker, PASSWORD_HINT, type PasswordChecker, type PasswordRating } from "@/lib/password";
import { ADD_KEY_HINT, addKeyMessage, codeRefusal, freshTapMessage, KEY_PROMPT_HINT, keyNameRefusal, removalRefusal } from "@/lib/second-step";
import { createClient } from "@/lib/supabase/client";
import { addSecurityKey, countSecondSteps, freshTap, newSecret, type Tapped } from "@/lib/supabase/security-keys";
import { checkFreshCode, savePassword } from "./actions";

const COULD_NOT_SAVE = "Couldn't save the password. Check your connection and try again.";

// A fresh code, for an admin who has no key yet (ADR 0012). The server checks the code, so the
// try is counted (ACC-2); the secret stays in this page for the change that follows.
async function freshCode(code: string, purpose: "add_key" | "password"): Promise<Tapped> {
  const secret = newSecret();
  const checked = await checkFreshCode(code, purpose, secret).catch(() => ({ error: "Couldn't check the code. Try again in a moment." }));
  // A sentence for the admin, passed on like the database's own refusals.
  return "error" in checked
    ? { tap: null, error: { code: "42501", message: checked.error } }
    : { tap: { challengeId: checked.challengeId, secret }, error: null };
}

type Key = { id: string; name: string; addedAt: string };
type Message = { ok?: string; error?: string };

// The admin's security keys: list, add and remove (ACC-2). Both changes go straight from the
// browser to Supabase Auth, and the database refuses them without a fresh tap of a key the
// admin already has, or a fresh code while they have only the authenticator app (ADR 0012).
export function SecurityKeys({ keys, codeId }: { keys: Key[]; codeId: string | null }) {
  const hasCode = Boolean(codeId);
  // Only an admin with no key yet proves a change with their authenticator code.
  const askCode = codeId && !keys.length ? codeId : null;
  const [code, setCode] = useState("");
  const router = useRouter();
  const [dialog, confirm] = useConfirm();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [waitingFor, setWaitingFor] = useState<"existing" | "new">("new");
  const [message, setMessage] = useState<Message>({});

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    const refusal = keyNameRefusal(trimmed);
    if (refusal) {
      setMessage({ error: refusal });
      return;
    }
    const badCode = askCode ? codeRefusal(code) : null;
    if (badCode) {
      setMessage({ error: badCode });
      return;
    }
    setPending(true);
    setMessage({});
    const existing = keys[0]?.id;
    const prove = existing ? () => freshTap(existing, "add_key") : askCode ? () => freshCode(code, "add_key") : null;
    const error = await addSecurityKey(trimmed, prove, setWaitingFor);
    setPending(false);
    setCode("");
    if (error) {
      setMessage({ error: addKeyMessage(error) });
      return;
    }
    setAdding(false);
    setName("");
    setMessage({ ok: `Added ${trimmed}. You can use it at your next sign-in.` });
    router.refresh();
  }

  function remove(key: Key) {
    // Keys plus the authenticator code: the verified second steps.
    const refusal = removalRefusal(keys.length + (hasCode ? 1 : 0));
    if (refusal) {
      setMessage({ error: refusal });
      return;
    }
    setMessage({});
    confirm({
      title: `Remove ${key.name}?`,
      body: "It can no longer sign you in. Remove a key you lost or no longer use. You'll tap one of your keys to confirm.",
      confirmLabel: "Remove key",
      pendingLabel: "Waiting for your key…",
      risky: true,
      run: async () => {
        // Count again: the page's list can be out of date (another tab, a change still refreshing).
        const count = await countSecondSteps();
        if (count === null) return "Couldn't remove the key. Check your connection and try again.";
        const refused = removalRefusal(count);
        if (refused) return refused;
        // Any of the admin's keys can make the tap, the one being removed included.
        const tapped = await freshTap(key.id, "remove", key.id);
        if (tapped.error) return freshTapMessage(tapped.error, "remove the key");
        const { error } = await createClient().auth.mfa.unenroll({ factorId: key.id });
        if (error) return freshTapMessage(error, "remove the key");
        setMessage({ ok: `Removed ${key.name}. It can no longer sign you in.` });
        router.refresh();
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {keys.length ? (
        <ul className={`${card} divide-y divide-hairline`} aria-label="Your security keys">
          {keys.map((key) => (
            <li key={key.id} className="flex items-center gap-3 px-4 py-3">
              <SecurityKey width={20} height={20} aria-hidden="true" className="shrink-0 text-slate" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{key.name}</p>
                <p className="text-xs text-slate">Added {formatStampDate(key.addedAt)}</p>
              </div>
              <button type="button" onClick={() => remove(key)} aria-label={`Remove ${key.name}`} className={btnRowDanger}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink">You have no security keys yet.</p>
      )}

      {adding ? (
        <form onSubmit={add} noValidate className="flex flex-col gap-1.5">
          <label htmlFor="key-name" className="text-sm font-medium text-ink">Key name</label>
          <input
            id="key-name"
            autoFocus
            autoComplete="off"
            maxLength={60}
            placeholder="For example, Blue USB-C key"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={`${input} max-w-sm`}
          />
          {askCode ? <CodeField id="key-code" value={code} onChange={setCode} /> : null}
          <p className="text-xs text-slate">{keys.length ? ADD_KEY_HINT : KEY_PROMPT_HINT}</p>
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={pending} className={btnPrimary}>
              {!pending ? "Continue" : waitingFor === "existing" ? (askCode ? "Checking your code…" : "Waiting for a key you already have…") : keys.length ? "Waiting for the new key…" : "Waiting for your key…"}
            </button>
            <button type="button" disabled={pending} onClick={() => { setAdding(false); setMessage({}); }} className={btnSecondary}>Cancel</button>
          </div>
        </form>
      ) : (
        <div>
          <button type="button" onClick={() => { setAdding(true); setMessage({}); }} className={btnOutline}>
            <Add width={16} height={16} aria-hidden="true" />
            Add security key
          </button>
        </div>
      )}

      {message.error ? <p role="alert" className="text-sm text-danger">{message.error}</p> : null}
      {message.ok ? <p role="status" className="text-sm text-ink">{message.ok}</p> : null}
      {dialog}
    </div>
  );
}

// The authenticator app, shown only while its code is still on (ACC-2). Remove
// is offered only once the admin has a security key, so the app is never the
// last second step, and removing it takes a fresh tap of that key (ADR 0012).
// The card stays after a removal to show the confirmation.
export function AuthenticatorApp({ code, keyId }: { code: { id: string; addedAt: string } | null; keyId: string | null }) {
  const hasKey = Boolean(keyId);
  const router = useRouter();
  const [dialog, confirm] = useConfirm();
  const [done, setDone] = useState(false);
  if (!code && !done) return null;

  function remove(id: string) {
    confirm({
      title: "Remove your authenticator app?",
      body: "Its codes will no longer sign you in. You'll sign in with your security key. You'll tap your key to confirm.",
      confirmLabel: "Remove app",
      pendingLabel: "Waiting for your key…",
      risky: true,
      run: async () => {
        // Count again: the key may have been removed in another tab.
        const count = await countSecondSteps();
        if (count === null) return "Couldn't remove the authenticator app. Check your connection and try again.";
        const refused = removalRefusal(count);
        if (refused) return refused;
        if (keyId) {
          const tapped = await freshTap(keyId, "remove", id);
          if (tapped.error) return freshTapMessage(tapped.error, "remove the authenticator app");
        }
        const { error } = await createClient().auth.mfa.unenroll({ factorId: id });
        if (error) return freshTapMessage(error, "remove the authenticator app");
        setDone(true);
        router.refresh();
      },
    });
  }

  return (
    <SettingsSection title="Authenticator app" sub="The 6-digit code from the app on your phone. Remove it once you have a security key.">
      <div className="flex flex-col gap-4">
        {code ? (
          <div className={`${card} flex items-center gap-3 px-4 py-3`}>
            <MobileLockPortrait width={20} height={20} aria-hidden="true" className="shrink-0 text-slate" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">Authenticator code still on</p>
              <p className="text-xs text-slate">Added {formatStampDate(code.addedAt)}</p>
            </div>
            {hasKey ? (
              <button type="button" onClick={() => remove(code.id)} aria-label="Remove authenticator app" className={btnRowDanger}>
                Remove
              </button>
            ) : null}
          </div>
        ) : null}
        {code && !hasKey ? <p className="text-sm text-ink">Add a security key before you remove the authenticator app.</p> : null}
        {done ? (
          <p role="status" className="text-sm text-ink">
            Removed your authenticator app. You can delete Example ERP from the app on your phone.
          </p>
        ) : null}
        {dialog}
      </div>
    </SettingsSection>
  );
}

const METER: Record<PasswordRating, { bars: number; label: string; tone: string }> = {
  weak: { bars: 1, label: "Weak", tone: "bg-danger" },
  fair: { bars: 2, label: "Fair", tone: "bg-notice-ink" },
  good: { bars: 3, label: "Good", tone: "bg-notice-ink" },
  strong: { bars: 4, label: "Strong", tone: "bg-pay-net" },
};

// The admin's own password (ACC-2): set or change it. Only a strong password of 15 or more
// characters can be saved (lib/password.ts). The meter here is a guide; savePassword checks
// again on the server, and saves only after a fresh tap or a fresh code (ADR 0012).
export function Password({ hasPassword, name, email, keyId, codeId }: { hasPassword: boolean; name: string; email: string; keyId: string | null; codeId: string | null }) {
  // Only an admin with no key yet proves a change with their authenticator code.
  const askCode = keyId ? null : codeId;
  const [code, setCode] = useState("");
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [checker, setChecker] = useState<PasswordChecker | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Message>({});
  const action = hasPassword ? "Change password" : "Set a password";

  // The dictionaries load once the form opens, not with the page.
  useEffect(() => {
    if (!editing || checker) return;
    loadPasswordChecker().then(
      (check) => setChecker(() => check),
      () => setMessage({ error: "Couldn't load the strength check. Reload the page and try again." }),
    );
  }, [editing, checker]);

  const verdict = useMemo(() => (checker ? checker(password, { name, email }) : null), [checker, password, name, email]);

  function close() {
    setEditing(false);
    setPassword("");
    setShown(false);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verdict?.canSave) return;
    setPending(true);
    setMessage({});
    const tapped = keyId ? await freshTap(keyId, "password") : askCode ? await freshCode(code, "password") : null;
    setCode("");
    const result = tapped?.error
      ? { error: freshTapMessage(tapped.error, "save the password"), ok: undefined }
      : await savePassword(password, tapped?.tap ?? null).catch(() => ({ error: COULD_NOT_SAVE, ok: undefined }));
    setPending(false);
    if (result.error) {
      setMessage({ error: result.error });
      return;
    }
    close();
    setMessage({ ok: result.ok });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={`${card} flex items-center gap-3 px-4 py-3`}>
        <PasswordIcon width={20} height={20} aria-hidden="true" className="shrink-0 text-slate" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">{hasPassword ? "Password set" : "No password"}</p>
          <p className="text-xs text-slate">
            {hasPassword ? "You can sign in with your email and password instead of Google." : "You sign in with Google only."}
          </p>
        </div>
      </div>

      {editing ? (
        <form onSubmit={save} noValidate className="flex max-w-sm flex-col gap-1.5">
          {/* For password managers: they save the new password under this email. */}
          <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
          <label htmlFor="new-password" className="text-sm font-medium text-ink">New password</label>
          <div className="relative">
            <input
              id="new-password"
              name="new-password"
              type={shown ? "text" : "password"}
              autoFocus
              autoComplete="new-password"
              spellCheck={false}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby="password-strength password-hint"
              className={`${input} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShown((s) => !s)}
              aria-pressed={shown}
              aria-label={shown ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-slate hover:text-ink focus-visible:outline-2 focus-visible:outline-link"
            >
              {shown ? <VisibilityOff width={20} height={20} aria-hidden="true" /> : <Visibility width={20} height={20} aria-hidden="true" />}
            </button>
          </div>
          <StrengthMeter rating={password && verdict ? verdict.rating : null} reason={verdict?.reason ?? null} />
          <p id="password-hint" className="text-xs text-slate">
            {PASSWORD_HINT}
            {keyId ? " You'll tap your security key to save it." : ""}
          </p>
          {askCode ? <CodeField id="password-code" value={code} onChange={setCode} /> : null}
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={pending || !verdict?.canSave || Boolean(askCode && codeRefusal(code))} className={pending ? btnPrimary : `${btnPrimary} disabled:cursor-not-allowed!`}>
              {!pending ? "Save password" : keyId ? "Waiting for your key…" : "Saving…"}
            </button>
            <button type="button" disabled={pending} onClick={() => { close(); setMessage({}); }} className={btnSecondary}>Cancel</button>
          </div>
        </form>
      ) : (
        <div>
          <button type="button" onClick={() => { setEditing(true); setMessage({}); }} className={btnOutline}>
            {action}
          </button>
        </div>
      )}

      {message.error ? <p role="alert" className="text-sm text-danger">{message.error}</p> : null}
      {message.ok ? <p role="status" className="text-sm text-ink">{message.ok}</p> : null}
    </div>
  );
}

// The authenticator code that proves a change while the admin has no security key (ADR 0012).
function CodeField({ id, value, onChange }: { id: string; value: string; onChange: (code: string) => void }) {
  return (
    <>
      <label htmlFor={id} className="mt-2 text-sm font-medium text-ink">Authenticator code</label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
        aria-describedby={`${id}-hint`}
        className={`${input} max-w-40`}
      />
      <p id={`${id}-hint`} className="text-xs text-slate">The 6-digit code from the app on your phone. It confirms the change is yours.</p>
    </>
  );
}

// Four bars and a word, read out as the admin types.
function StrengthMeter({ rating, reason }: { rating: PasswordRating | null; reason: string | null }) {
  const meter = rating ? METER[rating] : null;
  return (
    <div id="password-strength" aria-live="polite" className="mt-1 flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className={`h-1.5 rounded-full ${meter && n <= meter.bars ? meter.tone : "bg-copy-3"}`} />
          ))}
        </div>
        <span aria-hidden="true" className="w-14 text-right text-xs font-medium text-ink">{meter ? meter.label : ""}</span>
      </div>
      {meter ? <span className="sr-only">Strength: {meter.label}.</span> : null}
      {reason ? <p className="text-xs text-ink">{reason}</p> : null}
    </div>
  );
}
