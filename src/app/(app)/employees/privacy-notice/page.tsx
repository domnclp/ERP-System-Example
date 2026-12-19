import { Suspense } from "react";
import type { Metadata } from "next";
import { Print } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { BrandMark } from "@/components/brand-mark";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnPrimary, card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { NOTICE_SIGNATURES, NOTICE_TITLE, PRIVACY_NOTICE, type NoticeText } from "@/lib/privacy-notice";

export const metadata: Metadata = {
  title: "Privacy notice · Example ERP",
};

export default function PrivacyNoticePage() {
  return (
    <div className="mx-auto max-w-3xl">
      <BackLink href="/employees">Employees</BackLink>
      <Suspense fallback={<><PageHeader title="Privacy notice" /><div className={`${card} h-96`} /></>}>
        <Notice />
      </Suspense>
    </div>
  );
}

// REC-9: each employee signs a printed copy before their record is entered.
async function Notice() {
  const me = await getCurrentAdmin();
  if (!me.can("employees", "view")) {
    return <EmptyState title="You don't have access to Employees">Ask the Super Admin if you need it.</EmptyState>;
  }
  return (
    <>
      <PageHeader
        title="Privacy notice"
        sub="Print one for each new employee to sign before their record is entered. Keep the paper in their 201 file and a scan in the Privacy notices Shared Drive."
        actions={
          <a href="/employees/privacy-notice/pdf" target="_blank" className={btnPrimary}>
            <Print width={16} height={16} aria-hidden="true" />
            Print
          </a>
        }
      />
      {/* A white sheet, so the screen reads like the paper the employee signs. */}
      <article className="space-y-10 rounded-lg border border-hairline bg-surface px-6 py-10 text-sm leading-relaxed text-ink sm:px-16 sm:py-14">
        <header className="flex flex-col items-center gap-3 text-center">
          <BrandMark size={48} tone="dark" />
          <p className="text-xs font-semibold uppercase tracking-wider text-slate">Example ERP</p>
          <h2 className="text-lg font-bold text-heading">
            {NOTICE_TITLE.split(" / ").map((t) => <span key={t} className="block">{t}</span>)}
          </h2>
        </header>
        <Language text={PRIVACY_NOTICE.tl} lang="tl" />
        <Language text={PRIVACY_NOTICE.en} lang="en" />
        <section className="space-y-5 border-t border-rule pt-8">
          <h3 className="text-base font-semibold text-heading">{NOTICE_SIGNATURES.heading}</h3>
          {NOTICE_SIGNATURES.blocks.map((b) => (
            <div key={b.heading} className="space-y-1.5 rounded-lg border border-hairline p-5">
              <h4 className="font-semibold">{b.heading}</h4>
              {b.text.map((t, i) => <p key={t} lang={i === 0 ? "tl" : undefined}>{t}</p>)}
              <div className="flex flex-wrap gap-x-6 gap-y-8 pt-8 text-xs text-slate">
                <p className="flex-[2_1_16rem] border-t border-line-strong pt-1.5">{NOTICE_SIGNATURES.signLine}</p>
                <p className="flex-[1_1_8rem] border-t border-line-strong pt-1.5">{NOTICE_SIGNATURES.date}</p>
              </div>
            </div>
          ))}
        </section>
      </article>
    </>
  );
}

function Language({ text, lang }: { text: NoticeText; lang: string }) {
  return (
    <section lang={lang} className="space-y-5">
      <h3 className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-slate">
        {text.language}
        <span aria-hidden="true" className="h-px flex-1 bg-rule" />
      </h3>
      {text.sections.map((sec) => (
        <div key={sec.heading} className="space-y-2">
          <h4 className="text-base font-semibold text-heading">{sec.heading}</h4>
          {sec.items && (
            <ul className="list-disc space-y-1.5 pl-5">
              {sec.items.map((i) => (
                <li key={i.label}>
                  <strong>{i.label}:</strong> {i.text}
                </li>
              ))}
            </ul>
          )}
          {sec.paras?.map((p) => <p key={p}>{p}</p>)}
        </div>
      ))}
    </section>
  );
}
