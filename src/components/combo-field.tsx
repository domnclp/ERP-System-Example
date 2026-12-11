"use client";

import { useState } from "react";
import { input } from "./ui";

export type ComboOption = { label: string; hint?: string };

const MAX_SHOWN = 8;

// A text field that suggests saved values as you type (design/components.md › Combo field).
// The list stays closed until something is typed. Typing a value that isn't in the
// list keeps it as a new one. Focus stays in the field; ↑ and ↓ move, Enter picks,
// Escape closes (the ARIA combobox pattern, with aria-activedescendant).
export function ComboField({ id, name, value, onChange, options, placeholder, required, maxLength, newNote, describedBy, icon }: {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: ComboOption[];
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  /** Shown under the matches when the typed value isn't saved yet, such as "New item". */
  newNote?: string;
  describedBy?: string;
  /** A 16px icon inside the field's left edge. */
  icon?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = value.trim().toLowerCase();
  const matches = typed ? options.filter((o) => o.label.toLowerCase().includes(typed)).slice(0, MAX_SHOWN) : [];
  const exact = options.some((o) => o.label.trim().toLowerCase() === typed);
  const showNew = Boolean(typed && newNote && !exact);
  const shown = open && (matches.length > 0 || showNew);
  const optionId = (i: number) => `${id}-option-${i}`;

  function pick(label: string) {
    onChange(label);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="relative">
      {icon ? <span aria-hidden="true" className="pointer-events-none absolute top-4 left-3 text-slate">{icon}</span> : null}
      <input
        id={id}
        name={name}
        value={value}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-activedescendant={shown && active >= 0 ? optionId(active) : undefined}
        aria-describedby={describedBy}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!shown) return setOpen(Boolean(typed));
            const step = e.key === "ArrowDown" ? 1 : -1;
            setActive((a) => (matches.length ? (a + step + matches.length) % matches.length : -1));
          } else if (e.key === "Enter" && shown && active >= 0) {
            // Enter picks the highlighted match instead of sending the form.
            e.preventDefault();
            pick(matches[active].label);
          } else if (e.key === "Escape" && shown) {
            e.preventDefault();
            setOpen(false);
          }
        }}
        className={`${input} ${icon ? "pl-9" : ""}`}
      />
      {shown ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-lg border border-hairline bg-surface p-1.5 shadow-float">
          <ul id={`${id}-list`} role="listbox" aria-label="Suggestions" className="max-h-80 overflow-y-auto">
            {matches.map((o, i) => (
              <li
                key={o.label}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                // Keeps focus in the field, so the blur doesn't close the list before the click lands.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o.label)}
                className={`cursor-pointer rounded-md px-2.5 py-1.5 hover:bg-copy-2 max-md:py-2.5 ${i === active ? "bg-copy-2" : ""}`}
              >
                <span className="block text-sm text-ink">{o.label}</span>
                {o.hint ? <span className="block text-xs text-slate">{o.hint}</span> : null}
              </li>
            ))}
          </ul>
          {showNew ? (
            <p className={`px-2.5 py-1.5 text-xs text-slate ${matches.length ? "mt-1 border-t border-rule pt-2" : ""}`}>
              {newNote}: <span className="font-medium text-ink">{value.trim()}</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
