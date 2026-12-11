import path from "node:path";
import { Document, Font, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { LEAVE_LINES } from "../attendance";
import type { Agency } from "../contributions";
import { PAPER, fourUpScale, oneUpScale, type Paper } from "../exports";
import { formatClock, formatLongDate } from "../dates";
import { GOVERNMENT_LOAN_KINDS } from "../government-loans";
import { formatMobile } from "../itinerary";
import { sum } from "../money";
import { contributionLine, nightWorking, overtimeWorking, premiumOf, regularNightWorking, type Payslip } from "../payslip";

// PDFs for payslips and the payroll register (PAY-10). Noto Sans is embedded
// because the built-in PDF fonts have no peso sign. next.config.ts traces the
// font files into the routes that render these.
const FONTS = path.join(process.cwd(), "src/lib/pdf/fonts");
Font.register({
  family: "Noto Sans",
  fonts: [
    { src: path.join(FONTS, "NotoSans-Regular.ttf") },
    { src: path.join(FONTS, "NotoSans-Bold.ttf"), fontWeight: "bold" },
  ],
});
// One style, as StyleSheet.create takes it.
export type Style = Parameters<typeof StyleSheet.create>[0][string];

// The register's content face (Super Admin, 2026-11-10). Its digits are all
// one width by default, so amounts line up down a column.
Font.register({
  family: "Noto Serif",
  fonts: [
    { src: path.join(FONTS, "NotoSerif-Regular.ttf") },
    { src: path.join(FONTS, "NotoSerif-Bold.ttf"), fontWeight: "bold" },
  ],
});
// Names and amounts never break mid-word.
Font.registerHyphenationCallback((word) => [word]);

export const DANGER = "#a3242d";

export const money = (v: Decimal.Value) => {
  const d = new Decimal(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const s = d.abs().toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${d.isNegative() ? "-" : ""}₱${s}`;
};

// The company heading (Super Admin, 2026-10-29). The name comes from the
// Employer page (CutoffInfo.company); these lines stay fixed.
const COMPANY = {
  lines: [
    "123 Sample Street, Brgy. Sample, Sample City",
    "Tel. No.: (02) 8000-0000",
    "Email Add: info@example.com",
  ],
};

export type PayslipDoc = {
  employee: { no: string; name: string; job: string | null; department: string | null };
  payslip: Payslip;
  /** How SSS, PhilHealth, Pag-IBIG and the tax were worked out; null when not taken. */
  basis: { sss: string | null; philhealth: string | null; pagibig: string | null; tax: string | null };
};

export type CutoffInfo = {
  /** "Oct 16–31, 2026", for the register. */
  period: string;
  /** "October 16–31, 2026", for "For the period". */
  longPeriod: string;
  payDay: string;
  status: string;
  approved: boolean;
  generated: string;
  /** The Employer page's business name (registered name if none), on top of every page (PAY-25). */
  company: string;
  /** Names signed on payslips; null leaves the line blank to write in. */
  preparedBy: string | null;
  approvedBy: string | null;
};

// A6 is 105 × 148 mm; four of them fill an A4 sheet (cut along the dashes).
const A6 = PAPER.a6;

// Like the register (Super Admin, 2026-11-10): names, lines and amounts in
// Noto Serif; the company name, title, section headings, total labels and
// NET PAY in bold Noto Sans.
// Black ink only (Super Admin, 2026-10-29): hierarchy comes from size, weight
// and two grey shades, which print as black halftone (2026-10-31): the darker
// marks each section's heading row, the lighter its total. Red is kept for the
// DRAFT tag alone.
export const BLACK = "#000000";
export const GREY_HEAD = "#CCCCCC";
export const GREY_TOTAL = "#E6E6E6";

const p = StyleSheet.create({
  slip: { width: A6.width, height: A6.height, paddingHorizontal: 15, paddingVertical: 13, fontFamily: "Noto Serif", fontSize: 6.6, color: BLACK, lineHeight: 1.25 },
  company: { fontFamily: "Noto Sans", fontSize: 10, lineHeight: 1.3, fontWeight: "bold", textAlign: "center", letterSpacing: 0.5 },
  address: { fontSize: 5, textAlign: "center" },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6, paddingTop: 4, borderTopWidth: 1, borderColor: BLACK },
  titleLeft: { flexDirection: "row", alignItems: "center", gap: 5 },
  title: { fontFamily: "Noto Sans", fontSize: 8.5, lineHeight: 1.3, fontWeight: "bold", letterSpacing: 0.8 },
  draft: { fontFamily: "Noto Sans", fontSize: 5.4, fontWeight: "bold", color: DANGER, borderWidth: 0.6, borderColor: DANGER, borderRadius: 1.5, paddingHorizontal: 3, paddingVertical: 0.5 },
  employee: { flexDirection: "row", justifyContent: "space-between", marginTop: 4, marginBottom: 6 },
  name: { fontSize: 8, lineHeight: 1.3, fontWeight: "bold" },
  small: { fontSize: 5.8 },
  // One column: label, basis (the sum that makes the amount), amount.
  row: { flexDirection: "row", paddingVertical: 1.8, paddingHorizontal: 3 },
  line: { borderBottomWidth: 0.3, borderColor: BLACK },
  head: { backgroundColor: GREY_HEAD, fontFamily: "Noto Sans", fontWeight: "bold" },
  total: { backgroundColor: GREY_TOTAL, fontWeight: "bold" },
  label: { width: "34%", paddingRight: 4 },
  // Smaller than the label, nudged down so the two sit on one line.
  basis: { flex: 1, paddingRight: 4, paddingTop: 0.5, fontSize: 6 },
  amount: { width: "21%", textAlign: "right" },
  totalLabel: { flex: 1, textAlign: "right", paddingRight: 4, fontFamily: "Noto Sans" },
  gap: { height: 5 },
  net: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 7, paddingVertical: 4, paddingHorizontal: 3, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: BLACK },
  netLabel: { fontFamily: "Noto Sans", fontSize: 9, fontWeight: "bold", letterSpacing: 0.8 },
  netAmount: { fontSize: 16, lineHeight: 1.3, fontWeight: "bold" },
  // Pushed to the foot of the slip, so a short payslip leaves room to sign.
  signatures: { flexDirection: "row", gap: 9, marginTop: "auto", paddingTop: 8 },
  signature: { flex: 1, fontSize: 5.8 },
  signLine: { marginTop: 18, borderTopWidth: 0.6, borderColor: BLACK, paddingTop: 2, alignItems: "center" },
  signName: { fontWeight: "bold", textAlign: "center", minHeight: 7.5 },
  signTitle: { textAlign: "center" },
});

// A null amount leaves the cell blank (a month not counted on the 13th-month payslip).
type Item = { label: string; basis?: string | null; amount: Decimal | null; dash?: boolean };

// One line: label, its basis and amount. A ₱0 earning or cash advance shows
// only a dash; deductions keep their basis, which says why they're ₱0.
function SlipLine({ item }: { item: Item }) {
  return (
    <View style={[p.row, p.line]} wrap={false}>
      <Text style={p.label}>{item.label}</Text>
      <Text style={p.basis}>{item.basis ?? ""}</Text>
      <Text style={p.amount}>{item.amount === null ? "" : item.dash || item.amount.isZero() ? "–" : money(item.amount)}</Text>
    </View>
  );
}

// A section: its grey heading row, its lines, and its total.
function Section({ title, basis, lines, total, totalLabel }: { title: string; basis: string; lines: Item[]; total: Decimal; totalLabel: string }) {
  return (
    <View wrap={false}>
      <View style={[p.row, p.head]}>
        <Text style={p.label}>{title}</Text>
        <Text style={[p.basis, { fontSize: 6.6, paddingTop: 0 }]}>{basis}</Text>
        <Text style={p.amount}>Amount</Text>
      </View>
      {lines.map((l, i) => <SlipLine key={i} item={l} />)}
      <View style={[p.row, p.total]}>
        <Text style={p.totalLabel}>{totalLabel}</Text>
        <Text style={p.amount}>{money(total)}</Text>
      </View>
    </View>
  );
}

function Signature({ label, name, title }: { label: string; name: string | null; title: string }) {
  return (
    <View style={p.signature}>
      <Text>{label}</Text>
      <View style={p.signLine}>
        <Text style={p.signName}>{name ?? " "}</Text>
        <Text style={p.signTitle}>{title}</Text>
      </View>
    </View>
  );
}

// The company's name in capitals over its fixed address, phone and email lines,
// on the payslip and the register alike.
export function CompanyBlock({ name, style }: { name: string; style: { company: Style; address: Style } }) {
  return (
    <View>
      <Text style={style.company}>{name.toUpperCase()}</Text>
      {COMPANY.lines.map((l) => (
        <Text key={l} style={style.address}>{l}</Text>
      ))}
    </View>
  );
}

export const plural = (n: Decimal.Value, one: string, many: string) => (new Decimal(n).equals(1) ? one : many);

// One employee's payslip, A6 sized, one column (payslip-pdf ticket 02; layout
// A, Super Admin, 2026-10-31).
function PayslipSlip({ doc, cutoff }: { doc: PayslipDoc; cutoff: CutoffInfo }) {
  const s = doc.payslip;
  const rate = s.dailyRate ? money(s.dailyRate) : "no rate";
  // Per-line amounts only when one rate covered the cutoff; otherwise each
  // day used its own rate and only the totals hold.
  const at = (n: Decimal.Value) => (s.dailyRate && !s.rateChanged ? peso2(s.dailyRate.times(n)) : new Decimal(0));
  const each = (n: Decimal.Value, unit: string) =>
    new Decimal(n).isZero() ? null : s.rateChanged ? `${n} ${unit} at each day's rate` : `${n} ${unit} × ${rate}`;
  const hours = new Decimal(s.approvedOvertimeMinutes).dividedBy(60);
  // Each contribution's working, or which payslip takes it (PAY-4).
  const contribution = (agency: Agency, label: string): Item => {
    const line = contributionLine(s, agency, money);
    return { label, basis: line.detail ?? doc.basis[agency], amount: s[agency], dash: line.elsewhere };
  };
  const late = s.lateMinutes + s.undertimeMinutes;
  const earnings: Item[] = [
    { label: "Full days", basis: each(s.daysWorked, plural(s.daysWorked, "day", "days")), amount: at(s.daysWorked) },
    { label: "Half days", basis: s.rateChanged || !s.halfDays ? null : `${s.halfDays} × ½ day × ${rate}`, amount: at(s.halfDays * 0.5) },
    ...LEAVE_LINES.filter((k) => !k.statutory || s[k.days]).map((k) =>
      k.paid
        ? { label: k.label, basis: each(s[k.days], plural(s[k.days], "day", "days")), amount: at(s[k.days]) }
        : { label: k.label, basis: `${s[k.days]} ${plural(s[k.days], "day", "days")}`, amount: new Decimal(0) },
    ),
    { label: "Holidays", basis: each(s.holidays.length, plural(s.holidays.length, "day", "days")), amount: at(s.holidays.length) },
    ...(s.unusedLeaveDays ? [{ label: "Unused leave", basis: `${s.unusedLeaveDays} ${plural(s.unusedLeaveDays, "day", "days")} of annual leave`, amount: s.earnings?.unusedLeave ?? new Decimal(0) }] : []),
    // Final pay only (PAY-8).
    ...(s.earnings?.thirteenthMonth.isZero() === false ? [{ label: "13th month", basis: "Basic pay for the year so far ÷ 12", amount: s.earnings.thirteenthMonth }] : []),
    { label: "Premium", basis: s.premiumDays ? `${s.premiumDays} ${plural(s.premiumDays, "day", "days")} on a rest day or holiday` : null, amount: premiumOf(s) },
    {
      label: "Overtime",
      basis: hours.isZero() ? null : overtimeWorking(s, money),
      amount: s.overtimePay,
    },
    ...(s.nightMinutes ? [{ label: "Night differential", basis: nightWorking(s), amount: s.nightDifferential }] : []),
    ...(s.regularNightDifferential.isZero() ? [] : [{ label: "Night differential, regular hours", basis: regularNightWorking(s), amount: s.regularNightDifferential }]),
  ];
  const deductions: Item[] = [
    { label: "Cash advance", basis: each(s.baleDays, plural(s.baleDays, "day", "days")), amount: s.bale },
    contribution("sss", "SSS"),
    contribution("philhealth", "PhilHealth"),
    contribution("pagibig", "Pag-IBIG"),
    { label: "Withholding tax", basis: doc.basis.tax ?? "Not withheld", amount: s.withholdingTax },
    {
      label: "Late / undertime",
      basis: late ? (s.lateUndertime.isZero() ? `${late} min, not deducted` : `${late} min at the hourly rate`) : null,
      amount: s.lateUndertime,
    },
    ...s.governmentLoans.map((l) => ({ label: GOVERNMENT_LOAN_KINDS[l.kind].label, basis: l.notTaken.isZero() ? null : `${money(l.notTaken)} not taken`, amount: l.amount })),
  ];
  const adjustments: Item[] = s.adjustments.map((a) => ({ label: a.kind === "other_benefit" ? "Other benefit" : a.kind === "thirteenth_month_shortfall" ? "13th-month shortfall" : a.amount.isNegative() ? "Deducted" : "Added", basis: a.reason, amount: a.amount }));

  return (
    <View style={p.slip}>
      <CompanyBlock name={cutoff.company} style={{ company: p.company, address: p.address }} />

      <View style={p.titleRow}>
        <View style={p.titleLeft}>
          <Text style={p.title}>{s.finalPay ? "FINAL PAY" : "PAYSLIP"}</Text>
          {cutoff.approved ? null : <Text style={p.draft}>DRAFT · NOT YET APPROVED</Text>}
        </View>
        <Text>For the period {cutoff.longPeriod}</Text>
      </View>

      <View style={p.employee}>
        <View>
          <Text style={p.name}>{doc.employee.name}</Text>
          <Text style={p.small}>
            {[doc.employee.no, doc.employee.job, doc.employee.department].filter(Boolean).join(" · ")}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text>Daily rate <Text style={{ fontWeight: "bold" }}>{rate}</Text>{s.rateChanged ? " (changed)" : ""}</Text>
          {s.hourlyRate ? <Text style={p.small}>{money(s.hourlyRate)} an hour</Text> : null}
        </View>
      </View>

      <Section title="EARNINGS" basis="Basis" lines={earnings} total={s.gross} totalLabel="GROSS PAY" />
      <View style={p.gap} />
      <Section title="DEDUCTIONS" basis="Basis" lines={deductions} total={s.deductions} totalLabel="TOTAL DEDUCTIONS" />
      {s.notes.map((n) => (
        <Text key={n} style={p.small}>{n}</Text>
      ))}
      <View style={p.gap} />
      <Section
        title="ADJUSTMENTS / OTHERS"
        basis="Reason"
        lines={adjustments}
        total={s.adjustmentTotal}
        totalLabel={adjustments.length ? "TOTAL ADJUSTMENTS / OTHERS" : "NO ADJUSTMENTS / OTHERS"}
      />

      <View style={p.net} wrap={false}>
        <Text style={p.netLabel}>NET PAY</Text>
        <Text style={p.netAmount}>{money(s.net)}</Text>
      </View>

      <View style={p.signatures} wrap={false}>
        <Signature label="Prepared by:" name={cutoff.preparedBy} title="Payroll Administrator" />
        <Signature label="Approved by:" name={cutoff.approvedBy} title="Proprietress" />
        <Signature label="Received by:" name={doc.employee.name} title="Employee's signature" />
      </View>
    </View>
  );
}

const peso2 = (v: Decimal) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

// A payslip drawn k times its A6 size, top-left anchored, in a box that size.
function Scaled({ k, children }: { k: number; children: React.ReactNode }) {
  if (k === 1) return <>{children}</>;
  return (
    <View style={{ width: A6.width * k, height: A6.height * k }}>
      <View style={{ width: A6.width, height: A6.height, transform: `scale(${k})`, transformOrigin: "top left" }}>{children}</View>
    </View>
  );
}

const cut = { borderStyle: "dashed", borderColor: BLACK } as const;

/**
 * Every payslip in register order (PAY-10): one per page, on A6 or enlarged
 * to fill an A4, Letter or Long sheet; or four per sheet, each shrunk just
 * enough to fit its quarter, centred, with dashed cut lines between them.
 */
export function PayslipsDocument({ docs, cutoff, perPage = 1, paper = "a6" }: { docs: PayslipDoc[]; cutoff: CutoffInfo; perPage?: 1 | 4; paper?: Paper }) {
  return (
    <Document title={`Payslips ${cutoff.period}`} author={cutoff.company}>
      <SlipPages keys={docs.map((d) => d.employee.no)} perPage={perPage} paper={paper} slip={(i) => <PayslipSlip doc={docs[i]!} cutoff={cutoff} />} />
    </Document>
  );
}

// The pages of A6 slips, 1 or 4 to a sheet, that payslips and 13th-month payslips share.
function SlipPages({ keys, perPage, paper, slip }: { keys: string[]; perPage: 1 | 4; paper: Paper; slip: (i: number) => React.ReactNode }) {
  const { width, height } = PAPER[paper];
  const size: [number, number] = [width, height];
  if (perPage === 1) {
    const k = oneUpScale(paper);
    return keys.map((key, i) => (
      <Page key={key} size={size} style={{ alignItems: "center", justifyContent: "flex-start" }}>
        <Scaled k={k}>{slip(i)}</Scaled>
      </Page>
    ));
  }
  const k = fourUpScale(paper as Exclude<Paper, "a6">);
  return Array.from({ length: Math.ceil(keys.length / 4) }, (_, sheet) => (
    <Page key={sheet} size={size} style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {keys.slice(sheet * 4, sheet * 4 + 4).map((key, j) => (
        <View
          key={key}
          style={[
            { width: width / 2, height: height / 2, alignItems: "center", justifyContent: "center" },
            j % 2 === 0 ? { ...cut, borderRightWidth: 0.5 } : {},
            j < 2 ? { ...cut, borderBottomWidth: 0.5 } : {},
          ]}
        >
          <Scaled k={k}>{slip(sheet * 4 + j)}</Scaled>
        </View>
      ))}
    </Page>
  ));
}

/** One employee's 13th-month pay for the year (PAY-8). */
export type ThirteenthDoc = {
  employee: { no: string; name: string; department: string | null; status: string };
  cutoffs: number;
  /** Basic pay for January to December; null for a month not counted. */
  months: (Decimal | null)[];
  basic: Decimal;
  /** What it pays: the year's 13th month less what final pay paid, or what's owed or paid by December 24 (PAY-8). */
  amount: Decimal;
  paidAtFinalPay: Decimal;
  /** Owed or paid by December 24 (PAY-8): the basic pay counted and the December 16–31 estimate. */
  payment?: { basic: Decimal; days: number; dailyRate: Decimal | null; estimate: Decimal } | null;
  /** Once December's second cutoff is approved: what was earned, and the shortfall paid in January. */
  trueUp?: { earned: Decimal; shortfall: Decimal } | null;
};

export type ThirteenthInfo = {
  year: number;
  company: string;
  generated: string;
  preparedBy: string | null;
  approvedBy: string | null;
  /** Some cutoff of the year, December's month-end one included, isn't approved yet. */
  draft: boolean;
};

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// The 13th month's working: the year's basic pay ÷ 12, or, owed or paid by
// December 24, the basic pay counted plus the December 16–31 estimate ÷ 12 (PAY-8).
function working(doc: ThirteenthDoc) {
  const pay = doc.payment;
  if (!pay) return `${money(doc.basic)} ÷ 12`;
  if (!pay.days) return `${money(pay.basic)} ÷ 12`;
  return `(${money(pay.basic)} + ${money(pay.estimate)} for Dec 16–31, ${pay.days} days × ${money(pay.dailyRate ?? new Decimal(0))}) ÷ 12`;
}

// The 13th-month payslip (Super Admin, 2026-11-12): the cutoff payslip's look,
// basic pay by month, then a twelfth of it. Nothing is deducted.
function ThirteenthSlip({ doc, info }: { doc: ThirteenthDoc; info: ThirteenthInfo }) {
  const counted = doc.months.flatMap((m, i) => (m ? [MONTH_NAMES[i]!] : []));
  const covers = counted.length > 1 ? `${counted[0]} to ${counted.at(-1)}` : (counted[0] ?? "no month");
  return (
    <View style={p.slip}>
      <CompanyBlock name={info.company} style={{ company: p.company, address: p.address }} />

      <View style={p.titleRow}>
        <View style={p.titleLeft}>
          <Text style={p.title}>13TH-MONTH PAY</Text>
          {info.draft ? <Text style={p.draft}>DRAFT · YEAR NOT YET APPROVED</Text> : null}
        </View>
        <Text>For the year {info.year}</Text>
      </View>

      <View style={p.employee}>
        <View>
          <Text style={p.name}>{doc.employee.name}</Text>
          <Text style={p.small}>{[doc.employee.no, doc.employee.department].filter(Boolean).join(" · ")}</Text>
        </View>
      </View>

      <Section
        title="BASIC PAY BY MONTH"
        basis=""
        lines={doc.months.map((m, i) => ({ label: MONTH_NAMES[i]!, amount: m }))}
        total={doc.basic}
        totalLabel="BASIC PAY FOR THE YEAR"
      />
      {info.draft ? <Text style={[p.small, { marginTop: 3 }]}>Covers {covers}. Cutoffs approved later are paid under adjustments / others.</Text> : null}

      {/* The working beside the amount, at half the payslip's net pay size (Super Admin, 2026-11-12). */}
      <View style={p.net} wrap={false}>
        <Text>{working(doc)}{doc.paidAtFinalPay.isZero() ? "" : `, less ${money(doc.paidAtFinalPay)} paid at final pay`}</Text>
        <Text style={[p.netAmount, { fontSize: 8 }]}>{money(doc.amount)}</Text>
      </View>
      <Text style={[p.small, { marginTop: 3 }]}>Nothing is deducted.</Text>
      {doc.trueUp ? (
        <Text style={[p.small, { marginTop: 3 }]}>
          Earned for the year: {money(doc.trueUp.earned)}.{" "}
          {doc.trueUp.shortfall.isZero() ? "Nothing more is owed." : `The ${money(doc.trueUp.shortfall)} shortfall is paid on January's first cutoff.`}
        </Text>
      ) : null}

      <View style={p.signatures} wrap={false}>
        <Signature label="Prepared by:" name={info.preparedBy} title="Payroll Administrator" />
        <Signature label="Approved by:" name={info.approvedBy} title="Proprietress" />
        <Signature label="Received by:" name={doc.employee.name} title="Employee's signature" />
      </View>
    </View>
  );
}

/** Every employee's 13th-month payslip, laid out like the cutoff payslips. */
export function ThirteenthPayslipsDocument({ docs, info, perPage = 1, paper = "a6" }: { docs: ThirteenthDoc[]; info: ThirteenthInfo; perPage?: 1 | 4; paper?: Paper }) {
  return (
    <Document title={`13th-month payslips ${info.year}`} author={info.company}>
      <SlipPages keys={docs.map((d) => d.employee.no)} perPage={perPage} paper={paper} slip={(i) => <ThirteenthSlip doc={docs[i]!} info={info} />} />
    </Document>
  );
}

// The register (PAY-10; formal redesign, Super Admin, 2026-11-10): landscape,
// black and the payslip's two greys, the red DRAFT tag alone. Names, amounts
// and text in Noto Serif; the company name, title, headings and footer in
// bold Noto Sans capitals, so the structure stands out from the content.
const s = StyleSheet.create({
  // No lineHeight here: on the page it stops the fixed footer from drawing.
  page: { paddingHorizontal: 30, paddingTop: 28, paddingBottom: 40, fontSize: 8, fontFamily: "Noto Serif", color: BLACK },
  company: { fontFamily: "Noto Sans", fontSize: 13, fontWeight: "bold", textAlign: "center", letterSpacing: 0.8 },
  address: { fontSize: 7.5, textAlign: "center" },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 8, paddingTop: 5, borderTopWidth: 1, borderColor: BLACK },
  titleLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontFamily: "Noto Sans", fontSize: 11, fontWeight: "bold", letterSpacing: 1 },
  draft: { fontFamily: "Noto Sans", fontSize: 7, fontWeight: "bold", color: DANGER, borderWidth: 0.8, borderColor: DANGER, borderRadius: 2, paddingHorizontal: 4, paddingVertical: 1 },
  meta: { fontSize: 8, textAlign: "right" },
  table: { marginTop: 8, lineHeight: 1 },
  row: { flexDirection: "row", borderBottomWidth: 0.3, borderColor: BLACK },
  head: { flexDirection: "row", backgroundColor: GREY_HEAD, fontFamily: "Noto Sans", fontWeight: "bold", fontSize: 7, borderTopWidth: 0.6, borderBottomWidth: 0.6, borderColor: BLACK },
  total: { flexDirection: "row", backgroundColor: GREY_TOTAL, fontWeight: "bold", borderBottomWidth: 0.6, borderColor: BLACK },
  // Roomy rows, about 20 to a landscape page (the library draws lines taller
  // than lineHeight suggests, so this is tuned by measuring).
  cell: { paddingVertical: 3, paddingHorizontal: 3 },
  signatures: { flexDirection: "row", gap: 40, marginTop: 28, width: "60%" },
  signature: { flex: 1 },
  signLine: { marginTop: 26, borderTopWidth: 0.6, borderColor: BLACK, paddingTop: 2, alignItems: "center" },
  footer: { position: "absolute", bottom: 18, left: 30, right: 30, fontFamily: "Noto Sans", fontSize: 7, flexDirection: "row", justifyContent: "space-between" },
});

