import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import Decimal from "decimal.js";
import { PAPER } from "../exports";
import { formatUnitCost } from "../year-end";
import { BLACK, CompanyBlock, GREY_HEAD, GREY_TOTAL, money, plural, type Style } from "./documents";

// Government report PDFs (PAY-10): each agency's monthly contribution list and
// the BIR 2316 worksheet, one page per employee. Portrait A4, in the
// register's black, two greys and two faces, but shaped like the agency's own
// papers rather than like a payslip or the register.

export type ReportHeader = {
  /** The Employer page's business name (registered name if none). */
  company: string;
  registeredName: string | null;
  tin: string | null;
  address: string | null;
  zipCode: string | null;
  rdoCode: string | null;
  generated: string;
  preparedBy: string | null;
  approvedBy: string | null;
};

const A4 = PAPER.a4;
const blank = "________________";

const s = StyleSheet.create({
  page: { paddingHorizontal: 36, paddingTop: 30, paddingBottom: 44, fontSize: 8.5, fontFamily: "Noto Serif", color: BLACK },
  company: { fontFamily: "Noto Sans", fontSize: 13, fontWeight: "bold", textAlign: "center", letterSpacing: 0.8 },
  address: { fontSize: 7.5, textAlign: "center" },
  titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 8, paddingTop: 5, borderTopWidth: 1, borderColor: BLACK },
  title: { fontFamily: "Noto Sans", fontSize: 11, fontWeight: "bold", letterSpacing: 1 },
  meta: { fontSize: 8, textAlign: "right" },
  // Label and value pairs under the title, two to a row.
  facts: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
  fact: { width: "50%", flexDirection: "row", paddingVertical: 1.5 },
  factLabel: { width: 92, fontFamily: "Noto Sans", fontSize: 7.5 },
  factValue: { flex: 1 },
  table: { marginTop: 10, lineHeight: 1 },
  row: { flexDirection: "row", borderBottomWidth: 0.3, borderColor: BLACK },
  head: { flexDirection: "row", backgroundColor: GREY_HEAD, fontFamily: "Noto Sans", fontWeight: "bold", fontSize: 7, borderTopWidth: 0.6, borderBottomWidth: 0.6, borderColor: BLACK },
  total: { flexDirection: "row", backgroundColor: GREY_TOTAL, fontWeight: "bold", borderBottomWidth: 0.6, borderColor: BLACK },
  cell: { paddingVertical: 3.5, paddingHorizontal: 3 },
  missing: { fontFamily: "Noto Sans", fontWeight: "bold" },
  note: { marginTop: 6, fontSize: 7.5 },
  signatures: { flexDirection: "row", gap: 40, marginTop: 30 },
  signature: { flex: 1 },
  signLine: { marginTop: 26, borderTopWidth: 0.6, borderColor: BLACK, paddingTop: 2, alignItems: "center" },
  footer: { position: "absolute", bottom: 20, left: 36, right: 36, fontFamily: "Noto Sans", fontSize: 7, flexDirection: "row", justifyContent: "space-between" },
  // 2316 parts: a heading bar, then lines of label and amount.
  part: { marginTop: 10, borderWidth: 0.6, borderColor: BLACK },
  partHead: { backgroundColor: GREY_HEAD, fontFamily: "Noto Sans", fontWeight: "bold", fontSize: 7.5, paddingVertical: 3, paddingHorizontal: 4, borderBottomWidth: 0.6, borderColor: BLACK },
  line: { flexDirection: "row", paddingVertical: 2.6, paddingHorizontal: 4, borderBottomWidth: 0.3, borderColor: BLACK },
  lineSum: { backgroundColor: GREY_TOTAL, fontWeight: "bold" },
  lineLabel: { flex: 1, paddingRight: 6 },
  lineAmount: { width: 130, textAlign: "right" },
});

function Footer({ text }: { text: string }) {
  return (
    <View style={s.footer} fixed>
      <Text>{text}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={s.fact}>
      <Text style={s.factLabel}>{label}</Text>
      <Text style={s.factValue}>{value || blank}</Text>
    </View>
  );
}

