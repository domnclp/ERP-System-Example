// Shared plumbing for Server Actions behind forms.

// What an action returns to its form. `values` echoes what was typed after an
// error (React resets a form once its action runs), and `at` makes each result
// distinct so the form can rebuild its fields from it. `fields` holds errors
// that belong under one field each, keyed by field name.
export type FormResult = {
  error?: string;
  fields?: Record<string, string>;
  ok?: string;
  values?: Record<string, string>;
  at?: number;
};

// The named fields of a form as plain strings, for echoing back.
export function typedValues(formData: FormData, keys: readonly string[]): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));
}

// Whether a form's fields differ from what's saved, so Save shows only after a
// change. A field with several inputs (checkboxes) reads as its checked values
// joined with commas, in the order they appear.
export function differsFromSaved(formData: FormData, saved: Record<string, string>) {
  return Object.keys(saved).some((k) => formData.getAll(k).join(",") !== saved[k]);
}

// Row ids from the URL or a form. Loose on purpose: test data uses ids that
// aren't random v4 UUIDs, and the database is the real check.
const ID = /^[0-9a-f-]{36}$/i;
export const isId = (value: string) => ID.test(value);

// Postgres' own wording, as opposed to the sentences our triggers raise.
const SYSTEM_MESSAGE = /row-level security|permission denied|violates|duplicate key|conflicting key/i;

// A database error as one sentence for the admin. `known` maps a fragment of
// the error message (usually a constraint or index name) to what it means.
// Our own triggers already raise readable sentences, so those pass through.
export function explainDbError(
  error: { code?: string; message: string },
  what: string,
  known: Record<string, string> = {},
): string {
  for (const [fragment, sentence] of Object.entries(known)) {
    if (error.message.includes(fragment)) return sentence;
  }
  const own = !SYSTEM_MESSAGE.test(error.message);
  if (error.code === "42501") return own ? error.message : `You don't have permission to ${what}.`;
  if (error.code === "23514" && own) return error.message;
  return `Couldn't ${what}. Try again.`;
}