// Widths add up to 100%. "No." fits an AEP-<year>-<n> employee number on one line, even on Letter.
const COLS = [
  { key: "no", label: "No.", w: 8.5 },
  { key: "name", label: "Employee", w: 8 },
  { key: "rate", label: "Daily rate", w: 5.5 },
  { key: "days", label: "Days", w: 4 },
  { key: "ot", label: "Overtime", w: 5 },
  { key: "nd", label: "Night diff.", w: 5 },
  { key: "prem", label: "Premium", w: 5 },
  { key: "gross", label: "Gross pay", w: 6.5 },
  { key: "bale", label: "Cash adv.", w: 5 },
  { key: "sss", label: "SSS", w: 5 },
  { key: "ph", label: "PhilHealth", w: 5.5 },
  { key: "pi", label: "Pag-IBIG", w: 5 },
  { key: "tax", label: "Tax", w: 5 },
  { key: "late", label: "Late/UT", w: 4.5 },
  { key: "loan", label: "Loans", w: 4.5 },
  { key: "ded", label: "Total", w: 6.5 },
  { key: "adj", label: "Adj.", w: 5 },
  { key: "net", label: "Net pay", w: 6.5 },
] as const;
const LEFT = new Set(["no", "name", "department", "status"]);

// Amounts without the peso sign; zero is a dash.
const amount = (v: Decimal) => (v.isZero() ? "–" : money(v).replace("₱", ""));

