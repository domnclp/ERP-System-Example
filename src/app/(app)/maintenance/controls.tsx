"use client";

import { useRef, useState } from "react";
import { Add, Archive, Search } from "@material-symbols-svg/react/w300";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnPrimary, btnSecondary } from "@/components/ui";
import { attention, equipmentStatuses, type Equipment, type EquipmentHistory } from "@/lib/maintenance";
import { equipmentHistory } from "./actions";
import { EquipmentCarousel } from "./equipment-carousel";
import { Details, DetailsDrawer } from "./equipment-details";
import { CategoryOptions, MaintenanceForm, type Access, type Edit } from "./maintenance-form";

const iconProps = { width: 16, height: 16, strokeWidth: 1.5, "aria-hidden": true } as const;

export function MaintenanceControls({ items, today, access }: { items: Equipment[]; today: string; access: Access }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [archived, setArchived] = useState(false);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [details, setDetails] = useState<{ id: string; history?: EquipmentHistory; error?: string }>();
  const request = useRef(0);
  const opener = useRef<HTMLElement>(null);
  const visible = items.filter((item) =>
    item.archived === archived &&
    (!category || item.category === category) &&
    (!status || equipmentStatuses(item, today).includes(status)) &&
    [item.name, item.model, item.identifier, item.location].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  ).sort((a, b) => attention(a, today) - attention(b, today) || (a.due ?? "9999").localeCompare(b.due ?? "9999") || a.name.localeCompare(b.name));
  const item = items.find((row) => row.id === selected);
  const formItem = edit?.mode === "Add equipment" ? undefined
    : edit?.equipmentId ? items.find((row) => row.id === edit.equipmentId) : item;
  const activeDetails = details?.id === selected ? details : undefined;

  async function load(id: string) {
    const version = ++request.current;
    setDetails({ id });
    try {
      const result = await equipmentHistory(id);
      if (version === request.current) setDetails({ id, ...result });
    } catch {
      if (version === request.current) setDetails({ id, error: "Couldn't load equipment history. Try again." });
    }
  }

  function select(row: Equipment, trigger: HTMLElement) {
    opener.current = trigger;
    setSelected(row.id);
    void load(row.id);
  }

  function closeDetails() {
    request.current++;
    setSelected(null);
    requestAnimationFrame(() => {
      if (opener.current?.isConnected) opener.current.focus();
    });
  }

  function showArchive(next: boolean) {
    setArchived(next);
    closeDetails();
    setSearch("");
    setCategory("");
    setStatus("");
  }

  function saved(id: string) {
    setEdit(null);
    if (edit?.mode === "Add equipment" || edit?.mode === "Archive equipment" || edit?.mode === "Restore equipment") {
      showArchive(edit.mode === "Archive equipment");
      setSelected(id);
      void load(id);
    } else if (id === selected) {
      void load(id);
    }
  }

  return (
    <>
      <PageHeader title="Maintenance" actions={access.create ? (
        <button type="button" className={btnPrimary} onClick={() => setEdit({ mode: "Add equipment" })}><Add {...iconProps} /> Add equipment</button>
      ) : undefined} />
      <div className="flex flex-wrap items-center gap-2 border-b border-hairline pb-3">
        <button type="button" className={`${btnSecondary} aria-pressed:bg-copy-2 aria-pressed:text-ink`} aria-pressed={!archived} onClick={() => showArchive(false)}>Active</button>
        <button type="button" className={`${btnSecondary} aria-pressed:bg-copy-2 aria-pressed:text-ink`} aria-pressed={archived} onClick={() => showArchive(true)}><Archive {...iconProps} /> Archived</button>
        <span className="ml-1 text-sm text-slate">{visible.length} {visible.length === 1 ? "unit" : "units"}</span>
        <div className="grid w-full grid-cols-2 gap-2 md:ml-auto md:flex md:w-auto">
          <label className="relative col-span-2">
            <Search {...iconProps} className="pointer-events-none absolute top-2.5 left-2.5 text-slate" />
            <input aria-label="Search equipment" value={search} onChange={(e) => { setSearch(e.target.value); setSelected(null); }} placeholder="Search equipment…" className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8 text-sm md:w-52" />
          </label>
          <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setSelected(null); }} className="h-9 min-w-0 rounded-md border border-hairline bg-surface px-2 text-sm">
            <option value="">All categories</option>
            <CategoryOptions />
          </select>
          <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setSelected(null); }} className="h-9 min-w-0 rounded-md border border-hairline bg-surface px-2 text-sm">
            <option value="">All statuses</option>
            {["Needs repair", "Overdue", "Due today", "Due soon", "Not scheduled", "Out of service", "In service"].map((label) => <option key={label}>{label}</option>)}
          </select>
        </div>
      </div>
      {visible.length ? (
        <EquipmentCarousel rows={visible} selected={selected} today={today} select={select}
          editPhoto={access.edit ? (row) => setEdit({ mode: "Equipment photo", equipmentId: row.id }) : undefined} />
      ) : (
        <div className="mt-5">
          <EmptyState title={search || category || status ? "No equipment matches these filters" : archived ? "No archived equipment" : "No equipment yet"}>
            {search || category || status ? "Change the search or filters." : archived ? "Archived equipment and its service history will appear here." : access.create ? "Add your first unit to start tracking maintenance and repairs." : undefined}
          </EmptyState>
        </div>
      )}
      {item ? (
        <DetailsDrawer key={item.id} label={item.name} onClose={closeDetails}>
          <Details item={item} history={activeDetails?.history} today={today} access={access} close={closeDetails}
            edit={setEdit} loadError={activeDetails?.error} reload={() => { void load(item.id); }} />
        </DetailsDrawer>
      ) : null}
      {edit ? <MaintenanceForm key={`${edit.mode}:${formItem?.id ?? ""}`} edit={edit} item={formItem}
        history={activeDetails?.history} today={today} close={() => setEdit(null)} onSaved={saved} /> : null}
    </>
  );
}
