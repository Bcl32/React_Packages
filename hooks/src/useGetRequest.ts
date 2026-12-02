import { useQuery, UseQueryResult } from "@tanstack/react-query";
import { ApiError } from "./ApiError";
import { apiFetch } from "./apiFetch";

interface UseGetRequestOptions {
  queryKey?: string[];
  /** Omitted: the QueryClient's default (TanStack's `true` if it sets none). */
  enabled?: boolean;
  /** Omitted: the QueryClient's default staleTime (TanStack's 0 if it sets
   * none). Pass `0` to make this one read always stale. */
  staleTime?: number;
  responseType?: "json" | "text";
  /** Per-request timeout in ms; `null` disables. Defaults to 30s — a GET
   * that outlives that is treated as hung and surfaces as
   * `ApiError{status: 0, code: "request_timeout"}` instead of an eternal
   * pending state. Raise it for known-slow reads (large meshes, exports). */
  timeoutMs?: number | null;
}

const DEFAULT_GET_TIMEOUT_MS = 30_000;

const getRequest = async <T>(
  url: string,
  responseType?: "json" | "text",
  timeoutMs?: number | null,
): Promise<T> => {
  const res = await apiFetch(url, {
    timeoutMs: timeoutMs === undefined ? DEFAULT_GET_TIMEOUT_MS : timeoutMs,
  });
  if (responseType === "text") {
    return (await res.text()) as T;
  }
  return (await res.json()) as T;
};

/**
 * GET `url` through TanStack Query, cached under `queryKey` (default `[url]`).
 *
 * `staleTime` and `enabled` are forwarded ONLY when the caller passes them.
 * Omitted, the QueryClient's `defaultOptions.queries` decide (an app's shared
 * staleTime, e.g. 30 s), and TanStack's own defaults (0 = always stale,
 * enabled) apply only when the client sets none. They are left out rather than
 * passed as `undefined` because TanStack merges options with a spread
 * (`{...defaults, ...options}`), where an explicit `undefined` would REPLACE
 * the client's default — which made every read without a `staleTime` always
 * stale, refetched on every mount and every tab return.
 */
export const useGetRequest = <T = unknown>(
  url: string,
  options?: UseGetRequestOptions,
): UseQueryResult<T, ApiError> => {
  return useQuery<T, ApiError>({
    queryKey: options?.queryKey ?? [url],
    queryFn: () => getRequest<T>(url, options?.responseType, options?.timeoutMs),
    ...(options?.enabled !== undefined && { enabled: options.enabled }),
    ...(options?.staleTime !== undefined && { staleTime: options.staleTime }),
  });
};