type Col = { key: string; label: string; w: number };

function Row({ c, style, cols = COLS }: { c: Record<string, string>; style: Style; cols?: readonly Col[] }) {
  return (
    <View style={style} wrap={false}>
      {cols.map((col) => (
        <Text key={col.key} style={[s.cell, { width: `${col.w}%`, textAlign: LEFT.has(col.key) ? "left" : "right" }]}>{c[col.key]}</Text>
      ))}
    </View>
  );
}

function RegisterSignature({ label, name, title }: { label: string; name: string | null; title: string }) {
  return (
    <View style={s.signature}>
      <Text>{label}</Text>
      <View style={s.signLine}>
        <Text style={{ fontWeight: "bold", minHeight: 9 }}>{name ?? " "}</Text>
        <Text>{title}</Text>
      </View>
    </View>
  );
}

/** Every payslip of the cutoff as one table, in register order (last name, then first), landscape on A4, Letter or Long. */
export function RegisterDocument({ docs, cutoff, paper = "a4" }: { docs: PayslipDoc[]; cutoff: CutoffInfo; paper?: Exclude<Paper, "a6"> }) {
  const sumOf = (pick: (p: Payslip) => Decimal) => docs.reduce((t, d) => t.plus(pick(d.payslip)), new Decimal(0));
  const figures = (of: (f: (p: Payslip) => Decimal) => Decimal) => ({
    ot: amount(of((x) => x.overtimePay)),
    nd: amount(of((x) => x.nightDifferential.plus(x.regularNightDifferential))),
    prem: amount(of(premiumOf)),
    gross: amount(of((x) => x.gross)),
    bale: amount(of((x) => x.bale)),
    sss: amount(of((x) => x.sss)),
    ph: amount(of((x) => x.philhealth)),
    pi: amount(of((x) => x.pagibig)),
    tax: amount(of((x) => x.withholdingTax)),
    late: amount(of((x) => x.lateUndertime)),
    loan: amount(of((x) => sum(x.governmentLoans.map((l) => l.amount)))),
    ded: amount(of((x) => x.deductions)),
    adj: amount(of((x) => x.adjustmentTotal)),
    net: amount(of((x) => x.net)),
  });
  return (
    <RegisterPages
      title="PAYROLL REGISTER"
      docTitle={`Payroll register ${cutoff.period}`}
      period={`For the period ${cutoff.longPeriod}`}
      footer={`Payroll register ${cutoff.period}`}
      draft={cutoff.approved ? null : "DRAFT · NOT YET APPROVED"}
      info={cutoff}
      paper={paper}
    >
      {/* Fixed, so the heading row repeats at the top of every page. */}
      <View fixed>
        <Row c={Object.fromEntries(COLS.map((c) => [c.key, c.label]))} style={s.head} />
      </View>
      {docs.map((d) => (
        <Row
          key={d.employee.no}
          style={s.row}
          c={{
            no: d.employee.no,
            name: d.employee.name,
            rate: d.payslip.dailyRate ? amount(d.payslip.dailyRate) : "–",
            days: d.payslip.paidDays.toString(),
            ...figures((f) => f(d.payslip)),
          }}
        />
      ))}
      <Row
        style={s.total}
        c={{ no: "", name: `TOTAL · ${docs.length} ${plural(docs.length, "employee", "employees")}`, rate: "", days: sumOf((x) => x.paidDays).toString(), ...figures(sumOf) }}
      />
    </RegisterPages>
  );
}

