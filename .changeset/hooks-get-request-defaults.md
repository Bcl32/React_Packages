---
"@bcl32/hooks": patch
---

fix(hooks): `useGetRequest` no longer overrides the QueryClient's defaults. It passed `staleTime: options?.staleTime` and `enabled: options?.enabled` to `useQuery`, and TanStack merges options with a spread, so an omitted `staleTime` arrived as an explicit `undefined`, replaced the client's `defaultOptions.queries.staleTime` and was read as 0: every read without its own `staleTime` was always stale, refetched on every mount and every window focus. Both keys are now forwarded only when the caller gives them. Behaviour change for consumers: a read without `staleTime` now honours the app's default (Home Helper 30 s; Print-Tracker and House-Hunter 5 min with `refetchOnWindowFocus: false`), so remounting a page inside that window shows the cached list instead of re-reading it. Pass `staleTime: 0` to keep a read always stale.
