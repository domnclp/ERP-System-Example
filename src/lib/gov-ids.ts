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

// Hides every digit but the last four and keeps the dashes: "••-••••567-8".
export function maskGovId(value: string) {
  let hide = value.replace(/\D/g, "").length - 4;
  return value.replace(/\d/g, (d) => (hide-- > 0 ? "•" : d));
}
