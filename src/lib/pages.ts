// The page numbers a pager shows: the first, the last and those beside the current one.
// A gap of one page shows that page; a longer gap is left for "…".
export function pageNumbers(current: number, pages: number) {
  const near = [...new Set([1, current - 1, current, current + 1, pages])].filter((n) => n >= 1 && n <= pages);
  return [...near, ...near.filter((n) => near.includes(n + 2) && !near.includes(n + 1)).map((n) => n + 1)].sort((a, b) => a - b);
}
