"use client";

import { EmptyState } from "@/components/page-header";
import { btnSecondary } from "@/components/ui";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <EmptyState title="Couldn't load this page">
      <button type="button" onClick={retry} className={btnSecondary}>Try again</button>
    </EmptyState>
  );
}
