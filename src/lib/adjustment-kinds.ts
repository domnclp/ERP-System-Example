// Kinds of adjustments / others an admin enters. A kind presets the form: its
// Type and whether it usually counts toward tax (PAY-14). `saves` is the kind
// the adjustment is saved as: an other benefit (PAY-23), or a basic correction
// that counts in basic pay (PAY-8). The rest save as `other`.
// `null` means no usual answer, so the admin decides.
export type EntryKind = {
  value: string;
  label: string;
  hint: string;
  dir: "add" | "deduct";
  taxable: boolean | null;
  example: string;
  saves?: "other_benefit" | "basic_correction";
};

export const ENTRY_KINDS: EntryKind[] = [
  { value: "unpaid_days", dir: "add", taxable: true, saves: "basic_correction", label: "Unpaid days worked", hint: "Working days missed on an earlier cutoff. Counts toward the 13th month.", example: "Worked Nov 3 and 4, not paid" },
  { value: "back_pay", dir: "add", taxable: true, label: "Other back pay", hint: "An unpaid holiday or overtime from an earlier cutoff. Doesn't count toward the 13th month.", example: "Unpaid holiday on Nov 30" },
  { value: "allowance", dir: "add", taxable: true, label: "Allowance or driver's extra", hint: "Extra pay for work done.", example: "Trip allowance, Nov 20" },
  // Never taxed on its cutoff, so it has no Taxable tick (PAY-23).
  { value: "other_benefit", dir: "add", taxable: false, saves: "other_benefit", label: "Other benefit", hint: "A bonus, productivity incentive, loyalty award or gift. Taxed only past ₱90,000 a year.", example: "Christmas bonus 2027" },
  { value: "reimbursement", dir: "add", taxable: false, label: "Reimbursement", hint: "Pays back what they spent for work.", example: "Fuel receipt, Nov 18" },
  { value: "refund", dir: "add", taxable: false, label: "Refund of a deduction", hint: "Bale or a charge taken by mistake.", example: "Bale taken twice on Nov 15" },
  { value: "other_pay", dir: "add", taxable: null, label: "Other pay", hint: "You decide whether it's taxable.", example: "What it's for" },
  { value: "overpaid_days", dir: "deduct", taxable: true, saves: "basic_correction", label: "Overpaid days", hint: "Working days paid by mistake on an earlier cutoff. Lowers the 13th month.", example: "Paid for Nov 12, was absent" },
  { value: "overpaid", dir: "deduct", taxable: true, label: "Other overpaid pay", hint: "A holiday or overtime paid by mistake on an earlier cutoff.", example: "Holiday paid by mistake on Nov 15" },
  { value: "charge", dir: "deduct", taxable: false, label: "Charge", hint: "Uniform, damage or loss.", example: "Uniform, 2 shirts" },
  { value: "missed_deduction", dir: "deduct", taxable: false, label: "Missed deduction", hint: "Bale not taken on an earlier cutoff.", example: "Bale missed on Nov 15" },
  { value: "other_deduction", dir: "deduct", taxable: null, label: "Other deduction", hint: "You decide whether it lowers taxable pay.", example: "What it's for" },
];