function Signature({ label, name, title }: { label: string; name: string | null; title: string }) {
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

const amount = (v: Decimal) => money(v).replace("₱", "");

export type RemittanceLine = { no: string; name: string; idNo: string | null; gross: Decimal; employee: Decimal; coveredByEmployer: Decimal; employer: Decimal; ec: Decimal; total: Decimal };
/** One employee's payments of one government loan kind in the month (PAY-4). */
export type RemittanceLoanLine = { no: string; name: string; idNo: string | null; loan: string; taken: Decimal; notTaken: Decimal };

/** One agency's contribution list for a month: every employee's shares, with totals and signatures. */
export function RemittanceDocument({
  agency,
  month,
  employerNo,
  lines,
  loans = [],
  header,
}: {
  agency: { name: string; idLabel: string; employerNoLabel: string; ec: boolean };
  month: string;
  employerNo: string | null;
  lines: RemittanceLine[];
  /** SSS and Pag-IBIG only; no section when empty. */
  loans?: RemittanceLoanLine[];
  header: ReportHeader;
}) {
  // Widths add up to 100%; without EC the name and ID number take its room.
  // "No." fits an AEP-<year>-<n> employee number on one line.
  const cols = [
    { key: "no", label: "No.", w: 12.5, left: true },
    { key: "name", label: "Employee (last, first, middle)", w: agency.ec ? 18.5 : 22, left: true },
    { key: "idNo", label: agency.idLabel, w: agency.ec ? 12 : 14.5, left: true },
    { key: "gross", label: "Gross pay", w: 11 },
    { key: "employee", label: "Employee share", w: 10 },
    { key: "employer", label: "Employer share", w: 10 },
    ...(agency.ec ? [{ key: "ec", label: "EC", w: 6 }] : []),
    { key: "coveredByEmployer", label: "Covered by employer", w: 9 },
    { key: "total", label: "Total", w: 11 },
  ];
  const loanCols = [
    { key: "no", label: "No.", w: 12.5, left: true },
    { key: "name", label: "Employee (last, first, middle)", w: 27.5, left: true },
    { key: "idNo", label: agency.idLabel, w: 15, left: true },
    { key: "loan", label: "Loan", w: 21, left: true },
    { key: "taken", label: "Taken", w: 12 },
    { key: "notTaken", label: "Not taken", w: 12 },
  ];
  const row = (c: Record<string, string>, style: Style, missing = false, columns: typeof cols = cols, key = c.no || "total") => (
    <View key={key} style={style} wrap={false}>
      {columns.map((col) => (
        <Text key={col.key} style={[s.cell, { width: `${col.w}%`, textAlign: "left" in col ? "left" : "right" }, missing && col.key === "idNo" ? s.missing : {}]}>{c[col.key]}</Text>
      ))}
    </View>
  );
  const total = (pick: (l: RemittanceLine) => Decimal) => amount(lines.reduce((t, l) => t.plus(pick(l)), new Decimal(0)));
  const missing = lines.filter((l) => !l.idNo).length;

  return (
    <Document title={`${agency.name} contributions ${month}`} author={header.company}>
      <Page size={[A4.width, A4.height]} style={s.page}>
        <Footer text={`${header.company} · ${agency.name} contributions for ${month} · Generated ${header.generated}`} />
        <CompanyBlock name={header.company} style={{ company: s.company, address: s.address }} />
        <View style={s.titleRow}>
          <Text style={s.title}>{agency.name.toUpperCase()} CONTRIBUTIONS</Text>
          <Text style={s.meta}>For the month of {month}</Text>
        </View>
        <View style={s.facts}>
          <Fact label="Employer" value={header.registeredName || header.company} />
          <Fact label={agency.employerNoLabel} value={employerNo} />
          <Fact label="Address" value={header.address} />
          <Fact label="TIN" value={header.tin} />
        </View>

        <View style={s.table}>
          <View fixed>{row(Object.fromEntries(cols.map((c) => [c.key, c.label])), s.head)}</View>
          {lines.map((l) =>
            row(
              {
                no: l.no,
                name: l.name,
                idNo: l.idNo ?? "MISSING",
                gross: amount(l.gross),
                employee: amount(l.employee),
                coveredByEmployer: amount(l.coveredByEmployer),
                employer: amount(l.employer),
                ec: amount(l.ec),
                total: amount(l.total),
              },
              s.row,
              !l.idNo,
            ),
          )}
          {row(
            {
              no: "",
              name: `TOTAL · ${lines.length} ${plural(lines.length, "employee", "employees")}`,
              idNo: "",
              gross: total((l) => l.gross),
              employee: total((l) => l.employee),
              coveredByEmployer: total((l) => l.coveredByEmployer),
              employer: total((l) => l.employer),
              ec: total((l) => l.ec),
              total: total((l) => l.total),
            },
            s.total,
          )}
        </View>
        {missing ? (
          <Text style={s.note}>
            {missing} {plural(missing, "employee has", "employees have")} no {agency.idLabel} on record. Add it on the employee&apos;s page before filing.
          </Text>
        ) : null}
        <Text style={s.note}>From payslips saved when each cutoff was approved. File the list on the {agency.name} portal; this copy is for the records.</Text>

        {loans.length ? (
          <>
            <View style={s.titleRow} wrap={false}>
              <Text style={s.title}>{agency.name.toUpperCase()} LOAN PAYMENTS</Text>
              <Text style={s.meta}>For the month of {month}</Text>
            </View>
            <View style={s.table}>
              <View fixed>{row(Object.fromEntries(loanCols.map((c) => [c.key, c.label])), s.head, false, loanCols, "head")}</View>
              {loans.map((l) =>
                row({ no: l.no, name: l.name, idNo: l.idNo ?? "MISSING", loan: l.loan, taken: amount(l.taken), notTaken: amount(l.notTaken) }, s.row, !l.idNo, loanCols, `${l.no}-${l.loan}`),
              )}
              {row(
                {
                  no: "",
                  name: `TOTAL · ${loans.length} ${plural(loans.length, "payment", "payments")}`,
                  idNo: "",
                  loan: "",
                  taken: amount(loans.reduce((t, l) => t.plus(l.taken), new Decimal(0))),
                  notTaken: amount(loans.reduce((t, l) => t.plus(l.notTaken), new Decimal(0))),
                },
                s.total,
                false,
                loanCols,
              )}
            </View>
            <Text style={s.note}>Remit what was taken with the month&apos;s contributions. What wasn&apos;t taken isn&apos;t paid by the company: check it against the agency&apos;s next billing.</Text>
          </>
        ) : null}

        <View style={s.signatures} wrap={false}>
          <Signature label="Prepared by:" name={header.preparedBy} title="Payroll Administrator" />
          <Signature label="Approved by:" name={header.approvedBy} title="Proprietress" />
        </View>
      </Page>
    </Document>
  );
}

export type CertificatePage = {
  no: string;
  /** Last, first, middle, as BIR lists names. */
  name: string;
  tin: string | null;
  address: string | null;
  birthDate: string | null;
  minimumWageEarner: boolean;
  /** Items 9 and 10; null if never a minimum wage earner that year (PAY-21). */
  statutoryMinimumWage: { perDay: Decimal; perMonth: Decimal } | null;
  gross: Decimal;
  adjustments: Decimal;
  thirteenth: Decimal;
  /** Other benefits, unused leave past 12 days included: in gross or adjustments already (PAY-23). */
  otherBenefits: Decimal;
  nonTaxableThirteenth: Decimal;
  nonTaxableLeave: Decimal;
  /** A minimum wage earner's exempt pay, items 29 to 32 (PAY-21). */
  exempt: { minimumWage: Decimal; holiday: Decimal; overtime: Decimal; nightDifferential: Decimal };
  contributions: Decimal;
  taxable: Decimal;
  withheld: Decimal;
  previousTaxable: Decimal;
  previousWithheld: Decimal;
  taxDue: Decimal | null;
};

function Line({ label, value, sum = false }: { label: string; value: string; sum?: boolean }) {
  return (
    <View style={[s.line, sum ? s.lineSum : {}]} wrap={false}>
      <Text style={s.lineLabel}>{label}</Text>
      <Text style={s.lineAmount}>{value}</Text>
    </View>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.part} wrap={false}>
      <Text style={s.partHead}>{title}</Text>
      {children}
    </View>
  );
}

