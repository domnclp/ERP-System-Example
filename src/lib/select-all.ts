// Supabase returns at most `max_rows` rows per query (1000 locally in
// supabase/config.toml, and by default in the cloud) and says nothing when it
// stops. A cutoff of 120 employees has about 1,700 attendance rows, and a year
// has about 2,900 payslips, so those reads go page by page.

/** Must not exceed the API's `max_rows`, or the first page ends early and looks like the last. */
export const PAGE_SIZE = 1000;

/**
 * Runs `page(from, to)` until a page comes back short, and joins the rows.
 * The query must `.range(from, to)` and order by a unique column (like `id`),
 * or rows can repeat or go missing between pages.
 */
export async function selectAll<T, E>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: E | null }>,
): Promise<{ data: T[]; error: E | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) return { data: rows, error };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}
