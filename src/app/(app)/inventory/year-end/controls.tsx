"use client";

import { useConfirm } from "@/components/confirm-dialog";
import { btnPrimary } from "@/components/ui";
import { saveYearEndList, type ShownLine } from "./actions";

// INV-20: saving closes the year, so it asks first. A refusal shows in the dialog.
export function SaveYearEndListButton({ year, lines }: { year: number; lines: ShownLine[] }) {
  const [dialog, confirm] = useConfirm();
  const save = () => confirm({
    title: `Save the Year-end list for ${year}?`,
    body: `The list never changes once saved. Saving closes ${year}: no movement dated on or before Dec 31, ${year} can be added, changed or cancelled after this.`,
    confirmLabel: "Save and close the year",
    pendingLabel: "Saving…",
    run: async () => (await saveYearEndList({ year, lines })).error,
  });
  return (
    <>
      <button type="button" onClick={save} className={btnPrimary}>Save the year-end list</button>
      {dialog}
    </>
  );
}
