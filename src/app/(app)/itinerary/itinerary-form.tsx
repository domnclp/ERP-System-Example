"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Add, ArrowDownward, ArrowUpward, CalendarMonth, Call, Check, ChevronLeft, ChevronRight, Close, Flag, Group, Home, LocalShipping, LocationOn, Person, Route, Schedule, SwapVert } from "@material-symbols-svg/react/w300";
import { ChoiceField, ChoiceSelect, type Choice } from "@/components/choice-select";
import { DatePicker } from "@/components/date-picker";
import { FieldError } from "@/components/field-error";
import { GoogleMaps, GoogleMapsNote, googleMapsReady, PlaceField, PlaceName } from "@/components/google-place";
import { RouteMap } from "@/components/route-map";
import { TimeField } from "@/components/time-field";
import { btnOutline, btnPrimary, btnRow, btnSecondary, card, input, rowIcon } from "@/components/ui";
import { formatClock, formatDate } from "@/lib/dates";
import type { FormResult } from "@/lib/forms";
import {
  applyOrder, cleanMobile, formatDriveTime, formatMobile, isMobile, itineraryWarnings, MAX_STOPS, moveTo, STOP_LIMIT_MESSAGE,
  suggestProblem, type BusyItinerary,
} from "@/lib/itinerary";
import { saveItinerary, suggestOrder } from "./actions";

const iconProps = { width: 16, height: 16, strokeWidth: 1.5, "aria-hidden": true } as const;
const textarea = `${input} h-auto min-h-20 py-2.5`;
const label = "text-sm font-medium text-ink";
const endBadge = "grid size-7 shrink-0 place-items-center rounded-full border-2 border-line-strong text-slate";
const fieldIcon = "pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate";
const badge = "grid size-7 shrink-0 place-items-center rounded-full bg-navy-800 text-xs font-semibold text-on-navy";
// The time field is 40px for the attendance sheet; here it lines up with the 48px fields.
const timeClass = "[&_input]:h-12 [&_input]:pl-3 [&_input]:text-sm";

// A stop on the form. `saved` holds what a saved itinerary had, as the fields' starting text; the fields keep their own text from then on.
export type SavedStop = { time: string; purpose: string; contactPerson: string; contactNumber: string; instructions: string; place: string; address: string };
export type SavedItinerary = {
  id: string; date: string; departure: string; vehicle: string; people: string[]; stops: SavedStop[];
  start: string; end: string; finishAtLastStop: boolean;
};
// `place` follows its field so the stop list can name the stop by its place.
type Stop = { key: string; time: string; place: string; saved?: SavedStop };
const newStop = (): Stop => ({ key: crypto.randomUUID(), time: "", place: "" });
const STOP_FIELDS = ["time", "purpose", "contactPerson", "contactNumber", "instructions", "place", "address"];
const stopHasError = (errors: Record<string, string>, i: number) => STOP_FIELDS.some((f) => errors[`${f}-${i}`]);

// A labelled field with its error under it (design/foundations.md › Fields and errors).
// `optional` shows a slate "optional" at the right of the label.
function Field({ id, title, optional, error, children }: { id: string; title: string; optional?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={id} className={`${label} flex justify-between gap-2`}>{title}{optional ? <span className="font-normal text-slate">optional</span> : null}</label>
      {children}
      {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
    </div>
  );
}

// ITIN-8. A place field with its label. Without a browser key only its hidden place ID is there.
function Place({ id, name, title, label: aria, defaultValue, onChange }: {
  id: string; name: string; title: string; label: string; defaultValue: string; onChange: (placeId: string) => void;
}) {
  const field = <PlaceField id={id} name={name} label={aria} defaultValue={defaultValue} onChange={onChange} />;
  if (!googleMapsReady) return field;
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <p className={label}>{title}</p>
      {field}
    </div>
  );
}

