"use client";

import { useEffect, useRef, useState } from "react";
import { AddPhotoAlternate, ChevronLeft, ChevronRight } from "@material-symbols-svg/react/w300";
import { MetaLine } from "@/components/meta-line";
import { btnOutline, btnSecondary } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { equipmentStatuses, maintenanceFileUrl, type Equipment } from "@/lib/maintenance";

const iconProps = { width: 16, height: 16, strokeWidth: 1.5, "aria-hidden": true } as const;

export function EquipmentCarousel({ rows, selected, today, select, editPhoto }: { rows: Equipment[]; selected: string | null; today: string; select: (item: Equipment, trigger: HTMLElement) => void; editPhoto?: (row: Equipment) => void }) {
  const track = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  function measure() {
    const list = track.current;
    if (list) setEdges({ start: list.scrollLeft < 2, end: list.scrollLeft + list.clientWidth >= list.scrollWidth - 2 });
  }

  useEffect(() => {
    const list = track.current;
    if (!list) return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    measure();
    return () => observer.disconnect();
  }, [rows.length]);

  function advance(direction: number) {
    const list = track.current;
    const card = list?.firstElementChild;
    if (!list || !card) return;
    const gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0;
    list.scrollBy({
      left: direction * (card.getBoundingClientRect().width + gap),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  return (
    <section aria-label="Equipment photo carousel" className="mt-5" onKeyDown={(event) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        advance(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Equipment</h2>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous equipment card" disabled={edges.start} className={btnOutline} onClick={() => advance(-1)}><ChevronLeft {...iconProps} /></button>
          <button type="button" aria-label="Next equipment card" disabled={edges.end} className={btnOutline} onClick={() => advance(1)}><ChevronRight {...iconProps} /></button>
        </div>
      </div>
      <ul ref={track} aria-label="Equipment cards" onScroll={measure} className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pb-3">
        {rows.map((row) => {
          const repaired = row.lastRepair;
          return (
            <li key={row.id} className="flex w-[88%] min-w-0 shrink-0 snap-start flex-col overflow-hidden rounded-lg border border-hairline bg-card sm:w-[47%] xl:w-[31.5%] 2xl:w-[24%]">
              <EquipmentPhoto name={row.name} path={row.photoPath} className="aspect-[4/3] max-h-64" />
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div>
                  <h3 className="break-words text-base font-semibold text-ink">{row.name}</h3>
                  <MetaLine className="mt-0.5 text-sm text-slate" items={[row.category, row.identifier, row.location]} />
                </div>
                <div className="min-h-6"><Flags item={row} today={today} /></div>
                <dl className="grid grid-cols-2 gap-2 border-y border-hairline py-2.5">
                  <div><dt className="text-xs text-slate">Last repair</dt><dd className="mt-0.5 text-sm font-medium">{repaired ? formatDate(repaired) : "No repairs logged"}</dd></div>
                  <div><dt className="text-xs text-slate">Next maintenance</dt><dd className="mt-0.5 text-sm font-medium">{row.due ? formatDate(row.due) : "Not scheduled"}</dd></div>
                </dl>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-1">
                  <button type="button" aria-label={`Open details for ${row.name}`} aria-current={selected === row.id ? "true" : undefined} className={btnOutline} onClick={(event) => select(row, event.currentTarget)}>Open details <ChevronRight {...iconProps} /></button>
                  {row.archived || !editPhoto ? null : <button type="button" aria-label={`Edit photo for ${row.name}`} className={btnSecondary} onClick={() => editPhoto(row)}><AddPhotoAlternate {...iconProps} /> {row.photoPath ? "Change photo" : "Add photo"}</button>}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Flags({ item, today }: { item: Equipment; today: string }) {
  const flags = equipmentStatuses(item, today).filter((label) => label && label !== "Not scheduled");
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {flags.map((label) => <span key={label} className={`rounded px-1.5 py-0.5 text-xs font-medium ${label === "Needs repair" || label === "Overdue" ? "bg-danger-bg text-danger" : label === "Out of service" ? "bg-copy-2 text-ink" : "bg-notice-bg text-notice-ink"}`}>{label}</span>)}
    </span>
  );
}

export function EquipmentPhoto({ name, path, file, className }: { name: string; path?: string | null; file?: File | null; className: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (!element || !file) return;
    const url = URL.createObjectURL(file);
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className={`relative grid place-items-center overflow-hidden bg-copy-2 text-slate ${className}`}>
      {path || file ? (
        // eslint-disable-next-line @next/next/no-img-element -- Protected files and local previews use the original URL.
        <img ref={image} src={path ? maintenanceFileUrl(path) : undefined} alt={`Photo of ${name}`} loading="lazy" className="absolute inset-0 size-full object-cover" />
      ) : (
        <span className="flex flex-col items-center gap-2 text-sm">
          <AddPhotoAlternate width={28} height={28} aria-hidden="true" /> No photo
        </span>
      )}
    </div>
  );
}
