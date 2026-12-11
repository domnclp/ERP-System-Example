import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { getCurrentAdmin } from "@/lib/auth";
import { helpHref, visibleChapters } from "@/lib/help";

export const metadata: Metadata = {
  title: "Help · Acme Enterprises",
};

// SYS-11: every chapter the admin can see, with its pages.
export default function HelpPage() {
  return (
    <>
      <PageHeader title="Help" sub="How-to pages for each part of the system, step by step." />
      <Suspense fallback={<div className="h-72" />}>
        <Chapters />
      </Suspense>
    </>
  );
}

async function Chapters() {
  const chapters = visibleChapters((await getCurrentAdmin()).can);
  if (!chapters.length) return <EmptyState title="There's no help for your access yet">Ask the Super Admin if you need it.</EmptyState>;

  return (
    <div className="help-prose space-y-8">
      {chapters.map((c) => (
        <section key={c.slug} id={c.slug} aria-labelledby={`${c.slug}-h`} className="scroll-mt-8">
          <h2 id={`${c.slug}-h`} className="text-lg font-bold text-ink">{c.title}</h2>
          <ul className="mt-3 max-w-[68ch] space-y-4">
            {c.pages.map((p) => (
              <li key={p.slug}>
                <Link href={helpHref(c, p)} className="font-medium text-link underline">{p.title}</Link>
                <span className="mt-1 block">{p.summary}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