// The register's landscape pages: company, title, the table, signatures, and a footer on every page.
function RegisterPages({
  title,
  docTitle,
  period,
  footer,
  draft,
  info,
  paper,
  children,
}: {
  title: string;
  docTitle: string;
  period: string;
  footer: string;
  draft: string | null;
  info: { company: string; generated: string; preparedBy: string | null; approvedBy: string | null };
  paper: Exclude<Paper, "a6">;
  children: React.ReactNode;
}) {
  return (
    <Document title={docTitle} author={info.company}>
      <Page size={[PAPER[paper].width, PAPER[paper].height]} orientation="landscape" style={s.page}>
        {/* First in the page, so it's laid out on every page. */}
        <View style={s.footer} fixed>
          <Text>
            {info.company} · {footer} · Generated {info.generated}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <CompanyBlock name={info.company} style={{ company: s.company, address: s.address }} />
        <View style={s.titleRow}>
          <View style={s.titleLeft}>
            <Text style={s.title}>{title}</Text>
            {draft ? <Text style={s.draft}>{draft}</Text> : null}
          </View>
          <View>
            <Text style={s.meta}>{period}</Text>
          </View>
        </View>

        <View style={s.table}>{children}</View>

        <View style={s.signatures} wrap={false}>
          <RegisterSignature label="Prepared by:" name={info.preparedBy} title="Payroll Administrator" />
          <RegisterSignature label="Approved by:" name={info.approvedBy} title="Proprietress" />
        </View>
      </Page>
    </Document>
  );
}

