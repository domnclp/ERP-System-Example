import { Suspense } from "react";
import { getCurrentAdmin } from "@/lib/auth";
import { visibleChapters } from "@/lib/help";
import { HelpContents } from "./contents";
import "./reading.css";

// Help's frame (SYS-11): the contents on the left, the page beside it.
export default function HelpLayout({ children }: LayoutProps<"/help">) {
  return (
    <div className="grid max-w-6xl gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <Suspense fallback={<div className="h-10 lg:h-72" />}>
        <Contents />
      </Suspense>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

async function Contents() {
  const me = await getCurrentAdmin();
  return <HelpContents chapters={visibleChapters(me.can)} />;
}
