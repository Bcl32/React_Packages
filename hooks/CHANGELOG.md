# @bcl32/hooks

## 4.4.0

### Minor Changes

- fed0128: hooks: `useDatabaseMutation` takes `options.onAnswer`, which may write the server's answer into cached reads and return their urls so they are left stale instead of re-read; `putRowInCachedLists` does that for list reads. forms: `EditModelForm` uses it when `ModelData.update_answers_list_row` is true, so a row edit no longer downloads the whole list again. datatable: board lanes and sections draw 60 cards and a "show more" button (`LANE_PAGE`), and card motion stops above 60 rows (`CARD_MOTION_MAX_ROWS`).

## 4.3.1

### Patch Changes

- f421a69: fix(hooks): `useGetRequest` no longer overrides the QueryClient's defaults. It passed `staleTime: options?.staleTime` and `enabled: options?.enabled` to `useQuery`, and TanStack merges options with a spread, so an omitted `staleTime` arrived as an explicit `undefined`, replaced the client's `defaultOptions.queries.staleTime` and was read as 0: every read without its own `staleTime` was always stale, refetched on every mount and every window focus. Both keys are now forwarded only when the caller gives them. Behaviour change for consumers: a read without `staleTime` now honours the app's default (Home Helper 30 s; Print-Tracker and House-Hunter 5 min with `refetchOnWindowFocus: false`), so remounting a page inside that window shows the cached list instead of re-reading it. Pass `staleTime: 0` to keep a read always stale.

## 4.3.0

### Minor Changes

- c5b23af: Add `useJobProgress(jobUrl, { intervalMs = 2000, enabled, isTerminal })` — a polling hook that GETs a job until it reaches a terminal status (`succeeded`, `failed`, `cancelled`, `paused`), then stops on its own. Exported at `@bcl32/hooks/useJobProgress` with `jobPollInterval`, `jobIsTerminal`, `isTerminalJobStatus` and `TERMINAL_JOB_STATUSES`.

  The new `@bcl32/viz` package ships at its hand-set `0.1.0` (the registry sweep in `publish-verify.sh detect` picks up a version absent from the registry); it is deliberately NOT listed here, which would bump it to 0.2.0 on its first release.

## 4.2.4

### Patch Changes

- 84fdfa3: `ModelAttribute` declares every key: the 33 schema_utils writes, plus `accept`, `searchAliases`, `unit_label`, `description` and `groupBy`, and it has no index signature any more, so a misspelt key is a type error. Value types are honest where they were loose or wrong: `type` is `AttributeType | (string & {})`, `options` is `{value, label}[] | string[]` (was `unknown`), `filter_type` is `AttributeFilterType`, `filter_rule` is `string | null` (datetime and date filters carry null), `stats` is `unknown` (was `boolean`), and `cell_shape`, `selection`, `display`, `colour_presets` and `options_source` take their own types. `description` and `groupBy` are deprecated. `ModelData` adds `set_name`, `chart_filters`, `api_url_base` and `get_api_url` and keeps its index signature.

  `@bcl32/data-utils` exports the new `AttributeType`, `AttributeFilterType` and `AttributeOptionsSource`, and `FilterDisplay`, `FilterCellShape`, `FilterSelection` and `ColourPresetsConfig`, which moved down from `@bcl32/filters`. `@bcl32/data-utils/modelAttributeKeys` adds `MODEL_ATTRIBUTE_KEYS` (each key with its origin: generated, hand-written, react-only or planned), checked against the type with `satisfies`, so the list and the interface cannot disagree.

  `@bcl32/filters` re-exports the moved types from the same places as before, `FilterKind` is `AttributeFilterType | "custom"`, and `FilterData` is narrowed to `FilterValue & { name: string }` (it was an index signature). A filter built from an attribute whose `filter_rule` is null now gets `rule: undefined`, as the type always said.

  `@bcl32/hooks`' internal `AttrLike` drops its index signature. `@bcl32/forms`, `@bcl32/filters` and `@bcl32/datatable` read the newly declared keys without casts; nothing else changes at runtime.

## 4.2.3

### Patch Changes

- 9920c6f: fix(hooks,forms): invalidate each listed url as its own query key

## 4.2.2

### Patch Changes

- 99d2a85: fix: dropdowns carry ids, so same-named records can be picked

## 4.2.1

### Patch Changes