// The 2316's summary and details, worked out from the year's figures. Its line
// names follow the form; its item numbers differ between editions, so they're left off.
export function certificateLines(c: CertificatePage) {
  const zero = new Decimal(0);
  const grossComp = c.gross.plus(c.adjustments).plus(c.thirteenth);
  const nonTaxable = grossComp.minus(c.taxable);
  // Whatever non-taxable pay isn't one of the named lines, such as
  // non-taxable adjustments: the form's "salaries and other forms of compensation".
  const e = c.exempt;
  const otherNonTaxable = nonTaxable
    .minus(c.nonTaxableThirteenth)
    .minus(c.nonTaxableLeave)
    .minus(c.contributions)
    .minus(e.minimumWage.plus(e.holiday).plus(e.overtime).plus(e.nightDifferential));
  const taxableThirteenth = Decimal.max(c.thirteenth.plus(c.otherBenefits).minus(c.nonTaxableThirteenth), zero);
  return {
    grossComp,
    nonTaxable,
    otherNonTaxable,
    taxableThirteenth,
    taxableOther: c.taxable.minus(taxableThirteenth),
    grossTaxable: c.taxable.plus(c.previousTaxable),
    totalWithheld: c.withheld.plus(c.previousWithheld),
  };
}

/** The year's BIR 2316 figures, one worksheet page per employee, to check against the filled BIR forms. */
export function CertificateDocument({ year, pages, header }: { year: number; pages: CertificatePage[]; header: ReportHeader }) {
  const title = `BIR Form 2316 worksheet ${year}`;
  // The first page lists everyone, so the totals can be checked against the alphalist.
  const cols = [
    { key: "no", label: "No.", w: 12.5, left: true },
    { key: "name", label: "Employee (last, first, middle)", w: 27.5, left: true },
    { key: "tin", label: "TIN", w: 16, left: true },
    { key: "gross", label: "Gross compensation", w: 16 },
    { key: "taxable", label: "Taxable", w: 14 },
    { key: "withheld", label: "Tax withheld", w: 14 },
  ];
  const row = (c: Record<string, string>, style: Style) => (
    <View key={c.no || "total"} style={style} wrap={false}>
      {cols.map((col) => (
        <Text key={col.key} style={[s.cell, { width: `${col.w}%`, textAlign: "left" in col ? "left" : "right" }]}>{c[col.key]}</Text>
      ))}
    </View>
  );
  const sumOf = (pick: (c: CertificatePage) => Decimal) => amount(pages.reduce((t, c) => t.plus(pick(c)), new Decimal(0)));
  return (
    <Document title={title} author={header.company}>
      <Page size={[A4.width, A4.height]} style={s.page}>
        <Footer text={`${header.company} · ${title} · Generated ${header.generated}`} />
        <CompanyBlock name={header.company} style={{ company: s.company, address: s.address }} />
        <View style={s.titleRow}>
          <Text style={s.title}>BIR FORM 2316 WORKSHEETS</Text>
          <Text style={s.meta}>For the year {year}</Text>
        </View>
        <View style={s.table}>
          <View fixed>{row(Object.fromEntries(cols.map((c) => [c.key, c.label])), s.head)}</View>
          {pages.map((c) =>
            row({ no: c.no, name: c.name, tin: c.tin ?? "MISSING", gross: amount(certificateLines(c).grossComp), taxable: amount(c.taxable), withheld: amount(c.withheld) }, s.row),
          )}
          {row(
            {
              no: "",
              name: `TOTAL · ${pages.length} ${plural(pages.length, "employee", "employees")}`,
              tin: "",
              gross: sumOf((c) => certificateLines(c).grossComp),
              taxable: sumOf((c) => c.taxable),
              withheld: sumOf((c) => c.withheld),
            },
            s.total,
          )}
        </View>
        <Text style={s.note}>One worksheet per employee follows. From payslips saved when each cutoff was approved.</Text>
      </Page>
      {pages.map((c) => {
        const l = certificateLines(c);
        return (
          <Page key={c.no} size={[A4.width, A4.height]} style={s.page}>
            <Footer text={`${header.company} · ${title} · ${c.name} · Generated ${header.generated}`} />
            <View style={s.titleRow}>
              <Text style={s.title}>CERTIFICATE OF COMPENSATION PAYMENT / TAX WITHHELD</Text>
              <Text style={s.meta}>For the year {year}</Text>
            </View>
            <Text style={s.note}>Worksheet for BIR Form 2316. The filled BIR forms show the same figures; check them against this page.</Text>

            <Part title="Part I · Employee information">
              <View style={[s.facts, { marginTop: 0, padding: 4 }]}>
                <Fact label="Name" value={c.name} />
                <Fact label="TIN" value={c.tin} />
                <Fact label="Registered address" value={c.address} />
                <Fact label="Date of birth" value={c.birthDate} />
                <Fact label="Employee no." value={c.no} />
                <Fact label="Minimum wage earner" value={c.minimumWageEarner ? "Yes" : "No"} />
                <Fact label="Statutory minimum wage rate per day" value={c.statutoryMinimumWage && amount(c.statutoryMinimumWage.perDay)} />
                <Fact label="Statutory minimum wage rate per month" value={c.statutoryMinimumWage && amount(c.statutoryMinimumWage.perMonth)} />
              </View>
            </Part>

            <Part title="Part II · Employer information (present employer)">
              <View style={[s.facts, { marginTop: 0, padding: 4 }]}>
                <Fact label="Employer" value={header.registeredName || header.company} />
                <Fact label="TIN" value={header.tin} />
                <Fact label="Registered address" value={[header.address, header.zipCode].filter(Boolean).join(" ") || null} />
                <Fact label="RDO code" value={header.rdoCode} />
              </View>
            </Part>

            <Part title="Part IV-A · Summary">
              <Line label="Gross compensation income from present employer" value={amount(l.grossComp)} />
              <Line label="Less: total non-taxable/exempt compensation income from present employer" value={amount(l.nonTaxable)} />
              <Line label="Taxable compensation income from present employer" value={amount(c.taxable)} sum />
              <Line label="Add: taxable compensation income from previous employer" value={amount(c.previousTaxable)} />
              <Line label="Gross taxable compensation income" value={amount(l.grossTaxable)} sum />
              <Line label="Tax due" value={c.taxDue ? amount(c.taxDue) : "Worked out in December"} />
              <Line label="Taxes withheld by present employer" value={amount(c.withheld)} />
              <Line label="Taxes withheld by previous employer" value={amount(c.previousWithheld)} />
              <Line label="Total amount of taxes withheld as adjusted" value={amount(l.totalWithheld)} sum />
            </Part>

            <Part title="Part IV-B · Details of compensation income (present employer)">
              {c.minimumWageEarner && (
                <>
                  <Line label="Statutory minimum wage (MWE), less its contributions" value={amount(c.exempt.minimumWage)} />
                  <Line label="Holiday pay (MWE), holiday and rest-day premium included" value={amount(c.exempt.holiday)} />
                  <Line label="Overtime pay (MWE)" value={amount(c.exempt.overtime)} />
                  <Line label="Night shift differential (MWE)" value={amount(c.exempt.nightDifferential)} />
                </>
              )}
              <Line label="13th month pay and other benefits (up to ₱90,000)" value={amount(c.nonTaxableThirteenth)} />
              <Line label="De minimis benefits (unused leave paid out, up to 12 days)" value={amount(c.nonTaxableLeave)} />
              <Line label="SSS, PhilHealth and Pag-IBIG contributions (employee share)" value={amount(c.contributions)} />
              <Line label="Salaries and other forms of compensation" value={amount(l.otherNonTaxable)} />
              <Line label="Total non-taxable/exempt compensation income" value={amount(l.nonTaxable)} sum />
              <Line label="Basic salary and other taxable pay" value={amount(l.taxableOther)} />
              <Line label="Taxable 13th month pay and other benefits" value={amount(l.taxableThirteenth)} />
              <Line label="Total taxable compensation income" value={amount(c.taxable)} sum />
            </Part>

            <View style={s.signatures} wrap={false}>
              <Signature label="Employer or authorized agent:" name={header.approvedBy} title="Proprietress" />
              <Signature label="Employee:" name={c.name} title="Signature over printed name" />
            </View>
          </Page>
        );
      })}
    </Document>
  );
}

