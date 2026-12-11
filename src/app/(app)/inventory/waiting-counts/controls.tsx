"use client";

import { useState, useTransition } from "react";
import { btnOutline, btnPrimary } from "@/components/ui";
import type { FormResult } from "@/lib/forms";
import { decideCount } from "./actions";

export function DecideButtons({ id, item }: { id: string; item: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FormResult | null>(null);
  const decide = (approve: boolean) => start(async () => setResult(await decideCount(id, approve)));

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={() => decide(false)} className={btnOutline} aria-label={`Refuse the count of ${item}`}>Refuse</button>
        <button type="button" disabled={pending} onClick={() => decide(true)} className={btnPrimary} aria-label={`Approve the count of ${item}`}>Approve</button>
      </div>
      {result?.error ? <p role="alert" className="max-w-64 text-right text-xs text-danger">{result.error}</p> : null}
    </div>
  );
}
