"use client";

import { useEffect, useRef } from "react";
import { Add, Archive, AttachFile, Block, Build, CheckCircle, Checklist, Close, Edit as EditIcon, Undo, Warning } from "@material-symbols-svg/react/w300";
import { MetaLine } from "@/components/meta-line";
import { Status, type StatusTone } from "@/components/status";
import { btnOutline, btnSecondary, nameLink } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { formatKm, isVehicle, maintenanceFileUrl, type Equipment, type EquipmentHistory, type Mark } from "@/lib/maintenance";
import { formatPeso } from "@/lib/money";
import { EquipmentPhoto, Flags } from "./equipment-carousel";
import type { Access, Edit } from "./maintenance-form";

const iconProps = { width: 16, height: 16, strokeWidth: 1.5, "aria-hidden": true } as const;
const markTone: Record<Mark, StatusTone> = { Done: "green", "Not done": "amber", "Found a problem": "amber", "Not applicable": "grey" };

export function Details({ item, history, today, access, close, edit, reload, loadError }: {
  item: Equipment; history?: EquipmentHistory; today: string; access: Access; close: () => void;
  edit: (value: Edit) => void; reload: () => void; loadError?: string;
}) {
  const repaired = item.lastRepair;
  const problems = history?.problems.filter((problem) => !problem.closed) ?? [];
  const closed = history?.problems.filter((problem) => problem.closed) ?? [];
  const facts = [
    ["Last repair", repaired ? formatDate(repaired) : "No repairs logged"],
    ["Next maintenance", item.due ? formatDate(item.due) : "Not scheduled"],
    ["Availability", item.unavailable ? "Out of service" : "In service"],
    ...(isVehicle(item.category) ? [
      ["Fuel type", item.fuel ?? "Not set"],
      ["Latest reading", item.latestKm === null ? "No reading" : formatKm(item.latestKm)],
      ["Next-due mileage", item.nextKm === null ? "Not set" : formatKm(item.nextKm)],
    ] : []),
  ];
  return (
    <div className="px-4 pt-5 pb-20 sm:px-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words font-display text-2xl font-extrabold text-heading">{item.name}</h2>
          <MetaLine className="mt-0.5 text-sm text-slate" items={[item.category, item.identifier, item.model, item.location]} />
        </div>
        <button type="button" className={`${btnSecondary} shrink-0 px-2`} onClick={close} aria-label="Close equipment details"><Close {...iconProps} /></button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {item.archived ? <span className="rounded bg-copy-2 px-1.5 py-0.5 text-xs font-medium">Archived</span> : null}
        <Flags item={item} today={today} />
      </div>

      {item.photoPath ? <EquipmentPhoto name={item.name} path={item.photoPath} className="mt-4 aspect-[4/3] max-w-72 rounded-md" /> : null}
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-y border-hairline py-3 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}><dt className="text-xs text-slate">{label}</dt><dd className="mt-0.5 text-sm font-semibold text-ink">{value}</dd></div>
        ))}
      </dl>

      <div className="my-3 flex flex-wrap gap-x-2 gap-y-2">
        {item.archived ? (
          access.archive ? <button type="button" className={btnOutline} onClick={() => edit({ mode: "Restore equipment" })}><Undo {...iconProps} /> Restore equipment</button> : null
        ) : (
          <>
            {access.edit ? (
              <>
                <button type="button" className={btnOutline} disabled={!history} onClick={() => edit({ mode: "Log service" })}><Build {...iconProps} /> Log service</button>
                <button type="button" className={btnSecondary} onClick={() => edit({ mode: "Edit equipment" })}><EditIcon {...iconProps} /> Edit equipment</button>
                <button type="button" className={btnSecondary} onClick={() => edit({ mode: item.unavailable ? "Put back in service" : "Mark out of service" })}>{item.unavailable ? <CheckCircle {...iconProps} /> : <Block {...iconProps} />} {item.unavailable ? "Put back in service" : "Mark out of service"}</button>
              </>
            ) : null}
            {access.archive ? <button type="button" className={btnSecondary} onClick={() => edit({ mode: "Archive equipment" })}><Archive {...iconProps} /> Archive</button> : null}
          </>
        )}
      </div>

      {!history ? (
        loadError ? <div role="alert" className="mt-4 text-sm text-danger">{loadError} <button type="button" className={btnSecondary} onClick={reload}>Try again</button></div>
          : <p role="status" className="mt-4 text-sm text-slate">Loading service history…</p>
      ) : (
        <>
      <section aria-label="Open problems" className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2">
          <h3 className="font-semibold text-ink">Open problems <span className="ml-1 text-sm font-normal text-slate">{problems.length}</span></h3>
          {item.archived || !access.create ? null : <button type="button" className={btnSecondary} onClick={() => edit({ mode: "Report problem" })}><Add {...iconProps} /> Report problem</button>}
        </div>
        {problems.length ? (
          <ul className="divide-y divide-hairline">
            {problems.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                <span className="flex min-w-0 items-start gap-2"><Warning {...iconProps} className="shrink-0 text-danger" /> <span className="break-words">{p.description}</span></span>
                {item.archived || !access.edit ? null : <button type="button" className={`${btnSecondary} shrink-0`} onClick={() => edit({ mode: "Close report", problem: p.id })}>Close report</button>}
              </li>
            ))}
          </ul>
        ) : <p className="py-3 text-sm text-slate">No open problems.</p>}
        {closed.length ? (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-link">Closed reports ({closed.length})</summary>
            <ul className="mt-1 divide-y divide-hairline">
              {closed.map((p) => <li key={p.id} className="py-2">{p.description}<span className="block text-xs text-slate">{p.closed}</span></li>)}
            </ul>
          </details>
        ) : null}
      </section>

      <section aria-label="Service history" className="mt-7">
        <h3 className="border-b border-hairline pb-2 font-semibold text-ink">Service history</h3>
        {history.service.length ? (
          <ol className="divide-y divide-hairline">
            {history.service.map((entry) => (
              <li key={entry.id} className="py-3">
                <div className="flex flex-wrap justify-between gap-x-2 text-sm">
                  <div className="font-semibold text-ink">{[entry.type, entry.pmsKm ? `${formatKm(entry.pmsKm)} service` : "", entry.km === null ? "" : formatKm(entry.km)].filter(Boolean).join(" · ")}</div>
                  <time dateTime={entry.date} className="text-slate">{formatDate(entry.date)}</time>
                </div>
                <p className="mt-0.5 break-words text-sm">{entry.description}</p>
                {entry.shop || entry.cost ? <MetaLine className="mt-0.5 text-sm text-slate" items={[entry.shop, entry.cost ? formatPeso(entry.cost) : ""]} /> : null}
                {entry.checklist.length ? (
                  <details className="mt-1.5 text-sm">
                    <summary className="cursor-pointer text-link">Checklist ({entry.checklist.filter((row) => row.mark === "Done").length} of {entry.checklist.length} done)</summary>
                    <ul className="mt-1 divide-y divide-hairline">
                      {entry.checklist.map((row) => {
                        const problem = row.problem ? history.problems.find((p) => p.id === row.problem) : undefined;
                        return (
                          <li key={row.position} className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
                            <span>{row.task} · {row.action}</span>
                            <Status tone={markTone[row.mark]} icon={row.mark === "Found a problem" ? Warning : undefined}>{row.mark}</Status>
                            {problem ? <span className="w-full text-xs text-slate">Problem: {problem.description}{problem.closed ? ` (${problem.closed})` : ""}</span> : null}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ) : null}
                {entry.receipts.length ? (
                  <ul className="mt-2 text-sm">
                    {entry.receipts.map((file) => (
                      <li key={file.id} className="flex flex-wrap items-center gap-x-2">
                        <a href={maintenanceFileUrl(file.path)} target="_blank" rel="noopener noreferrer" className={`${nameLink} inline-flex max-w-full items-center gap-1 break-all`}><AttachFile {...iconProps} className="shrink-0" /> {file.name}</a>
                        {item.archived || !access.edit ? null : <button type="button" className={btnSecondary} onClick={() => edit({ mode: "Replace receipt", entry, receipt: file })}>Replace</button>}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {item.archived || !access.edit ? null : (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <button type="button" className={btnSecondary} onClick={() => edit({ mode: "Edit service", entry })}><EditIcon {...iconProps} /> Edit service</button>
                    {entry.checklist.length ? <button type="button" className={btnSecondary} onClick={() => edit({ mode: "Correct checklist", entry })}><Checklist {...iconProps} /> Correct checklist</button> : null}
                    <button type="button" className={btnSecondary} onClick={() => edit({ mode: "Attach receipts", entry })}><AttachFile {...iconProps} /> Attach receipts</button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        ) : <p className="py-3 text-sm text-slate">No service logged.</p>}
      </section>
        </>
      )}
    </div>
  );
}

export function DetailsDrawer({ children, label, onClose }: {
  children: React.ReactNode; label: string; onClose: () => void;
}) {
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    function position() {
      if (!dialog) return;
      if (dialog.open) dialog.close();
      if (!desktop.matches) dialog.showModal();
      else dialog.show();
    }
    position();
    desktop.addEventListener("change", position);
    return () => {
      desktop.removeEventListener("change", position);
      if (dialog.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={drawer}
      aria-label={label}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.currentTarget.matches(":modal")) onClose();
      }}
      className="fixed inset-y-0 right-0 left-auto z-30 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto border-0 bg-surface text-ink lg:w-[35rem] lg:border-l lg:border-hairline lg:shadow-float"
    >
      {children}
    </dialog>
  );
}