export type AnnexFLine = { name: string; tin: string | null; compensation: Decimal; taxDue: Decimal; withheld: Decimal };

/** Annex F (RR 11-2018; PAY-21): the employees qualified for substituted filing, certified under oath before a notary. */
export function AnnexFDocument({ year, lines, totals, header }: { year: number; lines: AnnexFLine[]; totals: { compensation: Decimal; taxDue: Decimal; withheld: Decimal }; header: ReportHeader }) {
  const cols = [
    { key: "seq", label: "", w: 6 },
    { key: "name", label: "Name of employee (last, first, middle)", w: 32, left: true },
    { key: "tin", label: "TIN", w: 17, left: true },
    { key: "compensation", label: "Amount of compensation", w: 16 },
    { key: "taxDue", label: "Tax due", w: 13 },
    { key: "withheld", label: "Tax withheld and remitted", w: 16 },
  ];
  const row = (c: Record<string, string>, style: Style, key: string, missing = false) => (
    <View key={key} style={style} wrap={false}>
      {cols.map((col) => (
        <Text key={col.key} style={[s.cell, { width: `${col.w}%`, textAlign: "left" in col ? "left" : "right" }, missing && col.key === "tin" ? s.missing : {}]}>{c[col.key]}</Text>
      ))}
    </View>
  );
  const missing = lines.filter((l) => !l.tin).length;
  return (
    <Document title={`Annex F ${year}`} author={header.company}>
      <Page size={[A4.width, A4.height]} style={s.page}>
        <Footer text={`${header.company} · Annex F for ${year} · Generated ${header.generated}`} />
        <CompanyBlock name={header.company} style={{ company: s.company, address: s.address }} />
        <View style={s.titleRow}>
          <Text style={[s.title, { flex: 1, paddingRight: 12 }]}>CERTIFIED LIST OF EMPLOYEES QUALIFIED FOR SUBSTITUTED FILING OF ITR</Text>
          <Text style={s.meta}>Annex F · For the year {year}</Text>
        </View>
        <View style={s.facts}>
          <Fact label="Employer" value={header.registeredName || header.company} />
          <Fact label="TIN" value={header.tin} />
          <Fact label="Address" value={[header.address, header.zipCode].filter(Boolean).join(" ") || null} />
          <Fact label="RDO code" value={header.rdoCode} />
        </View>

        <View style={s.table}>
          <View fixed>{row(Object.fromEntries(cols.map((c) => [c.key, c.label])), s.head, "head")}</View>
          {lines.map((l, i) =>
            row(
              { seq: String(i + 1), name: l.name, tin: l.tin ?? "MISSING", compensation: amount(l.compensation), taxDue: amount(l.taxDue), withheld: amount(l.withheld) },
              s.row,
              String(i),
              !l.tin,
            ),
          )}
          {row(
            {
              seq: "",
              name: `TOTAL · ${lines.length} ${plural(lines.length, "employee", "employees")}`,
              tin: "",
              compensation: amount(totals.compensation),
              taxDue: amount(totals.taxDue),
              withheld: amount(totals.withheld),
            },
            s.total,
            "total",
          )}
        </View>
        {missing ? (
          <Text style={s.note}>
            {missing} {plural(missing, "employee has", "employees have")} no TIN on record. Add it on the employee&apos;s page before the notary signs.
          </Text>
        ) : null}

        <View wrap={false}>
          <Text style={[s.note, { marginTop: 14, lineHeight: 1.4 }]}>
            I declare, under the penalties of perjury, that this list was made in good faith, verified by me, and to the best of my knowledge and belief is true and correct, under the National Internal Revenue Code, as amended, and the regulations issued under it.
          </Text>
          <View style={s.signatures}>
            <Signature label="Certified by:" name={header.approvedBy} title="Signature over printed name of employer or authorized agent" />
            <View style={s.signature} />
          </View>
          <Text style={[s.note, { marginTop: 22, lineHeight: 1.6 }]}>
            SUBSCRIBED AND SWORN to before me this ______ day of ________________, ________, affiant exhibiting to me competent evidence of identity ________________________ issued at ________________ on ________________.
          </Text>
          <View style={s.signatures}>
            <View style={s.signature}>
              <Text>Doc. No. ______</Text>
              <Text>Page No. ______</Text>
              <Text>Book No. ______</Text>
              <Text>Series of ______</Text>
            </View>
            <Signature label="" name={null} title="Notary Public" />
          </View>
        </View>
      </Page>
    </Document>
  );
}