// A leaver paid in full at final pay shows that amount, left out of the total (PAY-8).
const paidNote = (d: ThirteenthDoc) =>
  d.amount.isZero() && !d.paidAtFinalPay.isZero() ? `Paid at final pay ${amount(d.paidAtFinalPay)}` : amount(d.amount);

// The register's columns follow the page (PAY-8): the estimate once it's owed
// or paid, what was earned and the shortfall after December's second cutoff.
function thirteenthCols(docs: ThirteenthDoc[]): Col[] {
  const trueUp = docs.some((d) => d.trueUp);
  if (!docs.some((d) => d.payment))
    return [
      { key: "no", label: "No.", w: 10 },
      { key: "name", label: "Employee", w: 28 },
      { key: "department", label: "Department", w: 16 },
      { key: "status", label: "Status", w: 10 },
      { key: "cutoffs", label: "Cutoffs", w: 8 },
      { key: "basic", label: "Basic pay", w: 14 },
      { key: "amount", label: "13th-month pay", w: 14 },
    ];
  return [
    { key: "no", label: "No.", w: trueUp ? 9 : 10 },
    { key: "name", label: "Employee", w: trueUp ? 18 : 24 },
    { key: "department", label: "Department", w: trueUp ? 10 : 14 },
    { key: "status", label: "Status", w: trueUp ? 7 : 9 },
    { key: "cutoffs", label: "Cutoffs", w: trueUp ? 6 : 7 },
    { key: "basic", label: "Basic pay counted", w: trueUp ? 10 : 12 },
    { key: "estimate", label: "Dec 16–31 estimate", w: trueUp ? 10 : 12 },
    { key: "amount", label: trueUp ? "Paid" : "Owed by Dec 24", w: trueUp ? 10 : 12 },
    ...(trueUp ? [{ key: "earned", label: "Earned", w: 10 }, { key: "shortfall", label: "Shortfall", w: 10 }] : []),
  ];
}

