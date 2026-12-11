"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fieldWarning } from "@/lib/field-warning";
import { FieldError } from "./field-error";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type Warning = { id: string; host: HTMLElement; text: string };

// Replaces the browser's pop-up on a field that fails its check (required, min,
// type="email", reportValidity) with a FieldError under it, on every form.
export function FieldWarnings() {
  const [shown, setShown] = useState<Warning[]>([]);

  useEffect(() => {
    const open = new Map<Field, () => void>();
    let count = 0;
    let focused = false;

    const onInvalid = (event: Event) => {
      const field = event.target as Field;
      event.preventDefault();
      open.get(field)?.();

      const id = `field-warning-${++count}`;
      const host = document.createElement("div");
      host.className = "col-span-full";
      // Beside a button or a unit inside the field, the message goes under the whole row.
      const parent = field.parentElement!;
      const style = getComputedStyle(parent);
      const inRow = parent.classList.contains("relative") || (style.display === "flex" && style.flexDirection === "row");
      (inRow ? parent : field).after(host);

      const before = ["aria-invalid", "aria-describedby"].map((name) => [name, field.getAttribute(name)] as const);
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-describedby", [field.getAttribute("aria-describedby"), id].filter(Boolean).join(" "));
      open.set(field, () => {
        open.delete(field);
        for (const [name, value] of before) {
          if (value === null) field.removeAttribute(name);
          else field.setAttribute(name, value);
        }
        host.remove();
        setShown((list) => list.filter((w) => w.id !== id));
      });
      setShown((list) => [...list, { id, host, text: fieldWarning(field as HTMLInputElement) }]);

      // Cancelling the pop-up also cancels the browser's focus on the first bad field.
      if (!focused) {
        focused = true;
        field.focus();
        setTimeout(() => (focused = false));
      }
    };
    const onEdit = (event: Event) => {
      open.get(event.target as Field)?.();
      // A change can take another field off the screen; drop its message too.
      setTimeout(() => open.forEach((close, field) => field.isConnected || close()));
    };

    // Capture: invalid doesn't bubble, and edits clear before the form's own checks run.
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onEdit, true);
    document.addEventListener("change", onEdit, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("change", onEdit, true);
      open.forEach((close) => close());
    };
  }, []);

  return shown.map((w) => createPortal(<FieldError id={w.id}>{w.text}</FieldError>, w.host, w.id));
}