export type YearEndListLine = { stockroom: "Office" | "Materials"; item: string; unit: string; quantity: string; unitCost: string | null; totalCost: string };

/** INV-20: the Year-end list for BIR: each stockroom's items with stock at Dec 31, its total and the grand total. */
export function YearEndListDocument({ year, lines, totals, savedBy, header }: {
  year: number;
  lines: YearEndListLine[];
  totals: { Office: string; Materials: string; all: string };
  savedBy: string;
  header: ReportHeader;
}) {
  const cols = [
    { key: "item", label: "Item", w: 44, left: true },
    { key: "unit", label: "Unit", w: 12, left: true },
    { key: "quantity", label: "Quantity", w: 13 },
    { key: "unitCost", label: "Unit cost", w: 14 },
    { key: "totalCost", label: "Total cost", w: 17 },
  ];
  const row = (c: Record<string, string>, style: Style, key: string) => (
    <View key={key} style={style} wrap={false}>
      {cols.map((col) => (
        <Text key={col.key} style={[s.cell, { width: `${col.w}%`, textAlign: col.left ? "left" : "right" }]}>{c[col.key]}</Text>
      ))}
    </View>
  );
  const title = `Year-end inventory list · Dec 31, ${year}`;
  return (
    <Document title={title} author={header.company}>
      <Page size={[A4.width, A4.height]} style={s.page}>
        <Footer text={`${header.company} · ${title} · Generated ${header.generated}`} />
        <CompanyBlock name={header.company} style={{ company: s.company, address: s.address }} />
        <View style={s.titleRow}>
          <Text style={s.title}>INVENTORY LIST</Text>
          <Text style={s.meta}>As of December 31, {year}</Text>
        </View>
        <View style={s.facts}>
          <Fact label="Taxpayer" value={header.registeredName || header.company} />
          <Fact label="TIN" value={header.tin} />
          <Fact label="Address" value={header.address} />
          <Fact label="Costing" value="Moving weighted average" />
        </View>
        {(["Materials", "Office"] as const).map((room) => (
          <View key={room} style={s.table}>
            <Text style={[s.title, { fontSize: 9, marginBottom: 3 }]}>{room.toUpperCase()} STOCKROOM</Text>
            <View fixed>{row(Object.fromEntries(cols.map((c) => [c.key, c.label])), s.head, "head")}</View>
            {lines.filter((l) => l.stockroom === room).toSorted((a, b) => a.item.localeCompare(b.item)).map((l, i) =>
              row({
                item: l.item, unit: l.unit, quantity: Number(l.quantity).toLocaleString("en-US", { maximumFractionDigits: 2 }),
                unitCost: l.unitCost ? formatUnitCost(l.unitCost).replace("₱", "") : "—", totalCost: amount(new Decimal(l.totalCost)),
              }, s.row, `${room}-${i}`),
            )}
            {row({ item: `${room.toUpperCase()} TOTAL`, unit: "", quantity: "", unitCost: "", totalCost: amount(new Decimal(totals[room])) }, s.total, `${room}-total`)}
          </View>
        ))}
        <View style={s.table}>
          {row({ item: "GRAND TOTAL", unit: "", quantity: "", unitCost: "", totalCost: amount(new Decimal(totals.all)) }, s.total, "grand")}
        </View>
        <Text style={s.note}>Unit cost is each item&apos;s moving weighted average at Dec 31, shown to the centavo. This list never changes once saved.</Text>
        <View style={s.signatures} wrap={false}>
          <Signature label="Prepared by:" name={savedBy} title="Procurement Head" />
          <Signature label="Approved by:" name={header.approvedBy} title="Proprietress" />
        </View>
      </Page>
    </Document>
  );
}
