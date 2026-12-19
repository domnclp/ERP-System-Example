"use client";

import { useRouter } from "next/navigation";
import { DateRangePicker, type DateRange } from "@/components/date-range-picker";

// The dates live in the address, so the server loads those days. The table's
// search and filters in the address are kept.
export function LogDates({ range, today }: { range: DateRange; today: string }) {
  const router = useRouter();
  return (
    <DateRangePicker
      outline
      noClear
      value={range}
      today={today}
      max={today}
      onChange={({ start, end }) => {
        const p = new URLSearchParams(location.search);
        p.set("from", start);
        p.set("to", end);
        p.delete("page");
        router.replace(`/audit-log?${p}`);
      }}
    />
  );
}
