"use client";

import { useEffect, useState } from "react";
import { Logout } from "@material-symbols-svg/react/w300";
import { RAIL_TEXT } from "./rail";
import { signOut as signOutOnServer } from "./session-actions";

// Two steps, so a stray click doesn't end the session: the first asks for a
// second click, and the ask lapses after 3 seconds or when focus leaves.
export function SignOutButton() {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  async function signOut() {
    await signOutOnServer();
    // A full page load, not in-app navigation: Next.js keeps visited screens
    // alive in the background, and none of this admin's pages (employee data
    // included) should survive sign-out in this tab.
    window.location.replace("/login");
  }

  const label = armed ? "Click again to sign out" : "Sign out";
  return (
    <button
      type="button"
      onClick={armed ? signOut : () => setArmed(true)}
      onBlur={() => setArmed(false)}
      title={label}
      className={`flex h-8 w-full items-center gap-2 rounded-md pl-[9px] text-xs whitespace-nowrap transition-colors hover:bg-active hover:text-ink ${
        armed ? "bg-active text-ink" : "text-slate"
      }`}
    >
      <Logout width={14} height={14} aria-hidden="true" className="shrink-0" />
      <span aria-live="polite" className={RAIL_TEXT}>{label}</span>
    </button>
  );
}
