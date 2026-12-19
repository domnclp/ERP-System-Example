// Philippine government ID numbers: accept them typed any way (spaces, dashes
// or none) and store them in their usual printed form.

type IdKind = "sss" | "philhealth" | "pagibig" | "tin";

const SHAPES: Record<IdKind, { label: string; groups: number[][] }> = {
  sss: { label: "SSS number", groups: [[2, 7, 1]] }, // 34-1234567-8
  philhealth: { label: "PhilHealth number", groups: [[2, 9, 1]] }, // 12-345678901-2
  pagibig: { label: "Pag-IBIG MID number", groups: [[4, 4, 4]] }, // 1234-5678-9012
  tin: { label: "TIN", groups: [[3, 3, 3], [3, 3, 3, 3]] }, // 123-456-789 or 123-456-789-000
};

function digitsOnly(value: string) {
  return value.replace(/[\s-]/g, "");
}

// Returns the formatted number, null for an empty value, or an error message.
export function normalizeGovId(kind: IdKind, raw: string): { value: string | null } | { error: string } {
  const value = raw.trim();
  if (!value) return { value: null };
  const digits = digitsOnly(value);
  const shape = SHAPES[kind];
  if (!/^\d+$/.test(digits)) return { error: `${shape.label} can only contain digits and dashes.` };

  const groups = shape.groups.find((g) => g.reduce((a, b) => a + b, 0) === digits.length);
  if (!groups) {
    const lengths = shape.groups.map((g) => g.reduce((a, b) => a + b, 0)).join(" or ");
    return { error: `${shape.label} should have ${lengths} digits.` };
  }

  const parts: string[] = [];
  let at = 0;
  for (const size of groups) {
    parts.push(digits.slice(at, at + size));
    at += size;
  }
  return { value: parts.join("-") };
}

// A missing number is a warning, never a refusal: the employee is paid and has
// contributions taken as usual (REC-6). The employee page shows one per number,
// for regulars only: other types have no contributions or tax (owner, 2026-12-16).
export function missingGovIdWarnings(ids: Record<"sss_no" | "philhealth_no" | "pagibig_no" | "tin", string | null>): string[] {
  const kinds = { sss_no: "sss", philhealth_no: "philhealth", pagibig_no: "pagibig", tin: "tin" } as const;
  return Object.entries(kinds).flatMap(([key, kind]) => (ids[key as keyof typeof kinds] ? [] : [`There's no ${SHAPES[kind].label} on record. Ask for it.`]));
}

// The same check as one short badge, like "Missing SSS no. and TIN": the
// payroll register's flag after a regular's name (REC-6). Null when all four are filled.
export function missingGovIdFlag(ids: Record<"sss_no" | "philhealth_no" | "pagibig_no" | "tin", string | null>): string | null {
  const labels = { sss_no: "SSS no.", philhealth_no: "PhilHealth no.", pagibig_no: "Pag-IBIG MID", tin: "TIN" } as const;
  const missing = (Object.keys(labels) as (keyof typeof labels)[]).filter((k) => !ids[k]);
  if (!missing.length) return null;
  if (missing.length === 4) return "Missing all ID numbers";
  return `Missing ${new Intl.ListFormat("en").format(missing.map((k) => labels[k]))}`;
}

// BIR's ZIP code and RDO code, for the Employer (PAY-25) and each employee
// (REC-5). Both forms check them with these; the database checks again.
export const ZIP_CODE = { pattern: /^\d{4}$/, error: "Enter the ZIP code as 4 digits." };
export const RDO_CODE = { pattern: /^\d{1,3}$/, error: "Enter the RDO code as up to 3 digits." };

// An employee's contact number (REC-5): a mobile number typed any way, like
// 0917 123 4567, 9171234567, 639171234567 or +63 (917) 123-4567. Returns it
// as +63 917 123 4567, or null when it isn't a mobile number.
export function normalizeContactNumber(raw: string): string | null {
  const m = /^(?:\+?63|0)?(9\d{9})$/.exec(raw.replace(/[\s\-.()]/g, ""));
  return m ? `+63 ${m[1].slice(0, 3)} ${m[1].slice(3, 6)} ${m[1].slice(6)}` : null;
}

// Hides every digit but the last four and keeps the dashes: "••-••••567-8".
// A TIN's branch code is the same for most people, so its four come before it
// and the code stays: "•••-••6-789-000" (REC-3).
export function maskGovId(value: string): string {
  const tin = /^(\d{3}-\d{3}-\d{3})(-\d{3})$/.exec(value);
  if (tin) return maskGovId(tin[1]) + tin[2];
  let hide = value.replace(/\D/g, "").length - 4;
  return value.replace(/\d/g, (d) => (hide-- > 0 ? "•" : d));
}