/** The 13th-month register (PAY-8, PAY-10): every employee's 13th-month pay for the year, landscape like the payroll register. */
export function ThirteenthRegisterDocument({ docs, info, paper = "a4" }: { docs: ThirteenthDoc[]; info: ThirteenthInfo; paper?: Exclude<Paper, "a6"> }) {
  const total = (pick: (d: ThirteenthDoc) => Decimal) => docs.reduce((t, d) => t.plus(pick(d)), new Decimal(0));
  const THIRTEENTH_COLS = thirteenthCols(docs);
  const zero = new Decimal(0);
  return (
    <RegisterPages
      title="13TH-MONTH REGISTER"
      docTitle={`13th-month register ${info.year}`}
      period={`For the year ${info.year} · Due by December 24, ${info.year}`}
      footer={`13th-month register ${info.year}`}
      draft={info.draft ? "DRAFT · YEAR NOT YET APPROVED" : null}
      info={info}
      paper={paper}
    >
      <View fixed>
        <Row cols={THIRTEENTH_COLS} c={Object.fromEntries(THIRTEENTH_COLS.map((c) => [c.key, c.label]))} style={s.head} />
      </View>
      {docs.map((d) => (
        <Row
          key={d.employee.no}
          cols={THIRTEENTH_COLS}
          style={s.row}
          c={{
            no: d.employee.no,
            name: d.employee.name,
            department: d.employee.department ?? "–",
            status: d.employee.status,
            cutoffs: String(d.cutoffs),
            basic: amount(d.payment?.basic ?? d.basic),
            estimate: amount(d.payment?.estimate ?? zero),
            amount: paidNote(d),
            earned: amount(d.trueUp?.earned ?? zero),
            shortfall: amount(d.trueUp?.shortfall ?? zero),
          }}
        />
      ))}
      <Row
        cols={THIRTEENTH_COLS}
        style={s.total}
        c={{
          no: "",
          name: `TOTAL · ${docs.length} ${plural(docs.length, "employee", "employees")}`,
          department: "",
          status: "",
          cutoffs: "",
          basic: amount(total((d) => d.payment?.basic ?? d.basic)),
          estimate: amount(total((d) => d.payment?.estimate ?? zero)),
          amount: amount(total((d) => d.amount)),
          earned: amount(total((d) => d.trueUp?.earned ?? zero)),
          shortfall: amount(total((d) => d.trueUp?.shortfall ?? zero)),
        }}
      />
    </RegisterPages>
  );
}

