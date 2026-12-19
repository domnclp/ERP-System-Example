import "server-only";
import { sum } from "@/lib/money";
import { alphalistCard, annexFCard, certificateCard, thirteenthMonthCard } from "@/lib/report-cards";
import { createClient } from "@/lib/supabase/server";
import { loadThirteenthMonth } from "../../yearly-data";
import { loadAnnexF } from "../annex-f/data";
import { loadCertificates, loadCutoffFact, loadDownloads } from "../report-data";

// 13th-month pay, BIR 2316, the alphalist and Annex F for one year (PAY-8,
// PAY-21): their cards for Reports & Exports and the year-end screen's tabs,
// and the figures they come from.
export async function loadYearEnd(year: number, today: string, canExport: boolean) {
  const december = `${year}-12-01`;
  const supabase = await createClient();
  const { data } = await supabase.from("cutoffs").select("id, status, half").is("archived_at", null).eq("pay_month", december);
  const find = (half: string) => data?.find((c) => c.half === half);
  const [thirteenth, certificates, annex, downloads, decemberFirst, decemberSecond] = await Promise.all([
    loadThirteenthMonth(year),
    loadCertificates(year),
    loadAnnexF(year),
    loadDownloads(`${year}-01-01`),
    loadCutoffFact(find("first")),
    loadCutoffFact(find("month_end")),
  ]);
  const missingTins = certificates.rows.filter((r) => !r.employee.tin).length;
  const cards = {
    "13th-month": thirteenthMonthCard({
      year,
      today,
      decemberFirst,
      employees: thirteenth.rows.length,
      amount: sum(thirteenth.rows.map((r) => r.due)),
      paidOn: thirteenth.paidOn,
      downloads: downloads.thirteenth_month ?? [],
      canExport,
    }),
    "bir-2316": certificateCard({
      year,
      today,
      decemberSecond,
      employees: certificates.rows.length,
      withheld: sum(certificates.rows.map((r) => r.withheld)),
      missingTins,
      downloads: downloads.bir_2316 ?? [],
      canExport,
    }),
    alphalist: alphalistCard({
      year,
      today,
      decemberSecond,
      employees: certificates.rows.length,
      missingTins,
      downloads: downloads.alphalist ?? [],
      canExport,
    }),
    "annex-f": annexFCard({
      year,
      today,
      decemberSecond,
      employees: annex.employees,
      qualified: annex.qualified.length,
      missingTins: annex.missingTins,
      downloads: downloads.annex_f ?? [],
      canExport,
    }),
  };
  return { cards, thirteenth, certificates, annex, decemberApproved: Boolean(decemberSecond?.approved) };
}
