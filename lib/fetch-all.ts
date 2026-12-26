const PAGE = 1000;

/**
 * Reads every row of a query. Supabase returns at most 1,000 rows per request
 * and gives no warning when more exist, so longer lists are read page by page.
 * The query must have a fixed order, ending with a unique column such as id.
 */
export async function fetchAll(buildQuery: () => any): Promise<any[]> {
  const rows = new Map<string, any>(); // a row can appear twice if data changes between pages
  for (let from = 0; ; ) {
    const { data, error } = await buildQuery().range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    for (const row of data) rows.set(row.id, row);
    from += data.length;
  }
  return [...rows.values()];
}