export type ItineraryStopDoc = {
  /** "HH:MM", or null when no time is set. */
  time: string | null;
  purpose: string;
  contactPerson: string;
  /** Digits only, as stored. */
  contactNumber: string;
  instructions: string | null;
};

export type ItineraryDoc = {
  /** "2026-12-09" */
  date: string;
  /** "HH:MM", or null. */
  departure: string | null;
  /** "First Last" names. */
  people: string[];
  vehicle: string | null;
  stops: ItineraryStopDoc[];
  /** The preparer's name; null leaves the line blank. */
  preparedBy: string | null;
};

// The itinerary sheet (ITIN-10): the paper sheet's layout on A4 or A6, black ink only.
// Sizes follow the paper: A6 is the payslip's size, so type and rows shrink with it.
// No lineHeight on the page: it stops the fixed page number from drawing.
const ITINERARY_SIZES = {
  a4: { page: 36, body: 9.5, title: 13, company: 12, address: 7.5, cell: 5, rowMin: 34, gap: 8, sign: 30, spacing: 1 },
  a6: { page: 15, body: 6.6, title: 8.5, company: 9, address: 4.6, cell: 3, rowMin: 32, gap: 4, sign: 16, spacing: 0.2 },
} as const;
export type ItineraryPaper = keyof typeof ITINERARY_SIZES;

