import { MobileLockPortrait, Password, VpnKey } from "@material-symbols-svg/react/w300";
import { signInSetupLabel, signInSetupParts, type SignInSetup } from "@/lib/sign-in-setup";

// An admin's sign-in setup as three marks in a fixed order: password, security keys, authenticator code (ACC-9).

const METHODS = [
  { name: "Password", Icon: Password },
  { name: "Security keys", Icon: VpnKey },
  { name: "Authenticator code", Icon: MobileLockPortrait },
] as const;

/** The Admins list's cell: a method's icon, or a slate dash when it isn't set up, so the slots line up. */
export function SetupMarks({ setup }: { setup: SignInSetup }) {
  const { password, keys, code } = signInSetupParts(setup);
  const slots = [
    { on: setup.hasPassword, tip: password },
    { on: setup.securityKeys > 0, tip: keys, count: setup.securityKeys },
    { on: setup.hasAuthenticatorCode, tip: code },
  ];
  return (
    <span role="img" aria-label={signInSetupLabel(setup)} className="inline-flex items-center align-middle">
      {slots.map(({ on, tip, count }, i) => {
        const { Icon } = METHODS[i];
        return (
          <span key={METHODS[i].name} title={tip} className={`inline-flex h-7 w-10 items-center justify-center gap-0.5 ${on ? "text-ink" : "text-slate"}`}>
            {on ? <Icon width={18} height={18} aria-hidden="true" className="shrink-0" /> : "—"}
            {on && count ? <span className="tabular-nums">{count}</span> : null}
          </span>
        );
      })}
    </span>
  );
}

/** The Admins toolbar's key to the three marks. */
export function SetupLegend() {
  return (
    <p className="ml-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate">
      {METHODS.map(({ name, Icon }) => (
        <span key={name} className="inline-flex items-center gap-1.5">
          <Icon width={16} height={16} aria-hidden="true" className="shrink-0" />
          {name}
        </span>
      ))}
    </p>
  );
}

/** An admin's page: one line a method, with its state on the right. A method that isn't set up is slate. */
export function SetupList({ setup }: { setup: SignInSetup }) {
  const states = [
    { on: setup.hasPassword, state: setup.hasPassword ? "Set" : "Not set" },
    { on: setup.securityKeys > 0, state: setup.securityKeys > 0 ? String(setup.securityKeys) : "None" },
    { on: setup.hasAuthenticatorCode, state: setup.hasAuthenticatorCode ? "Still on" : "Off" },
  ];
  return (
    <ul className="text-sm">
      {METHODS.map(({ name, Icon }, i) => (
        <li key={name} className={`flex items-center gap-2.5 py-2 ${states[i].on ? "text-ink" : "text-slate"}`}>
          <Icon width={20} height={20} aria-hidden="true" className="shrink-0" />
          <span className="flex-1">{name}</span>
          <span className="tabular-nums">{states[i].state}</span>
        </li>
      ))}
    </ul>
  );
}
