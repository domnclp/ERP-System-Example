import { formatDate } from "./dates";

/** What the browser's own check found wrong with a field. */
export type CheckedField = {
  type: string;
  min?: string;
  max?: string;
  step?: string;
  validationMessage: string;
  validity: Partial<ValidityState>;
};

// Our words for the browser's checks, shown under the field (design/foundations.md › Fields and errors).
export function fieldWarning({ type, min, max, step, validationMessage, validity }: CheckedField): string {
  const limit = (value = "") => (type === "date" ? formatDate(value) : value);
  if (validity.customError) return validationMessage;
  if (validity.badInput) return type === "number" ? "Enter a number." : "Finish filling in this field.";
  if (validity.valueMissing) {
    if (type === "select-one") return "Choose an option.";
    if (type === "file") return "Choose a file.";
    return "Fill in this field.";
  }
  if (validity.typeMismatch && type === "email") return "Enter a full email address, like name@gmail.com.";
  if (validity.rangeUnderflow) return type === "date" ? `Choose ${limit(min)} or later.` : `Enter ${min} or more.`;
  if (validity.rangeOverflow) return type === "date" ? `Choose ${limit(max)} or earlier.` : `Enter ${max} or less.`;
  if (validity.stepMismatch) return step === "1" || !step ? "Enter a whole number." : `Enter a number in steps of ${step}.`;
  return validationMessage;
}