const itineraryStyles = (k: (typeof ITINERARY_SIZES)[ItineraryPaper]) =>
  StyleSheet.create({
    page: { paddingHorizontal: k.page, paddingTop: k.page, paddingBottom: k.page * 1.4, fontFamily: "Noto Serif", fontSize: k.body, color: BLACK },
    company: { fontFamily: "Noto Sans", fontSize: k.company, fontWeight: "bold", textAlign: "center", letterSpacing: k.spacing / 2 },
    address: { fontSize: k.address, textAlign: "center" },
    titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: k.gap, paddingTop: k.gap / 2, borderTopWidth: 1, borderColor: BLACK },
    title: { fontFamily: "Noto Sans", fontSize: k.title, fontWeight: "bold", letterSpacing: k.spacing },
    fact: { flexDirection: "row", marginTop: k.gap / 2 },
    factLabel: { width: k.body * 7, fontFamily: "Noto Sans", fontWeight: "bold" },
    factValue: { flex: 1 },
    table: { marginTop: k.gap * 1.5, borderTopWidth: 0.6, borderLeftWidth: 0.6, borderColor: BLACK },
    head: { flexDirection: "row", backgroundColor: GREY_HEAD, fontFamily: "Noto Sans", fontWeight: "bold" },
    row: { flexDirection: "row", minHeight: k.rowMin },
    cell: { padding: k.cell, borderRightWidth: 0.6, borderBottomWidth: 0.6, borderColor: BLACK },
    note: { marginTop: 2, fontSize: k.body * 0.9 },
    signatures: { flexDirection: "row", gap: k.gap * 4, marginTop: "auto", paddingTop: k.gap * 2 },
    signature: { flex: 1 },
    signLine: { marginTop: k.sign, borderTopWidth: 0.6, borderColor: BLACK, paddingTop: 2, textAlign: "center", minHeight: k.body * 1.5 },
    footer: { position: "absolute", bottom: k.page * 0.6, left: k.page, right: k.page, fontFamily: "Noto Sans", fontSize: k.address + 1, flexDirection: "row", justifyContent: "flex-end" },
  });

const ITINERARY_COLS = [
  { key: "time", label: "Time", w: "15%" },
  { key: "purpose", label: "Purpose", w: "40%" },
  { key: "contact", label: "Contact", w: "27%" },
  { key: "status", label: "Status", w: "18%" },
] as const;

export function ItineraryDocument({ itinerary, company, tin, paper = "a4" }: { itinerary: ItineraryDoc; company: string; tin: string | null; paper?: ItineraryPaper }) {
  const k = ITINERARY_SIZES[paper];
  const s = itineraryStyles(k);
  const facts: [string, string][] = [
    ["Date", formatLongDate(itinerary.date)],
    ["TIN", tin || "—"],
    ["Names", itinerary.people.join(", ")],
    ["Vehicle", itinerary.vehicle ?? "No vehicle"],
    ...(itinerary.departure ? [["Departure", formatClock(itinerary.departure)] as [string, string]] : []),
  ];
  const title = `Itinerary ${itinerary.date}`;
  return (
    <Document title={title} author={company}>
      <Page size={[PAPER[paper].width, PAPER[paper].height]} style={s.page}>
        <View style={s.footer} fixed>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <CompanyBlock name={company} style={{ company: s.company, address: s.address }} />
        <View style={s.titleRow}>
          <Text style={s.title}>ITINERARY</Text>
        </View>
        {facts.map(([label, value]) => (
          <View key={label} style={s.fact}>
            <Text style={s.factLabel}>{label}</Text>
            <Text style={s.factValue}>{value}</Text>
          </View>
        ))}
        <View style={s.table}>
          {/* Fixed, so the heading row repeats on a second page. */}
          <View style={s.head} fixed>
            {ITINERARY_COLS.map((c) => (
              <Text key={c.key} style={[s.cell, { width: c.w }]}>{c.label}</Text>
            ))}
          </View>
          {itinerary.stops.map((stop, i) => (
            <View key={i} style={s.row} wrap={false}>
              <Text style={[s.cell, { width: ITINERARY_COLS[0].w }]}>{stop.time ? formatClock(stop.time) : ""}</Text>
              <View style={[s.cell, { width: ITINERARY_COLS[1].w }]}>
                <Text>{stop.purpose}</Text>
                {stop.instructions ? <Text style={s.note}>Note: {stop.instructions}</Text> : null}
              </View>
              <View style={[s.cell, { width: ITINERARY_COLS[2].w }]}>
                <Text>{stop.contactPerson}</Text>
                <Text>{formatMobile(stop.contactNumber)}</Text>
              </View>
              <Text style={[s.cell, { width: ITINERARY_COLS[3].w }]}> </Text>
            </View>
          ))}
        </View>
        <View style={s.signatures} wrap={false}>
          <View style={s.signature}>
            <Text>Prepared by:</Text>
            <Text style={s.signLine}>{itinerary.preparedBy ?? " "}</Text>
          </View>
          <View style={s.signature}>
            <Text>Received by:</Text>
            <Text style={s.signLine}> </Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