- 31ef177: Every package declares `sideEffects: false`

  A bundler's central question about an unused export is "may I delete the module
  it came from?", and without this field the answer has to be no: a module that
  _might_ do something at import time cannot be dropped just because nothing reads
  a symbol from it. Tree-shaking then works only as far as Rollup's own analysis
  can prove purity on its own, which is well but not reliably, and not at all
  under bundlers that lean on the field instead.

  The promise is safe here, and it was checked rather than assumed. Across all
  eleven packages there are **no bare side-effect imports** (`import "./x.css"`),
  **no top-level writes to `window`, `document` or `globalThis`**, and **no CSS
  files at all** — styling is Tailwind classes, so nothing depends on import order
  to paint. That last one is the usual reason a package cannot make this promise,
  and it does not apply: there is no stylesheet here to be stripped.

  Module-level state that some modules do hold (a `Map` built at module scope) is
  not a blocking side effect — such a module is still only retained when something
  imports from it, which is exactly the behaviour wanted.

  What it is worth today was measured rather than guessed, and it is small:
  Home Helper's whole bundle came out 2,562 bytes lighter with the field than
  without it (3,647,634 against 3,650,196, same container, same inputs, both
  green) — 0.07%. Rollup was already proving most of this on its own.

  So this is insurance, not an optimisation. It guarantees the behaviour instead
  of leaving it to a bundler's analysis, and it matters more for anything that
  leans on the field rather than deriving the answer, where the current absence
  means no tree-shaking across this boundary at all. The related measurement, for
  scale: importing `RowActions` alone costs 58 KB more through the barrel than
  through its subpath, while in a file that already imports `DataTable` the two
  are byte-identical.

## 4.2.0

### Minor Changes

- 7e8ce97: `useApiMutation` accepts hook-level `onError` / `onSuccess` / `meta`. Caller `onSuccess` runs after `invalidateKeys` invalidation; hook-level `onError` doubles as the opt-out signal for an app-wide `MutationCache.onError` default toast (global handlers can't see mutate-time callbacks), with `meta: { silenceErrorToast: true }` as the handler-less opt-out.

## 4.1.0

### Minor Changes

- 7f8a9f5: Error-contract hardening: `apiFetch` now normalises no-response failures into typed errors (`ApiError{status: 0, code: "network_error"}` for offline/DNS/TLS, `code: "request_timeout"` for an elapsed new `timeoutMs` option, caller aborts re-thrown untouched); `useGetRequest` applies a 30s default GET timeout (`timeoutMs` option, `null` disables); new `queryDefaults` subpath exports `sharedQueryRetry` / `defaultShouldRetry` / `defaultRetryDelay` — no retry on 4xx or timeout, 2× capped backoff on 5xx/network.

## 4.0.1

### Patch Changes

- 4fc115b: Stop `useOptionsEnrichment` from returning a new `enrichedModelData` identity on
  every render.

  `dataByUrl` was memoized on `[sources, queries]`, but `useQueries` returns a
  fresh array each render by design, so the memo never hit. That gave
  `enrichedModelData` a new identity every render, which invalidated every
  consumer memo chained off it — most importantly the `columns` memo in each
  page's table-data hook, forcing TanStack Table to rebuild its column and row
  models on any unrelated state change.

  The cache is now keyed on the individual `data` references, which react-query
  keeps stable across refetches that return equal payloads.

  Measured on Print-Tracker's Print Jobs page (1303 rows), switching filter-bar
  tabs: ~150–210 ms per switch before, ~43–56 ms after.

## 4.0.0

### Major Changes

- 1c61ce6: Remove `useBokehChart` (dead since `BokehLineChart` was removed from
  `@bcl32/charts` in 3.0.0). `useBokehChart`, `BokehChartData`, and
  `GraphOptions` are no longer exported from `@bcl32/hooks`.

## 2.3.0

### Minor Changes

- ddc65e5: feat(hooks,filters): auto-enrich options_source URLs

  @bcl32/hooks gains useOptionsEnrichment, a hook that fetches every
  attr.options_source.url declared on a ModelData and injects the response
  as attr.options. @bcl32/filters' useEntityFilters now calls it internally
  and returns enrichedModelData, so consumers can drop manual enrichment
  calls and pass enrichedModelData straight to DataTable / forms.

## 2.2.8

### Patch Changes

- 4b98b89: feat(hooks,forms,datatable): structured ApiError system + cascade-delete conflict UX
- 45dcfbc: fix(forms,hooks,utils): standardize @tanstack/react-query as peerDep + externalize in tsup

## 2.2.7

### Patch Changes

- 94e4ba1: feat(hooks,forms): multipart auto-detect in mutations + file type in FormElement

## 2.2.6

### Patch Changes

- 62396de: Fix version bump that was missed by the previous auto-bump system
