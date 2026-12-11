import { Suspense } from "react";
import { NavTrail } from "@/components/back-link";
import { Sidebar } from "./sidebar";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="app-ground flex min-h-dvh flex-1 flex-col lg:flex-row">
      {/* The first Tab stop: past the navigation to the page itself. */}
      <a
        href="#main"
        className="fixed top-3 left-3 z-50 -translate-y-24 rounded-md bg-surface px-3 py-2 text-sm font-medium text-link shadow-float focus:translate-y-0"
      >
        Skip to content
      </a>
      <Suspense
        fallback={
          <>
            <div className="h-13 border-b border-hairline bg-surface lg:hidden" />
            <div className="hidden w-16 shrink-0 lg:block" />
          </>
        }
      >
        <Sidebar />
      </Suspense>
      <Suspense fallback={null}>
        <NavTrail />
      </Suspense>
      {/* Focusable only as the skip link's target, so it takes no ring. */}
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none px-4 pt-5 pb-12 sm:px-6 lg:p-8">{children}</main>
    </div>
  );
}
