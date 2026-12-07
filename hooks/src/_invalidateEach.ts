import type { QueryClient } from "@tanstack/react-query";

/**
 * Invalidate each url in `keys` as its own query key.
 *
 * Every `query_invalidation` / `invalidateKeys` list in the packages is a LIST
 * of read urls, and `useGetRequest` caches each read under `[url]`. Handing the
 * whole array to `invalidateQueries` as ONE key turned `[a, b]` into a prefix
 * that matches no query at all, so any caller naming two lists refreshed
 * neither (Home-Helper's Money table, Print-Tracker's Power page).
 *
 * An empty list keeps its old meaning: `queryKey: []` matches every query.
 * Callers that pass nothing (the toolbar defaults to `[]`) rely on that.
 */
export function invalidateEach(queryClient: QueryClient, keys: readonly string[]): void {
  if (keys.length === 0) {
    queryClient.invalidateQueries({ queryKey: [] });
    return;
  }
  for (const key of keys) queryClient.invalidateQueries({ queryKey: [key] });
}

/**
 * {@link invalidateEach}, for a write whose answer has already been put into
 * some of the reads (`written`): those are marked stale, to be re-read when
 * next mounted, and are not re-read now. Every other key is invalidated as
 * usual, and an empty `keys` still means every query but the written ones.
 */
export function invalidateEachExcept(
  queryClient: QueryClient,
  keys: readonly string[],
  written: readonly string[],
): void {
  if (written.length === 0) {
    invalidateEach(queryClient, keys);
    return;
  }
  const held = new Set(written);
  for (const key of written) {
    queryClient.invalidateQueries({ queryKey: [key], exact: true, refetchType: "none" });
  }
  if (keys.length === 0) {
    queryClient.invalidateQueries({
      predicate: (q) => !(q.queryKey.length === 1 && held.has(q.queryKey[0] as string)),
    });
    return;
  }
  for (const key of keys) {
    if (!held.has(key)) queryClient.invalidateQueries({ queryKey: [key] });
  }
}

type Row = { id?: unknown } & Record<string, unknown>;

const rowsOf = (data: unknown): Row[] | null => {
  if (Array.isArray(data)) return data as Row[];
  const items = (data as { items?: unknown } | null | undefined)?.items;
  return Array.isArray(items) ? (items as Row[]) : null;
};

/**
 * Put one row, as a write just answered it, into every cached list among
 * `keys` that holds it, and return the keys written.
 *
 * A list is a bare array or an `{ items }` envelope cached under `[url]`. The
 * held row keeps its own shape: only the fields it already has are taken from
 * the answer, so a slim list stays slim and a field the list computes that the
 * answer lacks is kept. A url with a query string is never written: it may be
 * a server-side filter the edited row no longer passes, so it is left to be
 * re-read.
 *
 * Only for an entity whose single-row answer agrees with its list row on the
 * fields they share. Where it does not, fix the answer or do not use this.
 */
export function putRowInCachedLists(
  queryClient: QueryClient,
  keys: readonly string[],
  answer: unknown,
): string[] {
  const row = answer as Row | null | undefined;
  if (!row || typeof row !== "object" || row.id == null) return [];
  const written: string[] = [];
  for (const key of keys) {
    if (key.includes("?")) continue;
    const data: unknown = queryClient.getQueryData<unknown>([key]);
    const rows: Row[] | null = rowsOf(data);
    if (!rows) continue;
    const index: number = rows.findIndex((r: Row) => r?.id === row.id);
    if (index < 0) continue;
    const held: Row = rows[index];
    const merged: Row = { ...held };
    for (const field of Object.keys(held) as string[]) {
      if (field in row) merged[field] = row[field];
    }
    const next: Row[] = rows.slice();
    next[index] = merged;
    queryClient.setQueryData<unknown>(
      [key],
      Array.isArray(data) ? next : { ...(data as object), items: next },
    );
    written.push(key);
  }
  return written;
}
