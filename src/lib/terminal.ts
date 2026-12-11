// The face terminal's ADMS push (ATT-2, ATT-11). Pure parsing and window
// matching; the route handler saves the result.

export type PunchSlot = "morning_in" | "morning_out" | "afternoon_in" | "afternoon_out";

export type TerminalPunch = {
  pin: string;
  work_date: string; // YYYY-MM-DD, Manila time as the terminal's clock shows it
  punch_time: string; // HH:MM:SS
  slot: PunchSlot | null; // null: outside every punch window
};

// ATT-11: the terminal's in/out state is ignored. A punch counts by the window
// it falls in, each end included to the minute. Lunch out opens at 12:00, the
// morning's end, so queuing early is never undertime (Super Admin, 2026-11-21).
const WINDOWS: [PunchSlot, string, string][] = [
  ["morning_in", "07:20", "08:00"],
  ["morning_out", "12:00", "12:15"],
  ["afternoon_in", "12:50", "13:30"],
  ["afternoon_out", "17:00", "17:15"],
];

export function punchSlot(time: string): PunchSlot | null {
  const minute = time.slice(0, 5);
  return WINDOWS.find(([, from, to]) => minute >= from && minute <= to)?.[0] ?? null;
}

// Whether a value is in a comma-separated list setting. An empty list allows nothing.
export const listed = (value: string | null, list: string | undefined) =>
  Boolean(value) && (list ?? "").split(",").map((s) => s.trim()).filter(Boolean).includes(value!);

// The terminal ID is the employee number's digits: AEP-2019-001 is 2019001.
export const terminalId = (employeeNo: string) => employeeNo.replace(/\D/g, "");

// ATTLOG body: one punch per line, tab-separated: PIN, "YYYY-MM-DD HH:MM:SS",
// then state and verify fields we don't use. Lines that don't fit are skipped.
export function parseAttlog(body: string): TerminalPunch[] {
  const punches: TerminalPunch[] = [];
  for (const line of body.split(/\r?\n/)) {
    const [pin, stamp] = line.split("\t");
    const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(stamp?.trim() ?? "");
    if (!pin?.trim() || !match) continue;
    punches.push({ pin: pin.trim(), work_date: match[1], punch_time: match[2], slot: punchSlot(match[2]) });
  }
  return punches;
}