// ITIN-2 to ITIN-4, ITIN-6, ITIN-8. The new-itinerary form, and the edit form of a saved itinerary whose date hasn't passed.
// Stops post one of every stop field each, in order. A new itinerary starts and ends at the Office place.
// ITIN-7. Clash warnings show as the date, people and vehicle change, and never block saving. `selfId` is for edit.
// ITIN-9. `canSuggest` is true when the server has the Routes key; Suggest order shows only then, and only with the browser key.
export function ItineraryForm({ today, employees, vehicles, office, outOfService, busy, canSuggest, selfId, saved }: {
  today: string; employees: Choice[]; vehicles: Choice[]; office: string; outOfService: string[]; busy: BusyItinerary[]; canSuggest: boolean;
  selfId?: string; saved?: SavedItinerary;
}) {
  const [pending, startTransition] = useTransition();
  const [asking, startAsking] = useTransition();
  // ITIN-9. A suggested order waiting for Use this order or Keep mine: the stops' keys, the new order, the drive time and each stop's place.
  const [suggestion, setSuggestion] = useState<{ keys: string[]; order: number[]; seconds: number; places: string[] } | null>(null);
  const [suggestError, setSuggestError] = useState("");
  const [result, setResult] = useState<FormResult>({});
  const [people, setPeople] = useState<string[]>(saved?.people ?? []);
  const [date, setDate] = useState(saved?.date ?? today);
  const [vehicleId, setVehicleId] = useState(saved?.vehicle ?? "");
  const [departure, setDeparture] = useState(saved?.departure ?? "");
  // The first keys come from position so the server and the browser render the same HTML.
  const [stops, setStops] = useState<Stop[]>(() => saved ? saved.stops.map((s, i) => ({ key: `first-${i}`, time: s.time, place: s.place, saved: s })) : [{ key: "first-0", time: "", place: "" }]);
  // What the editor shows: a stop's key, "start" or "end". Everything else stays on the form, hidden, so it all posts.
  const [current, setCurrent] = useState("first-0");
  // The stop that was just moved and the button that moved it, so focus stays on it.
  const [moved, setMoved] = useState<{ key: string; by: -1 | 1 } | null>(null);
  // ITIN-6. The stop being dragged in the Stops list, and the order before the drag. It moves as it passes over the other stops.
  const [dragging, setDragging] = useState<{ key: string; before: Stop[] } | null>(null);
  const [full, setFull] = useState(false);
  const [finish, setFinish] = useState(saved?.finishAtLastStop ?? false);
  // The start and end places, for the route map (ITIN-13).
  const [start, setStart] = useState(saved ? saved.start : office);
  const [end, setEnd] = useState(saved ? saved.end : office);
  const form = useRef<HTMLFormElement>(null);
  // Fields changed since the last save. Their errors stop showing at once.
  const [fixed, setFixed] = useState<string[]>([]);
  const errors = Object.fromEntries(Object.entries(result.fields ?? {}).filter(([k]) => !fixed.includes(k)));
  const fix = (key: string) => { if (result.fields?.[key] && !fixed.includes(key)) setFixed([...fixed, key]); };

  // After a failed save, move to the first field with an error that is on screen.
  useEffect(() => {
    if (!result.fields) return;
    const fields = form.current?.querySelectorAll<HTMLElement>('[aria-describedby$="-error"]') ?? [];
    [...fields].find((f) => !f.closest("[hidden]"))?.focus();
  }, [result]);

  useEffect(() => {
    if (!moved) return;
    const buttons = form.current?.querySelectorAll<HTMLButtonElement>(`[data-stop="${moved.key}"] [data-move]`);
    const wanted = [...(buttons ?? [])].find((b) => b.dataset.move === String(moved.by) && !b.disabled);
    (wanted ?? [...(buttons ?? [])].find((b) => !b.disabled))?.focus();
  }, [moved]);

  function changeStops(next: Stop[]) {
    setSuggestion(null);
    setSuggestError("");
    setStops(next);
    setFull(false);
    setResult({});
  }

  function move(index: number, by: -1 | 1) {
    changeStops(moveTo(stops, index, index + by));
    setMoved({ key: stops[index].key, by });
  }

  // ITIN-9. The places as they are on the form now, in stop order.
  function suggest() {
    const data = new FormData(form.current!);
    const input = {
      start: String(data.get("start") ?? ""), end: String(data.get("end") ?? ""), finishAtLastStop: data.get("finish") === "on",
      stops: data.getAll("place").map(String),
    };
    const problem = suggestProblem(input);
    setSuggestion(null);
    setSuggestError(problem ?? "");
    if (problem) return;
    const keys = stops.map((s) => s.key);
    startAsking(async () => {
      const reply = await suggestOrder(input);
      if ("error" in reply) return setSuggestError(reply.error);
      setSuggestion({ keys, ...reply, places: input.stops });
    });
  }

  // Stops that changed while Google was answering no longer fit the suggestion.
  const live = suggestion && suggestion.keys.join() === stops.map((s) => s.key).join() ? suggestion : null;
  const forgetSuggestion = () => { setSuggestion(null); setSuggestError(""); };

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      const next = await saveItinerary(saved?.id ?? null, data);
      setResult(next);
      setFixed([]);
      // Show the first stop with an error, so focus can reach it.
      const fields = next.fields ?? {};
      const wrong = stops.findIndex((_, i) => stopHasError(fields, i));
      if (wrong >= 0) setCurrent(stops[wrong].key);
      else if (fields.start || fields.end) setCurrent(fields.start ? "start" : "end");
    });
  }

  function addStop() {
    if (stops.length >= MAX_STOPS) return setFull(true);
    const stop = newStop();
    changeStops([...stops, stop]);
    setCurrent(stop.key);
  }

  function removeStop(i: number) {
    changeStops(stops.filter((_, k) => k !== i));
    setCurrent(stops[i === 0 ? 1 : i - 1].key);
  }

  const vehicle = vehicles.find((v) => v.value === vehicleId);
  const warnings = itineraryWarnings({
    date,
    people: people.map((id) => ({ id, name: employees.find((e) => e.value === id)?.label ?? "" })),
    vehicle: vehicle ? { id: vehicle.value, name: vehicle.label, outOfService: outOfService.includes(vehicle.value) } : null,
    others: busy,
    selfId,
  });

  const describe = (id: string) => (errors[id] ? `${id}-error` : undefined);

  const sel = stops.findIndex((s) => s.key === current);
  // A stop is named by its place once it has one.
  const title = (stop: Stop, i: number) => <PlaceName placeId={stop.place} fallback={`Stop ${i + 1}`} />;
  const navRow = (on: boolean) => `flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left hover:bg-copy-2 ${on ? "bg-copy-2" : ""}`;
  const sub = (wrong: boolean, text: string) => (
    <span className={`text-xs ${wrong ? "text-danger" : "text-slate"}`}>{wrong ? "Needs input" : text}</span>
  );
  const officeNote = googleMapsReady && !office && !saved
    ? <p className="text-sm text-slate">{"There's no Office place yet. The Super Admin sets it on the Employer page."}</p>
    : null;
  const editorHead = (mark: React.ReactNode, over: string, heading: React.ReactNode, tools?: React.ReactNode) => (
    <div className="flex items-center gap-3">
      {mark}
      <div className="grid min-w-0 flex-1">
        <p className="text-sm text-slate">{over}</p>
        <h3 className="truncate text-lg font-semibold text-ink">{heading}</h3>
      </div>
      {tools}
    </div>
  );
  const editorFoot = (back: { to: string; text: string } | null, next: React.ReactNode) => (
    <div className="flex flex-wrap justify-between gap-2 border-t border-hairline pt-4">
      {back ? (
        <button type="button" className={btnOutline} onClick={() => setCurrent(back.to)}>
          <ChevronLeft {...iconProps} />
          {back.text}
        </button>
      ) : <span />}
      {next}
    </div>
  );
  const nextButton = (to: string, text: string) => (
    <button type="button" className={btnOutline} onClick={() => setCurrent(to)}>
      {text}
      <ChevronRight {...iconProps} />
    </button>
  );

  return (
    <GoogleMaps>
    <form ref={form} onSubmit={save} onChange={(e) => fix((e.target as HTMLElement).id)} noValidate className="grid gap-5">
      <section aria-label="The day" className={`${card} grid gap-4 p-5`}>
        <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-[11rem_10rem_13rem_minmax(0,1fr)]">
          <Field id="date" title="Date" error={errors.date}>
            <DatePicker id="date" name="date" today={today} defaultValue={saved?.date ?? today} onChange={(d) => { setDate(d); fix("date"); }} invalid={Boolean(errors.date)} describedBy={describe("date")}
              dayInfo={(iso) => (iso < today ? { off: true, note: "Before today" } : {})} />
          </Field>
          <Field id="departure" title="Departure" error={errors.departure}>
            <input type="hidden" name="departure" value={departure} />
            <TimeField id="departure" label="Departure time" value={departure} onChange={(t) => { setDeparture(t); fix("departure"); }} openTo="08:00" className={timeClass} describedBy={describe("departure")} />
          </Field>
          <Field id="vehicle" title="Vehicle" error={errors.vehicle}>
            <ChoiceField id="vehicle" name="vehicle" label="Vehicle" defaultValue={saved?.vehicle} onChange={(v) => { setVehicleId(v); fix("vehicle"); }} className="h-12! text-sm!" describedBy={describe("vehicle")}
              flag={Boolean(errors.vehicle)} placeholder="Pick a vehicle" choices={vehicles} search={vehicles.length > 8} />
          </Field>
          <div className="grid min-w-0 content-start gap-1.5 sm:col-span-3 xl:col-span-1">
            <label htmlFor="people" className={`${label} flex justify-between gap-2`}>
              People<span className="font-normal text-slate">{people.length} selected</span>
            </label>
            <div className={`flex min-h-12 flex-wrap items-center gap-1.5 rounded-md border bg-surface p-1.5 ${errors.people ? "border-danger" : "border-line"}`}>
              {people.map((id) => {
                const name = employees.find((e) => e.value === id)?.label ?? "";
                return (
                  <span key={id} className="flex h-8 items-center gap-1 rounded-md bg-copy-2 pl-2.5 text-sm text-ink">
                    <input type="hidden" name="people" value={id} />
                    {name}
                    <button type="button" className="grid size-8 place-items-center rounded-md text-slate hover:bg-copy-3 hover:text-ink"
                      aria-label={`Remove ${name}`} onClick={() => setPeople(people.filter((p) => p !== id))}>
                      <Close {...iconProps} />
                    </button>
                  </span>
                );
              })}
              <div className="min-w-40 flex-1">
                <ChoiceSelect id="people" label="Add an employee" value="" placeholder="Add an employee" search className="h-8! border-0! bg-transparent! text-sm!"
                  describedBy={describe("people")} flag={Boolean(errors.people)}
                  choices={employees.filter((e) => !people.includes(e.value))}
                  onChange={(id) => { setPeople([...people, id]); fix("people"); }} />
              </div>
            </div>
            {errors.people ? <FieldError id="people-error">{errors.people}</FieldError> : null}
          </div>
        </div>
        {warnings.length ? (
          <ul role="status" className="flex flex-col gap-1 rounded-md border border-notice-line bg-notice-bg px-4 py-3 text-sm text-notice-ink">
            {warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        ) : null}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_24rem]">
        <nav aria-label="Stops" className={`${card} grid gap-1 p-2 lg:sticky lg:top-6`}>
          <div className="flex items-baseline justify-between gap-2 px-2.5 pt-1.5 pb-1 text-sm">
            <h2 className="font-semibold text-ink">Stops</h2>
            <span className="text-slate">{stops.length} of {MAX_STOPS}</span>
          </div>
          <button type="button" aria-current={current === "start" ? "step" : undefined} onClick={() => setCurrent("start")} className={navRow(current === "start")}>
            <span className={endBadge}><Home {...iconProps} width={14} height={14} /></span>
            <span className="grid min-w-0">
              <span className="text-sm font-medium text-ink">Start</span>
              {sub(Boolean(errors.start), departure ? `Leave ${formatClock(departure)}` : "No departure time")}
            </span>
          </button>
          <hr className="mx-2.5 my-1 border-hairline" />
          {/* ITIN-6. A drop anywhere on the list keeps the new order; Escape or a drop elsewhere puts the old one back.
              The drag data is empty: Firefox needs some to start a drag, and a drop on a text field then types nothing. */}
          <ol className="grid gap-1" onDragOver={(e) => { if (dragging) e.preventDefault(); }} onDrop={(e) => e.preventDefault()}>
            {stops.map((stop, i) => (
              <li key={stop.key} draggable={stops.length > 1} className={`${stops.length > 1 ? "cursor-grab" : ""} ${dragging?.key === stop.key ? "opacity-50" : ""}`}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", ""); setDragging({ key: stop.key, before: stops }); }}
                onDragOver={() => {
                  const from = stops.findIndex((s) => s.key === dragging?.key);
                  if (from >= 0 && from !== i) changeStops(moveTo(stops, from, i));
                }}
                onDragEnd={(e) => { if (dragging && e.dataTransfer.dropEffect === "none" && dragging.before !== stops) changeStops(dragging.before); setDragging(null); }}>
                {/* Firefox starts a drag only on a button's content, not its padding, so the padding sits on an inner span. */}
                <button type="button" aria-current={i === sel ? "step" : undefined} onClick={() => setCurrent(stop.key)} className={`${navRow(i === sel)} p-0!`}>
                  <span className="flex w-full min-w-0 items-center gap-3 px-2.5 py-2">
                    <span className={badge}>{i + 1}</span>
                    <span className="grid min-w-0">
                      <span className="truncate text-sm font-medium text-ink">{title(stop, i)}</span>
                      {sub(stopHasError(errors, i), stop.time ? formatClock(stop.time) : "No time")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <button type="button" className={`${navRow(false)} text-link`} aria-describedby={full || errors.stops ? "stops-error" : undefined} onClick={addStop}>
            <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-dashed border-link"><Add {...iconProps} width={14} height={14} /></span>
            <span className="text-sm font-medium">Add stop</span>
          </button>
          {full || errors.stops ? <div className="px-2.5"><FieldError id="stops-error">{full ? STOP_LIMIT_MESSAGE : errors.stops}</FieldError></div> : null}
          <hr className="mx-2.5 my-1 border-hairline" />
          <button type="button" aria-current={current === "end" ? "step" : undefined} onClick={() => setCurrent("end")} className={navRow(current === "end")}>
            <span className={endBadge}><Flag {...iconProps} width={14} height={14} /></span>
            <span className="grid min-w-0">
              <span className="text-sm font-medium text-ink">End</span>
              {sub(Boolean(errors.end), finish ? "At the last stop" : "Back to the end place")}
            </span>
          </button>
          {canSuggest && googleMapsReady && stops.length > 1 ? (
            <div className="grid gap-2 px-0.5 pt-1.5">
              <button type="button" className={`${btnOutline} w-full justify-center`} onClick={suggest} disabled={asking} aria-describedby={suggestError ? "suggest-error" : undefined}>
                <SwapVert {...iconProps} />
                {asking ? "Asking Google…" : "Suggest order"}
              </button>
              {suggestError ? <div className="px-2"><FieldError id="suggest-error">{suggestError}</FieldError></div> : null}
              {live ? (
                <div role="status" className="grid gap-3 px-2 pb-1">
                  <p className="font-semibold text-ink">Fastest order: {formatDriveTime(live.seconds)} of driving</p>
                  <ol className="list-decimal pl-5 text-sm text-ink">
                    {live.order.map((from) => <li key={from}><PlaceName placeId={live.places[from]} fallback={`Stop ${from + 1}`} /></li>)}
                  </ol>
                  <p className="text-sm text-slate">Times stay as you typed them. Each stop keeps its own time.</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btnPrimary} onClick={() => { changeStops(applyOrder(stops, live.order)); }}>Use this order</button>
                    <button type="button" className={btnSecondary} onClick={forgetSuggestion}>Keep mine</button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </nav>

        <div className="min-w-0">
          <section hidden={current !== "start"} className={`${card} grid gap-5 p-5 sm:p-6`}>
            {editorHead(<span className={`${endBadge} size-9`}><Home {...iconProps} /></span>, "Where the day starts", "Start")}
            <GoogleMapsNote />
            <Place id="start" name="start" title="Place" label="start" defaultValue={start} onChange={(place) => { setStart(place); forgetSuggestion(); fix("start"); }} />
            {errors.start ? <FieldError id="start-error">{errors.start}</FieldError> : null}
            {officeNote}
            {editorFoot(null, nextButton(stops[0].key, "First stop"))}
          </section>

          <ol>
            {stops.map((stop, i) => (
              <li key={stop.key} data-stop={stop.key} hidden={i !== sel} className={`${card} grid gap-5 p-5 sm:p-6`}>
                {editorHead(<span className={`${badge} size-9 text-sm`}>{i + 1}</span>, `Stop ${i + 1} of ${stops.length}`, title(stop, i), stops.length > 1 ? (
                  <div className="flex gap-1">
                    <button type="button" className={`${rowIcon} disabled:opacity-40`} data-move="-1" disabled={i === 0}
                      aria-label={`Move stop ${i + 1} up`} title="Move up" onClick={() => move(i, -1)}>
                      <ArrowUpward {...iconProps} />
                    </button>
                    <button type="button" className={`${rowIcon} disabled:opacity-40`} data-move="1" disabled={i === stops.length - 1}
                      aria-label={`Move stop ${i + 1} down`} title="Move down" onClick={() => move(i, 1)}>
                      <ArrowDownward {...iconProps} />
                    </button>
                    <button type="button" className={rowIcon} aria-label={`Remove stop ${i + 1}`} title="Remove stop" onClick={() => removeStop(i)}>
                      <Close {...iconProps} />
                    </button>
                  </div>
                ) : undefined)}
                <Place id={`place-${i}`} name="place" title="Place" label={`place of stop ${i + 1}`} defaultValue={stop.saved?.place ?? ""}
                  onChange={(place) => changeStops(stops.map((s) => (s.key === stop.key ? { ...s, place } : s)))} />
                {errors[`place-${i}`] ? <FieldError id={`place-${i}-error`}>{errors[`place-${i}`]}</FieldError> : null}
                {/* ITIN-3. Typed by the admin. Never fill or suggest it from Google's name or address: only place IDs may be kept (ITIN-8). */}
                <Field id={`address-${i}`} title="Address" optional error={errors[`address-${i}`]}>
                  <input id={`address-${i}`} name="address" className={input} maxLength={200} autoComplete="off" defaultValue={stop.saved?.address}
                    placeholder="Building, street, city"
                    aria-invalid={Boolean(errors[`address-${i}`])} aria-describedby={[`address-${i}-hint`, describe(`address-${i}`)].filter(Boolean).join(" ")} />
                  <p id={`address-${i}-hint`} className="text-xs text-slate">Type where the stop is. This prints on the sheet{googleMapsReady ? "; the Google place doesn't" : ""}.</p>
                </Field>
                <div className="grid gap-5 sm:grid-cols-[10rem_1fr]">
                  <Field id={`time-${i}`} title="Time" optional error={errors[`time-${i}`]}>
                    <input type="hidden" name="time" value={stop.time} />
                    <TimeField id={`time-${i}`} label={`Time of stop ${i + 1}`} value={stop.time} openTo="09:00" className={timeClass}
                      onChange={(time) => { setStops(stops.map((s) => (s.key === stop.key ? { ...s, time } : s))); fix(`time-${i}`); }} />
                  </Field>
                  <Field id={`purpose-${i}`} title="Purpose" error={errors[`purpose-${i}`]}>
                    <textarea id={`purpose-${i}`} name="purpose" className={`${input} h-12 resize-y py-3`} maxLength={1000} required defaultValue={stop.saved?.purpose}
                      placeholder="What to do at this stop" rows={1}
                      aria-invalid={Boolean(errors[`purpose-${i}`])} aria-describedby={describe(`purpose-${i}`)} />
                  </Field>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field id={`contactPerson-${i}`} title="Contact person" optional error={errors[`contactPerson-${i}`]}>
                    <div className="relative">
                      <Person {...iconProps} className={fieldIcon} />
                      <input id={`contactPerson-${i}`} name="contactPerson" className={`${input} pl-9!`} maxLength={120} autoComplete="off" defaultValue={stop.saved?.contactPerson}
                        placeholder="Who they meet"
                        aria-invalid={Boolean(errors[`contactPerson-${i}`])} aria-describedby={describe(`contactPerson-${i}`)} />
                    </div>
                  </Field>
                  <Field id={`contactNumber-${i}`} title="Contact number" optional error={errors[`contactNumber-${i}`]}>
                    <div className="relative">
                      <Call {...iconProps} className={fieldIcon} />
                      <input id={`contactNumber-${i}`} name="contactNumber" className={`${input} pl-9!`} type="tel" inputMode="tel"
                        autoComplete="off" placeholder="0917 123 4567" defaultValue={stop.saved?.contactNumber}
                        aria-invalid={Boolean(errors[`contactNumber-${i}`])} aria-describedby={describe(`contactNumber-${i}`)}
                        onBlur={(e) => { const digits = cleanMobile(e.target.value); if (isMobile(digits)) e.target.value = formatMobile(digits); }} />
                    </div>
                  </Field>
                </div>
                <Field id={`instructions-${i}`} title="Instructions" optional error={errors[`instructions-${i}`]}>
                  <textarea id={`instructions-${i}`} name="instructions" className={textarea} maxLength={500} placeholder="Anything to bring or watch for" defaultValue={stop.saved?.instructions}
                    aria-invalid={Boolean(errors[`instructions-${i}`])} aria-describedby={describe(`instructions-${i}`)} />
                </Field>
                {editorFoot(
                  i === 0 ? { to: "start", text: "Start" } : { to: stops[i - 1].key, text: "Previous stop" },
                  i < stops.length - 1 ? nextButton(stops[i + 1].key, "Next stop") : (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={btnRow} onClick={addStop}>
                        <Add {...iconProps} />
                        Add stop
                      </button>
                      {nextButton("end", "End")}
                    </div>
                  ),
                )}
              </li>
            ))}
          </ol>

          <section hidden={current !== "end"} className={`${card} grid gap-5 p-5 sm:p-6`}>
            {editorHead(<span className={`${endBadge} size-9`}><Flag {...iconProps} /></span>, "Where the day ends", "End")}
            <GoogleMapsNote />
            {googleMapsReady ? (
              <div className="grid min-w-0 content-start gap-3">
                <label className="flex min-h-8 items-center gap-2 text-sm text-ink">
                  <input type="checkbox" name="finish" className="size-4 accent-navy-800" checked={finish} onChange={(e) => { setFinish(e.target.checked); forgetSuggestion(); }} />
                  Finish at the last stop
                </label>
                {finish ? null : <Place id="end" name="end" title="Place" label="end" defaultValue={end} onChange={(place) => { setEnd(place); forgetSuggestion(); fix("end"); }} />}
              </div>
            ) : (
              <>
                {finish ? <input type="hidden" name="finish" value="on" /> : null}
                <input type="hidden" name="end" value={saved ? saved.end : office} />
              </>
            )}
            {errors.end ? <FieldError id="end-error">{errors.end}</FieldError> : null}
            {officeNote}
            {editorFoot({ to: stops[stops.length - 1].key, text: "Last stop" }, null)}
          </section>
        </div>

        {/* ITIN-13. From xl the whole column stays in view when it fits the screen; on a shorter screen only the Route card does. */}
        <div className="grid content-start gap-3 lg:col-span-2 xl:col-span-1 xl:self-stretch">
          <div className="grid gap-3 xl:contents xl:[@media(min-height:56rem)]:sticky xl:[@media(min-height:56rem)]:top-6 xl:[@media(min-height:56rem)]:grid">
          <RouteMap className="xl:sticky xl:top-6 xl:z-10" route={{ start, end, finishAtLastStop: finish, stops: stops.map((s) => s.place) }}
            isOn={(pin) => pin.kind === "stop" ? pin.number === sel + 1 : pin.kind === "startEnd" ? current === "start" || current === "end" : pin.kind === current}
            onPick={(pin) => setCurrent(pin.kind === "stop" ? stops[pin.number! - 1].key : pin.kind === "end" ? "end" : "start")} />
          <section className={`${card} grid gap-4 p-5`}>
            <h2 className="flex items-center gap-3 font-semibold text-ink">
              <span className="grid size-8 place-items-center rounded-md bg-copy-2 text-link"><Route {...iconProps} /></span>
              Summary
            </h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2.5 text-sm">
              {([
                [CalendarMonth, "Date", formatDate(date)],
                [Schedule, "Departure", departure ? formatClock(departure) : "Not set"],
                [LocalShipping, "Vehicle", vehicle?.label ?? "Not set"],
                [Group, "People", String(people.length)],
                [LocationOn, "Stops", String(stops.length)],
              ] as const).map(([Icon, term, value]) => (
                <div key={term} className="contents">
                  <dt className="flex items-center gap-2 text-slate"><Icon {...iconProps} />{term}</dt>
                  <dd className="truncate text-right font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <button type="submit" className={`${btnPrimary} h-11 w-full justify-center`} disabled={pending}>
            <Check {...iconProps} />
            {pending ? "Saving…" : "Save itinerary"}
          </button>
          <Link href="/itinerary" className={`${btnSecondary} w-full justify-center`}>{saved ? "Back to Itinerary" : "Cancel"}</Link>
          {result.ok ? <p role="status" className="text-sm text-ink">{result.ok}</p> : null}
          {result.error ? <FieldError id="save-error">{result.error}</FieldError> : null}
          </div>
        </div>
      </div>
    </form>
    </GoogleMaps>
  );
}
