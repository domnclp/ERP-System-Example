"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

const CHOSEN = ':is([aria-selected="true"], [aria-pressed="true"], [aria-checked="true"], [aria-current="page"], [aria-current="true"])';
type Box = { x: number; y: number; w: number; h: number };
// Where a named row's highlight stood when one of its links was clicked, so it
// can slide from there when the new page mounts the row again.
const before = new Map<string, Box>();

function boxOf(row: HTMLElement, bar: boolean, on = row.querySelector<HTMLElement>(`:scope > ${CHOSEN}`)): Box | null {
  if (!on) return null;
  const h = bar ? 2 : on.offsetHeight;
  return { x: on.offsetLeft, y: on.offsetTop + on.offsetHeight - h, w: on.offsetWidth, h };
}

function draw(el: HTMLElement, b: Box, slide: boolean) {
  const transform = `translate(${b.x}px, ${b.y}px)`;
  if (el.style.transform === transform && el.style.width === `${b.w}px` && el.style.height === `${b.h}px`) return;
  if (!slide) el.style.transition = "none";
  Object.assign(el.style, { transform, width: `${b.w}px`, height: `${b.h}px` });
  if (!slide) {
    void el.offsetWidth; // commit the jump before the transition comes back
    el.style.transition = "";
  }
}

// Slides the chosen option's pill or underline across a switch or tab row
// (design/components.md › Switches and tabs). Put it last in the row, and give
// the row `relative isolate`. `bar` draws a 2px underline. Give rows of links a
// `name`, so the highlight slides across the page load the link starts. A row of
// links with no name stays on screen (the sidebar), so it slides on the click.
export function SlidingHighlight({ className, bar = false, name }: { className: string; bar?: boolean; name?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(false);
  // A link clicked in a row with no name, until its page has loaded.
  const clicked = useRef<HTMLElement | undefined>(undefined);

  // After every render: the chosen option may have changed.
  useLayoutEffect(() => {
    const el = ref.current!;
    clicked.current = undefined;
    const box = boxOf(el.parentElement!, bar);
    const from = name ? before.get(name) : undefined;
    if (name) before.delete(name);
    el.hidden = !box;
    if (!box) return;
    if (!shown.current && from) draw(el, from, false);
    draw(el, box, shown.current || !!from);
    shown.current = true;
  });

  useEffect(() => {
    const el = ref.current!;
    const row = el.parentElement!;
    // A new window width can rewrap the row, and an opening rail widens its links: jump, don't slide.
    const resize = new ResizeObserver(() => {
      const box = boxOf(row, bar, clicked.current);
      if (box) draw(el, box, false);
    });
    resize.observe(row);
    for (const child of row.children) if (child !== el) resize.observe(child);
    const remember = (e: MouseEvent) => {
      const link = (e.target as Element).closest("a");
      if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      if (!name) {
        if (link.parentElement !== row) return;
        clicked.current = link;
        draw(el, boxOf(row, bar, link)!, true);
        return;
      }
      const box = boxOf(row, bar);
      if (box) before.set(name, box);
    };
    row.addEventListener("click", remember);
    return () => {
      resize.disconnect();
      row.removeEventListener("click", remember);
    };
  }, [bar, name]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-highlight=""
      className={`pointer-events-none absolute top-0 left-0 -z-10 transition-[transform,width,height] duration-300 ease-slide will-change-transform motion-reduce:transition-none ${className}`}
    />
  );
}
