import type Decimal from "decimal.js";
import { formatPeso } from "./money";

// The official forms (PAY-21) are the agencies' and BIR's own PDFs, which have
// no form fields. Their text is drawn by coordinates: PDF points from the
// page's bottom left, measured once from each blank form. Another version of a
// form needs measuring again.

/** Text to draw at a point: left-aligned from x, right-aligned to x, or centred on x. */
export type Placement = { item: string; x: number; y: number; text: string; align: "left" | "right" | "center"; maxWidth?: number };

/** An amount as the forms show it: thousands separated, two decimals, no peso sign. */
export const formAmount = (v: Decimal) => formatPeso(v).replace("₱", "");

/** One character per cell, centred between the cells' edges. A value that doesn't fill the cells exactly is left out. */
export function comb(item: string, edges: readonly number[], y: number, value: string | null | undefined): Placement[] {
  if (!value || value.length !== edges.length - 1) return [];
  return [...value].map((ch, i) => ({ item, x: (edges[i]! + edges[i + 1]!) / 2, y, text: ch, align: "center" as const }));
}

/** One character a cell, filling from the left or the right; a space leaves its cell empty. A value longer than the cells is left out. */
export function cells(item: string, edges: readonly number[], y: number, value: string, from: "left" | "right" = "left"): Placement[] {
  const n = edges.length - 1;
  if (!value || value.length > n) return [];
  const start = from === "left" ? 0 : n - value.length;
  return [...value].flatMap((ch, i) => (ch === " " ? [] : [{ item, x: (edges[start + i]! + edges[start + i + 1]!) / 2, y, text: ch, align: "center" as const }]));
}

/** A TIN, 123-456-789 or 123-456-789-000, as BIR's forms box it: 3, 3 and 3 digits and a 5-digit branch code. No branch code is the head office, 00000. */
export function tinParts(value: string | null | undefined): [string, string, string, string] | null {
  const d = digits(value);
  return d.length < 9 ? null : [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9), d.slice(9).padStart(5, "0")];
}

/** Only the digits of an ID number. */
export const digits = (s: string | null | undefined) => s?.replace(/\D/g, "") ?? "";

/** A date as MM-DD-YYYY, the order the agencies' forms use. */
export const mmDdYyyy = (iso: string) => `${iso.slice(5, 7)}-${iso.slice(8, 10)}-${iso.slice(0, 4)}`;

/** Text on a form's blank line, shrunk to the line's width when it has one. An empty value is left out. */
export function onLine(item: string, line: { x: number; y: number; w?: number }, value: string | null | undefined, align: Placement["align"] = "left"): Placement[] {
  return value ? [{ item, x: line.x, y: line.y, text: value, align, ...(line.w ? { maxWidth: line.w } : {}) }] : [];
}

// Capitals, as the agencies ask; Helvetica has Ñ.
export const upper = (s: string | null | undefined) => s?.trim().toUpperCase() || null;

/** A cell's left and right edges. */
export type Cell = readonly [number, number];

const PAD = 3;

/** Text inside a cell, padded from its edges and shrunk to fit. An empty value is left out. */
export function inCell(item: string, [left, right]: Cell, y: number, value: string | null | undefined, align: Placement["align"] = "left"): Placement[] {
  if (!value) return [];
  const x = align === "left" ? left + PAD : align === "right" ? right - PAD : (left + right) / 2;
  return [{ item, x, y, text: value, align, maxWidth: right - left - 2 * PAD }];
}

/** A TIN in BIR's four groups of cells: 3, 3 and 3 digits and the branch code. An unreadable TIN is left out. */
export function tinCells(item: string, groups: readonly (readonly number[])[], y: number, value: string | null | undefined): Placement[] {
  const parts = tinParts(value);
  return parts ? groups.flatMap((edges, i) => cells(item, edges, y, parts[i]!)) : [];
}

/** Text one character a cell; text longer than the cells prints across them, shrunk to fit. */
export const cellText = (item: string, edges: readonly number[], y: number, value: string | null | undefined): Placement[] =>
  !value ? [] : value.length < edges.length ? cells(item, edges, y, value) : inCell(item, [edges[0]!, edges.at(-1)!], y, value);

// Words over lines of so many cells, broken at spaces; null when they don't fit.
function wrap(value: string, widths: number[]): string[] | null {
  const lines = [""];
  for (const word of value.split(/\s+/)) {
    const n = lines.length - 1;
    const joined = lines[n] ? `${lines[n]} ${word}` : word;
    if (joined.length <= widths[n]!) lines[n] = joined;
    else if (n + 1 < widths.length && word.length <= widths[n + 1]!) lines.push(word);
    else return null;
  }
  return lines;
}

/** Text over rows of cells, one character a cell, broken at spaces; text too long for them prints across the first row, shrunk to fit. */
export function cellLines(item: string, rows: readonly { edges: readonly number[]; y: number }[], value: string | null | undefined): Placement[] {
  if (!value) return [];
  const lines = wrap(value, rows.map((r) => r.edges.length - 1));
  if (!lines) return inCell(item, [rows[0]!.edges[0]!, rows[0]!.edges.at(-1)!], rows[0]!.y, value);
  return lines.flatMap((line, i) => cells(item, rows[i]!.edges, rows[i]!.y, line));
}
