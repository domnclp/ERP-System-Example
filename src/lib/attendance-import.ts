// Checks on a CSV import row shared by the preview and the Server Action (ATT-6).
// For field staff, morning_in is the time in and afternoon_out the time out (D19).

type Times = { morningIn: string | null; morningOut: string | null; afternoonIn: string | null; afternoonOut: string | null };

export const FIELD_MIDDLE_TIMES = "Field staff have one time in and one time out. Leave morning_out and afternoon_in empty.";

// A time out earlier than its time in is after midnight.
export function importNextDay(r: Times, field: boolean) {
  const timeIn = field ? r.morningIn : r.afternoonIn;
  return Boolean(timeIn && r.afternoonOut && r.afternoonOut < timeIn);
}

export function fieldRowProblem(r: Times): string | null {
  if (r.morningOut || r.afternoonIn) return FIELD_MIDDLE_TIMES;
  if (r.morningIn && r.afternoonOut === r.morningIn) return "Time out isn't after time in";
  if (importNextDay(r, true) && r.afternoonOut! > "07:00") return "A next-day time out must be 07:00 or earlier.";
  return null;
}
