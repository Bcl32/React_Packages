# @bcl32/filters

> Composite filter-and-chart library: React context, UI filter controls, chart-based drill-down filters, and pure data utilities for filtering arbitrary datasets described by a `ModelData` schema.

| | |
|---|---|
| **Package** | `@bcl32/filters` |
| **Version** | `5.1.0` |
| **Tier** | `composite` |

See the [packages overview](../00-OVERVIEW.md) for how this package fits into the monorepo.

---

## Purpose

`@bcl32/filters` provides an end-to-end filtering layer for tabular/list datasets:

- **React context** for sharing filter state across a component tree (`FilterProvider`, `useFilterContext`).
- **UI filter controls** — text (`DebouncedTextFilter`), number range (`DebouncedNumberFilter`), options (`OptionsFilter`), and datetime (`TimeFilter`).
- **Chart-based drill-down filters** — bar, line, pie, stacked bar, and histogram via `ChartFilter` and its leaf chart components.
- **Pure data utilities** — build, apply and resolve filters (`CreateFilter`, `ApplyFilters`, `GetActiveFilters`, `resolveFilterKind`, etc.). Building the initial filter map and processing the dataset are internal to `useEntityFilters`.
- **Orchestration hooks** — `useEntityFilters` (top-level wiring) and `useDataTableFilterBar` (the bar: search, add-picker, chips, card panel — folding inside a table toolbar, or always open via `collapsible: false`), with `PageFilterBar` laying the always-open form out at the top of a page.

A dataset is described by a `ModelData` schema (re-exported from `@bcl32/data-utils`); each `ModelAttribute` drives the filter type, empty value, options, source kind, selection mode, display, primary-filter routing, and sort order.

---

## Install & Import

This is a workspace package; consumers depend on it via the `workspace:` protocol:

```jsonc
// package.json
{
  "dependencies": {
    "@bcl32/filters": "workspace:^3.2.0"
  }
}
```

Import from the barrel (`.`) or from a per-export subpath:

```ts
// Barrel import (covers all exports, including EntityGroupCards / useEntityGroups)
import { useEntityFilters, useDataTableFilterBar } from "@bcl32/filters";

// Subpath imports (better tree-shaking; available for most exports)
import { useEntityFilters } from "@bcl32/filters/useEntityFilters";
import { FilterProvider } from "@bcl32/filters/FilterProvider";
import type { ModelData, Filters } from "@bcl32/filters/types";
```

> **Note:** `EntityGroupCards`, `useEntityGroups`, `getGroupableAttrs`, `useDataTableFilterBar`, and `useFilterVariant` have **no dedicated subpath entry** in `package.json` exports — reach them only via the `.` barrel import.

---

## Public Exports

### Context

| Name | Kind | Signature / Props | Description |
|---|---|---|---|
| `FilterProvider` | component | `({ filters: Filters, changeFilters: (name, key, value) => void, variant?, commitDelay?, children }) => JSX.Element` | Context provider wrapping children with `FilterContext`. Memoises the context value. `commitDelay` (ms, default 500) is how long the number and text controls wait before writing; `0` writes at once, for a host that may unmount the control at any moment (the Add filter dialog), where a pending write would be lost. |
| `useFilterContext` | hook | `() => FilterContextValue` | Returns `{ filters, change_filters }`. **Throws** if called outside a `FilterProvider`. |

### Filter UI components

| Name | Kind | Signature / Props | Description |
|---|---|---|---|
| `FilterElement` | component | `({ filter_data: FilterData }) => JSX.Element` | Dispatcher rendering the correct leaf filter (`DebouncedTextFilter`, `DebouncedNumberFilter`, `OptionsFilter`, or `TimeFilter`) based on `filter_data.type`. |
| `FiltersSummary` | component | `({ active_filters: Filters }) => JSX.Element \| null` | Human-readable summary of active filters with per-filter Reset buttons. Reads from `FilterContext`. |
| `DebouncedTextFilter` | component | `({ name: string }) => JSX.Element \| null` | Text input with a debounce (500 ms, or the provider's `commitDelay`) and equals/contains rule toggle. Reads/writes its filter from `FilterContext` by name. Text equal to the filter's current value is not re-sent. |
| `DebouncedNumberFilter` | component | `({ name: string }) => JSX.Element \| null` | Dual-thumb Radix slider plus min/max boxes with Min/Max snap buttons and +/− nudges. Each box holds draft text and commits it on blur or Enter, at once, through `parseNumber`: clamped into the data's range, an inverted pair swapped, an emptied box back to its edge, unreadable text kept and marked (`aria-invalid`), Escape reverting, an untouched box writing nothing. ArrowUp/ArrowDown in a box apply the draft then step (Shift = 10 steps); the +/− buttons are out of the tab order. The step is about 100 per range rounded to 1/2/5 × 10ⁿ (≥ 1 on `integer` columns, ≥ the last decimal place on a column with `decimals` — money 0.01; a unit adapter's `step` wins), from the internal `numberRange.ts`. The slider and histogram keep the debounce (500 ms, or the provider's `commitDelay`), and a range equal to the committed one is never re-sent. Numbers go through the app's `NumberAdapter`. |
| `OptionsFilter` | component | `({ name, options, display?, selection?, cell_shape?, colour_presets? }) => JSX.Element \| null` | Multi-display options filter supporting combobox, dropdown, chip-toggle, toggle-buttons, and swatch-grid (colour picker with API fetch) display modes, with any/all rule toggle. An option may carry its own `icon` (drawn instead of the page's `optionIcons` mark), a `count` (shown after the label) and `disabled` (greyed out); sub-filters set all three. |
| `TimeFilter` | component | `({ name: string }) => JSX.Element \| null` | `@bcl32/utils/DateTimePicker` pair for start/end times (MUI's `MobileDateTimePicker` removed in 3.2.0), with a Reset button and Edit Shortcuts dialog. Reads/writes from `FilterContext`. |
| `BooleanFilter` | component | `({ name, title?, onRemove? }) => JSX.Element \| null` | Yes/no filter. Segmented Any · Yes · No by default, plus Unknown on a `nullable` field; a single checkbox when the filter's `display` is `"checkbox"` (ticked = `checkedValue`, default `true`, labelled `checkedLabel`). A nullable field always gets the segmented control. |
| `AddFilterPicker` | component | `({ catalog, onAdd(field), label?, emptyHint?, open?, onOpenChange?, size? }) => JSX.Element` | "+ Add filter" as a small dropdown: the addable attributes by kind, each with its span and a preview of its data. Choosing one adds the filter empty. The default of `useDataTableFilterBar`. |
| `AddFilterDialog` | component | `({ catalog, filters, datasetStats, dataset?, onAdd(field, value, { rule }), label?, open?, onOpenChange?, size?, preferredFields?, optionSizes?, optionIcons?, groups?, commonFiltersStorageKey? }) => JSX.Element` | "+ Add filter" as a dialog: a tab per topic, and under the tabs the real controls over filters that are not on the page yet (their own `FilterProvider`, `commitDelay` 0). **What a tab shows:** the first tab, *Common*, is a board of one-click values for up to six unused attributes (`preferredFields` first; common values of a text or options column, quartile ranges of a number column, from the internal `quickPicks.ts`; the tab is left out when no attribute qualifies or there is no `dataset`); **The reader's own Common:** a star beside every control's title (and beside the title of an attribute opened on its own) puts it on Common or takes it off, and each Common tile has a × to take it off. The first change turns the suggested tiles into the reader's own list, shown exactly as chosen from then on (an attribute already on the page stays, with an "on page" mark; one with no common values says so); "Back to the suggested ones" drops the list. It is kept in localStorage under `commonFiltersStorageKey`, or until the page is left without one; an emptied Common keeps its tab. every other tab is a *topic*: all of its attributes' controls side by side, each with up to four one-click values, and beneath them a line naming the topic's attributes that have nothing to filter on. A control's title opens that *attribute on its own*, its control large, with "Back to" the tab it was opened from. **Search** (the box in the header) replaces the tab's page with the matching attributes from every tab, in tab order; choosing a tab ends the search. Enter in the box goes into the first control shown and Ctrl+Enter adds; ← → Home End move along the tabs. **Collecting:** every value set, on any tab, is held in the footer as a chip (click to open that attribute under its own tab, × to drop it) with the rows they would leave between them, counted among the rows the page shows now (needs `dataset`); a tab shows how many of its attributes are set. Add calls `onAdd` once per collected filter, with its value and rule, and closes; with nothing set and one attribute open, "Add empty filter" adds it as the dropdown would. **Board clicks:** with nothing collected a click adds that one filter and closes; with Shift held, or once something is collected, it joins the collection. Esc discards everything. On a narrow screen the tab strip scrolls sideways and the controls stack in one column. A page opts in with `useDataTableFilterBar`'s `addFilterUi: "dialog"`. **Tabs:** the kinds of filter, or with `groups` (`AddFilterGroups`: `{ sections: [{ title, fields }], tucked? }`) the page's own topics in the page's order; a field in no section goes under "Other", an unknown field is ignored, and `tucked` fields (hashes, identifiers, byte sizes) make a last "Rarely used" tab, off the board, still found by search. **Number columns** with eight or more values, opened on their own, get the internal `RangeHistogram` above the card (which then drops its own small strip): 32 bars, or one per value on a whole-number column spanning 40 or less; drag across the bars for a range, drag an edge to adjust, click a bar for its range, arrow keys on an edge move it a bar; values land on round numbers and an edge at the plot's end means no limit on that side. A column whose median sits in the first 15% of its span opens on a log axis (Log / Linear toggle). The arithmetic is the internal `histogramScale.ts`. |
| `TimeEditDialog` | component | `({ filters, name, change_time_filter, change_filters }) => JSX.Element` | Dialog body for time filter shortcuts (Past Day/Week/Month/Year) and incremental +/- adjustments by a configurable unit; date/time inputs use `@bcl32/utils/DateTimePicker`. |

### Chart filter components

| Name | Kind | Signature / Props | Description |
|---|---|---|---|
| `ChartFilter` | component | `({ chart_metadata: ChartMetadata, chart_data: ChartDataEntry[] }) => JSX.Element` | Dispatcher rendering the correct chart (bar, line, pie, bar-switcher, stacked_bar, histogram) based on `chart_metadata.type`; clicking writes to `FilterContext`. |
| `BarChartFilter` | component | `({ name: string, chart_data: ChartDataEntry[] }) => JSX.Element` | Clickable vertical recharts `BarChart` that sets an options or string filter value on bar click. |
| `BarChartSwitcher` | component | `({ name: string, chart_data: ChartDataEntry[], subkeys: string[] }) => JSX.Element` | Bar chart with subkey toggle tabs (e.g. time-series with multiple metrics). Does **not** write to `FilterContext`. |
| `StackedBarChart` | component | `({ name: string, chart_data: ChartDataEntry[], subkeys: string[] }) => JSX.Element` | Stacked recharts `BarChart` rendered from `chart_data` using `subkeys`. Does **not** write to `FilterContext`. |
| `LineChartFilter` | component | `({ name: string, chart_data: ChartDataEntry[] }) => JSX.Element` | recharts `LineChart` for time-series count data. Display-only; no filter click interaction. |
| `PieChartFilter` | component | `({ name: string, chart_data: ChartDataEntry[] }) => JSX.Element` | Clickable recharts `PieChart` that sets an options or string filter on slice/legend click. |
| `Histogram` | component | `({ name: string, chart_data: ChartDataEntry[] }) => JSX.Element` | Bar chart using `count` + `range`/`x0` fields from `ChartDataEntry`. Display-only; no filter interaction. |

### Orchestration hooks & grouping

| Name | Kind | Signature / Props | Description |
|---|---|---|---|
| `useEntityFilters` | hook | `(dataset, ModelData, { dynamicFilters?, initialValues?, subFilters? }) => UseEntityFiltersReturn` | Top-level orchestration. `initialValues` (`{ [field]: value }`) sets opening values once, when the filters are first built (URL drill-throughs, page defaults); a field whose filter is created on demand is added pinned. The return includes `setFilterValue(key, value)`, which changes a filter or creates it pinned, and `addFilter(field, initial?, { pinned?, rule? })`, where `rule` sets the comparison rule that `initial` cannot carry. Both route values through the per-kind checks addFilter uses. Also: runs `useOptionsEnrichment`, initialises `Filters` from `ModelData` + `DatasetStats`, re-syncs options on enrichment, applies filters via `ProcessDataset`. Returns filters, callbacks, filtered data, stats, counts, and `enrichedModelData`. `subFilters` (`{ [parentField]: SubFilterSpec }`) opens a toggle group under each selected value of an options filter, keyed `<parentKey>><value>` and kept in step with the parent on every write (deselecting the value removes it and its choices). Its options come from the spec's fixed list or, failing that, the distinct values of `derive.field` among that value's rows; the returned `filters` carry per-option counts under every other active filter. See `subFilters.ts`. |
| `useDataTableFilterBar` | hook | `({ filters, changeFilters, activeFilters, filteredCount, totalCount, addFilter?, removeFilter?, filterCatalog?, addFilterUi?, datasetStats?, dataset?, filterGroups?, commonFiltersStorageKey?, searchIndex?, columns?, columnVisibility?, hasPrimaryFilters?, hiddenFields?, optionSizes?, optionIcons?, collapsible?, size? }) => DataTableFilter` | Builds the filter bar: a search box, the "+ Add filter" picker, a "Filters" toggle and one chip per active filter (`toolbar`), and the card panel (`panel`). `addFilterUi` chooses what "+ Add filter" opens: `"picker"` (default) is the `AddFilterPicker` dropdown, `"dialog"` is `AddFilterDialog`, which needs `datasetStats` (from `useEntityFilters`; without it the dropdown is drawn) and uses `dataset` (the unfiltered rows) for its counts, one-click values and large histogram; `filterGroups` is the dialog's `groups` (topics and tucked fields), and `commonFiltersStorageKey` is where it keeps the reader's own Common tab. `collapsible` (default `true`) puts the panel behind the toggle; `false` drops the toggle, keeps the cards always on screen, renders nothing when no card is mounted, and makes keyboard targeting's `reveal` scroll the bar into view instead of unfolding it. `size` (`"default"` \| `"large"`) scales the search box, picker, toggle and chips; `large` chips gain a fill, ring and weight — pair it with `PageFilterBar`. The result also carries each piece on its own — `search`, `addPicker`, `toggle`, `chips`, `activeCount` — for a page that arranges them itself. **Creates its own `FilterProvider` internally.** `optionSizes` / `optionIcons` (keyed by field) set a toggle-buttons filter's size (`tile` stacks a mark over the label) and the mark in front of each option. A sub-filter's own `optionSize` applies when the page names none. **What the search box finds** (`searchIndex`, from `useEntityFilters`): it matches typed text against each column's distinct values, not against the rows, and suggests the filter a match would set. A text column lists up to 5000 distinct values of 60 characters or fewer; a longer value is searched but not listed, so text found in one is offered as `<Column> contains "…"`, as it always is for a column with more values than the index holds. A text column with no counted values (a textarea) is offered the same way only when nothing else matched. `name: text` searches a column's text directly at any time. |
| `PageFilterBar` | component | `({ filter: DataTableFilter, title?, leading?, trailing?, className? }) => JSX.Element` | Lays a `collapsible: false` bar out at the top of a page: one wrapping row of `title` "(shown/total)" · `leading` · search · add-picker · chips · `trailing` (pushed right), the cards beneath. The table beneath then takes no `title` (optional in `@bcl32/datatable` ≥ 2.19) and no `filter`. For pages whose filters govern more than the table — a colour wheel, a map, facet rows. |
| `useEntityGroups` | hook | `(dataset, modelData, attrName, options?) => { groups: EntityGroup[], attr: ModelAttribute \| null }` | Groups a dataset by a named options attribute, counting occurrences per value across `scalar`, `scalar-array`, and `object-array` source kinds; resolves an optional visual via `GroupVisualResolver`. |
| `getGroupableAttrs` | util | `(modelData: ModelData) => ModelAttribute[]` | Returns attributes where `filter === true` and `filter_type === 'options'`; used to populate groupBy selectors. |
| `rowGroupValues` | util | `(row, attr: ModelAttribute) => RowGroupValue[]` | Which group(s) one row belongs to for one attribute — several for the multi-valued kinds. `useEntityGroups` counts through this, so a consumer that *places* rows (the DataTable board layout assigning cards to lanes) can place them through the same function and cannot disagree with the counts. Returns `[{ value: '_none' }]` for an empty/null value. |
| `EntityGroupCards` | component | `({ dataset, modelData, groupBy, groupableAttrs, onGroupByChange, onSelect, resolveVisual?, title?, onEmptySwitchToTable? }) => JSX.Element` | Card grid grouping entities by an options attribute; includes a `ToggleGroup` to switch groupBy field, click-to-select cards, and an optional empty-state escape hatch. |

### Keyboard targeting

Filter state lives in per-page React state and there is no provider at the app
root, so reaching a filter from outside the page that owns it needs its own
plumbing. Two mechanisms, split by what they have to touch:

`FilterSearchHotkey` only moves focus, so it finds its targets through a DOM
attribute. `FilterTargeting` (3.5.0) has to call React callbacks — expand the
panel, add a filter — so `useDataTableFilterBar` publishes itself to a
module-scoped registry instead.

| Name | Kind | Signature | Description |
|---|---|---|---|
| `useFilterSearchHotkey` | hook | `({ key?, enabled? }) => void` | Binds a global "jump to the filter search box" key (default `/`). Mount once at the app layout. Repeated presses cycle the page's bars in visual order. |
| `focusFilterSearch` | util | `() => boolean` | The same jump, callable directly (the command palette offers it as a command). Returns false when the page has no search box, so the caller can leave the keystroke alone. |
| `releaseFilterSearch` | util | `(el: HTMLElement \| null) => void` | Step back out, restoring focus to wherever the hotkey took it from. Called by `FilterSearchBar` on Escape with an empty query. |
| `requestFilter` | util | `(field: string, options?: { path?: string }) => void` | Reveal `field`'s filter and focus its control, adding the filter first if it isn't mounted. A combobox opens its list on focus, so an options filter lands ready to type a value. |
| `requestFilterSearch` | util | `(options?: { path?: string }) => void` | `focusFilterSearch`, but queued — safe to call before the target page exists. |
| `requestAddFilter` | util | `(options?: { path?: string }) => void` | Open the "+ Add filter" picker. |
| `registerFilterBar` | util | `(handle: FilterBarHandle) => () => void` | Publishes a bar. `useDataTableFilterBar` calls this; consumers do not. |
| `pumpFilterRequests` | util | `() => void` | Retry the pending request. Called by a bar whenever its filters, catalog or open state change. |
| `FILTER_SEARCH_ATTR` | const | `"data-filter-search"` | Marks a search input as a jump target. |
| `FILTER_FIELD_ATTR` | const | `"data-filter-field"` | On each rendered filter card, carrying the filter **key** — a duplicate instance is `"tags#2"`, so the key distinguishes it from the original beside it. |
| `FILTER_HEADER_ATTR` | const | `"data-filter-header"` | On the shared header row, so control-focus can skip its rule pill and ✕. |

**Requests are queued, never immediate.** Every step can legitimately fail on
the first try — the route hasn't changed, the bar hasn't mounted, the dataset
hasn't loaded so `addFilter` returns null, the new card isn't in the DOM until
React commits. Each attempt gets one step further and the request expires after
8s. This is what lets a shortcut navigate to another entity's page and act once
it arrives.

**Pass `path` whenever you navigate first.** `navigate()` calls
`history.pushState` synchronously while React has not re-rendered, so for one
moment the URL says the new page while the *old* page's bar is still mounted.
`path` pins the request to a route; without it, a field name two entities share
(`name`, `tags`) is answered by whichever page the user was looking at.

Bars are picked visible-first, topmost-first, scoped to the same layer
`FilterSearchHotkey` uses — a picker table inside an open modal outranks the
page behind it. Combined with `path`, that is why no call site has to identify
its entity.

### Pure data utilities

| Name | Kind | Signature / Props | Description |
|---|---|---|---|
| `ApplyFilters` | util | `(data: unknown[], filters: Filters) => Row[]` | Applies a `Filters` map to a dataset (AND); supports string (equals/contains; no rule means contains), number (range), options (any/all/equals over scalar / scalar-array / object-array), and datetime filters. Each kind's matching lives in one internal table (`src/predicates.ts`), shared with `GetActiveFilters`, `emptyFor` and `addFilter` seeding. Sub-filters are tested per parent, together: each narrows only the rows in its own parent value, and a row in several selected values is kept when any of them keeps it. |
| `GetActiveFilters` | util | `(filters: Filters) => Filters` | Returns only the filters whose current value differs from `filter_empty` — the same filter objects, not copies. |
| `GetSubkeyValues` | util | `(chart_metadata: ChartMetadata, stats: DatasetStats) => string[]` | Extracts ordered subkey names from a `DatasetStats` `count` stat entry; used to populate `subkeys` arrays for chart components. |
| `resolveFilterKind` | util | `(attr: ModelAttribute) => FilterKind \| null` | The single answer to "what kind of filter is this attribute?", shared by `CreateFilter`, `BuildFilterCatalog` and `BuildFilterSearchIndex`. `null` = not filterable. A boolean is `"boolean"`; a declared `filter_type` is kept only if it's `number`, `datetime` or `string`; anything else is `"options"`. `dynamicFilterKind` is the same function under its former name. |
| `emptyFor` | util | `(type: FilterValue["type"]) => unknown` | The default `filter_empty` for a type, matching the Python generator. `CreateFilter` uses it when a hand-written attribute declares none. |
| `reconcileSubFilters` | util | `(filters, specs, rows) => Filters` | Brings the sub-filters in line with their parents: one per selected parent value, none for a value no longer selected; options rebuilt each pass, kept choices that still exist. `useEntityFilters` runs it on every write. |
| `withSubFilterCounts` | util | `(rows, filters) => Filters` | Puts a `count` on each sub-filter option (rows it leaves under every other active filter) and disables a zero option unless it is chosen. Display only. |
| `subFilterKey` | util | `(parentKey, value) => string` | A sub-filter's key, `<parentKey>><value>`. |

### Types

| Name | Kind | Signature / Shape | Description |
|---|---|---|---|
| `FilterValue` | type | `{ type, value, rule, filter_empty, options, cell_shape, selection, display, value_key, label_key, colour_presets, checkedValue?, checkedLabel?, nullable?, primaryFilter, attr?, parent?, subOptions?, optionSize? }` | Core per-filter state shape. `type` is a `FilterKind`: `"string" \| "number" \| "datetime" \| "options" \| "boolean"`. A boolean's `value` is a `BooleanFilterValue`. `attr` is the model attribute the filter was built from, held by reference, so keys `CreateFilter` doesn't copy (`unit`, `searchAliases`) are still readable. Read the live option list from `options`, not `attr.options`; `useEntityFilters` swaps in the enriched attribute when fetched options arrive, so the two agree. Never write to `attr`. `parent` / `subOptions` / `optionSize` are set only on sub-filters. |
| `FilterKind` | type | `"number" \| "datetime" \| "string" \| "boolean" \| "options"` | The picker's and search's kind: the four runtime types plus `"boolean"`. `FilterCatalogEntry.type` and `SearchFieldEntry.kind` hold one; both entries also carry `attr`. |
| `Filters` | type | `Record<string, FilterValue>` | The full filter state map. |
| `SubFilterSpec` | type | `{ options?(parent) => SubFilterOption[] \| null, derive?: { field }, title?(parent, { derived }) => string, size? }` | One parent field's sub-filter. `options` returning null falls through to `derive`; an empty list means no sub-filter for that value. |
| `SubFilterOption` | type | `FilterOption & { match?: { field, anyOf }, other? }` | Plain data: matches rows holding any of `anyOf` in `field` (case-insensitive); `other` matches rows no other option matches. |
| `FilterContextValue` | type | `{ filters: Filters, change_filters: (name, key, value) => void }` | Value held by `FilterContext`. |
| `FilterData` | type | `FilterValue & { name: string }` | A filter plus its name; used when rendering filter lists. |
| `FilterDisplay` | type | `'dropdown' \| 'combobox' \| 'chip-toggle' \| 'swatch-grid' \| 'toggle-buttons' \| 'segmented' \| 'checkbox'` | Display modes: the first five draw options filters, the last two booleans. |
| `BooleanFilterValue` | type | `true \| false \| 'unknown' \| null` | A boolean filter's value. `null` is no filter; `'unknown'` selects empty cells and is offered only on a `nullable` field. `initialValues` / `setFilterValue` also accept `"true"` / `"false"` / `"unknown"` and a one-element array of them (a group-lane drill-in). |
| `FilterOption` | type | `{ value: string, label: string }` | A single selectable option. |
| `FilterSelection` | type | `'single' \| 'multi'` | Options-filter selection mode. |
| `FilterCellShape` | type | `'scalar' \| 'scalar-array' \| 'object-array'` | What the row's cell holds (the `cell_shape` key, formerly `source_kind`). |
| `ChartMetadata` | type | `{ name, type, subkey?, subkeys? }` | Passed to `ChartFilter` and `GetSubkeyValues`. |
| `ChartDataEntry` | type | `{ name, length?, count?, fill?, range?, x0?, ...rest }` | A chart data row. |
| `ModelAttribute` | type | re-exported from `@bcl32/data-utils` | Describes a single model field with filter metadata. |
| `ModelData` | type | `{ model_attributes: ModelAttribute[], set_name? }` (re-exported from `@bcl32/data-utils`) | Schema describing a dataset. |
| `StatValue` | type | `{ name: string, value: unknown }` | One stat entry. |
| `DatasetStats` | type | `Record<string, StatValue[]>` | Per-field stats from `CalculateFeatureStats`. |
| `ProcessedDataset` | type | `{ active_filters, filteredData, datasetStats, filteredStats }` | Filtering results (`activeFilters`, `filteredData`, `datasetStats`, `filteredStats` on `useEntityFilters`' return). |
| `DatetimeFilterValue` | type | `{ timespan_begin: string, timespan_end: string }` | Datetime filter value. |
| `NumberRange` | type | `{ min: number, max: number }` | Numeric range bounds. |
| `ColourPresetsConfig` | type | `{ get_api_url: string, group_by?: string, subgroup_by? }` | Config for the swatch-grid colour fetch. |
| `ClickPayload` | type | `{ payload: { name: string, ...rest } }` | Single recharts click payload entry. |
| `ChartClickEvent` | type | `{ activePayload?: ClickPayload[] }` | recharts `onClick` event shape. |
| `DataTableFilter` | type | `{ toolbar, panel, filteredCount, totalCount, search, addPicker, toggle, chips, activeCount }` | Return shape of `useDataTableFilterBar`. `toolbar`/`panel` are the composed nodes `DataTable` renders; `search`/`addPicker`/`toggle`/`chips` are the same pieces individually (each `null` when absent). Render a piece *or* the composed `toolbar`, never both. |
| `UseEntityFiltersReturn` | type | `{ filters, changeFilters, addFilter, removeFilter, setFilterValue, filteredData, activeFilters, datasetStats, filteredStats, filteredCount, totalCount, enrichedModelData }` | Return interface for `useEntityFilters`. |
| `EntityGroup` | type | `{ value: string, label: string, count: number, visual?: ReactNode, isNone?: boolean }` | A group bucket from `useEntityGroups`. Drop the `count` and it is `BoardLane` from `@bcl32/datatable` — the board's lane headers are these tiles, expanded. |
| `RowGroupValue` | type | `{ value: string, label?: string }` | One row's membership in a group. `label` is set only for `object-array` kinds, which carry their own labels. |
| `GroupVisualResolver` | type | `(attr: ModelAttribute, value: string, sampleRow: Record<string,unknown> \| undefined) => ReactNode \| undefined` | Callback returning an optional visual (e.g. a colour swatch) for a group value. |

---

## Dependencies

### Internal (`@bcl32`)

| Package | Role |
|---|---|
| `@bcl32/utils` | UI primitives (e.g. `AnimatedTabs`, combobox views). |
| `@bcl32/hooks` | `useOptionsEnrichment` and other hooks consumed by `useEntityFilters`. |
| `@bcl32/data-utils` | Source of `ModelData` / `ModelAttribute` types and `CalculateFeatureStats`. |
| `@bcl32/charts` | recharts wrappers backing the chart filter components. |

### Peer dependencies

| Package | Range |
|---|---|
| `react` | `^18.2.0` |
| `react-dom` | `^18.2.0` |
| `dayjs` | `^1.11.10` |
| `recharts` | `^2.12.0` |
| `@radix-ui/react-toggle-group` | `^1.1.0` |
| `@radix-ui/react-slider` | `^1.2.1` |

### External dependencies

| Package | Range |
|---|---|
| `lucide-react` | `^0.447.0` |

_(`@mui/material`, `@mui/icons-material`, and `@mui/x-date-pickers` were removed in 3.2.0.)_

### UI libraries

- **lucide-react** — icons throughout (`Pencil`, `Plus`/`Minus`, `ListFilter`, `X`), replacing the old MUI icon buttons.
- **`@bcl32/utils/DateTimePicker`** — `TimeFilter` / `TimeEditDialog` date+time inputs (replaces MUI's `MobileDateTimePicker`).
- **Radix UI** — `@radix-ui/react-slider` (number filter), `@radix-ui/react-toggle-group` (toggle controls).
- **Tailwind CSS** — utility classes used throughout.
- **recharts** — consumed via the `@bcl32/charts` wrapper.

---

## Conventions & Patterns

A consumer must follow these to wire the package correctly:

1. **Filter controls need a `FilterProvider` above them.** Every leaf component reads `FilterContext` and returns `null` if it is absent. `useDataTableFilterBar` mounts one for its own panel, so a page only mounts its own provider for controls outside the bar (for example chart filters).

2. **Canonical consumer flow** (every app page uses this):
   `useEntityFilters(dataset, ModelData)` → pass `{ filters, changeFilters, activeFilters, filteredCount, totalCount }` (plus `addFilter`, `removeFilter`, `filterCatalog`, `searchIndex` for add-on-demand filters) to `useDataTableFilterBar` → hand its result to `DataTable` as `filter`, or render `toolbar` and `panel` yourself. Rows come from `filteredData`.

3. **`ModelData` must conform to the `@bcl32/data-utils` shape.** Each attribute drives `filter` type, empty value, options, `cell_shape`, `selection`, `display`, `primaryFilter`, and `filterOrder` — all of which flow into `InitializeFilters`.

4. **Chart-based filters** (`ChartFilter`) expect `ChartDataEntry[]` pre-computed server-side or via `CalculateFeatureStats`. The chart `onClick` writes directly to `FilterContext` by name (for the interactive bar/pie charts).

5. **Swatch-grid display** of `OptionsFilter` requires `colour_presets.get_api_url` to return `{ items: Array<{ colour_hex, id?, colour_name?, ...group_by fields }> }`.

6. **Primary filter routing:** `primaryFilter: true` on a `ModelAttribute` pins the filter to the front of the panel's responsive grid; `filterOrder` sorts within the pinned block. One exception, applied in `OrderFilters`: a filter on the `name` field always leads the pinned block, ahead of any declared `filterOrder` — including on pages whose pinned set is seeded from the table's columns rather than declared.

7. **Do NOT double-wrap `useDataTableFilterBar`.** It returns JSX nodes (`toolbar`, `panel`) for a table header area and **creates its own `FilterProvider` internally** — the caller must not also wrap it.

8. **Grouping helpers are barrel-only.** `EntityGroupCards`, `useEntityGroups`, and `getGroupableAttrs` are reachable only via the `.` barrel import (no dedicated subpath entry).

---

## Minimal Usage Example

```tsx
import { useEntityFilters, useDataTableFilterBar } from "@bcl32/filters";
import type { ModelData } from "@bcl32/filters";

const ProductModelData: ModelData = {
  set_name: "products",
  model_attributes: [
    { name: "title", filter: true, filter_type: "string" },
    { name: "price", filter: true, filter_type: "number" },
    { name: "category", filter: true, filter_type: "options", cell_shape: "scalar" },
  ],
} as ModelData;

function ProductFilters({ products }: { products: unknown[] }) {
  const {
    filters,
    changeFilters,
    filteredData,
    activeFilters,
    filteredCount,
    totalCount,
  } = useEntityFilters(products, ProductModelData);

  // The bar mounts its own FilterProvider for the cards; don't wrap it again.
  const bar = useDataTableFilterBar({
    filters,
    changeFilters,
    activeFilters,
    filteredCount,
    totalCount,
  });

  return (
    <>
      {bar.toolbar}
      {bar.panel}
      <p>
        Showing {filteredCount} of {totalCount}
      </p>
      <ul>
        {filteredData.map((row, i) => (
          <li key={i}>{String((row as { title?: unknown }).title)}</li>
        ))}
      </ul>
    </>
  );
}
```

---

## Known Smells & Caveats

These are documented quirks in the current source — be aware of them when relying on these exports:

| Area | Caveat |
|---|---|
| `OptionsFilter` (`src/OptionsFilter.tsx` ~L83-89) | **Dead display branch:** the `'dropdown'` and `'combobox'` cases render identical `ComboboxView` JSX (only the placeholder differs); one branch is redundant. |
| `BarChartSwitcher` (`src/BarChartSwitcher.tsx` ~L18) | **Unused `name` prop** — declared and destructured but never referenced in the component body. |
| `StackedBarChart` (`src/StackedBarChart.tsx` ~L19) | **Unused `name` prop** — declared, passed by `ChartFilter`, never used. |
| `Histogram` (`src/Histogram.tsx` ~L17) | **Unused `name` prop** — same pattern. |
| `FiltersSummary` | **Inconsistent context access:** calls `React.useContext(FilterContext)` directly with an unsafe cast instead of using the guarded `useFilterContext` hook (`FiltersSummary.tsx`, in the component and in `FiltersEntry`). |
| Exports map | `EntityGroupCards`, `useEntityGroups`, `getGroupableAttrs`, and `useDataTableFilterBar` have **no dedicated subpath entries** in `package.json` exports or `tsup.config.ts`; only the `.` barrel reaches them, blocking tree-shaking for subpath importers. |
| `src/utils.ts` | Not listed in `tsup.config.ts` entries or `package.json` exports. It is an internal helper (`capitalize`, `buildChartConfig`, `extractLabels`, `prettyOptionLabel`). |
| Mixed UI primitives (**resolved in 3.2.0**) | `DebouncedNumberFilter` used `@radix-ui/react-slider` while `TimeFilter` / `TimeEditDialog` used `@mui/x-date-pickers` + MUI `IconButton` — no single UI-primitive strategy within the same component family. As of 3.2.0, `TimeFilter`/`TimeEditDialog` use `@bcl32/utils/DateTimePicker` and lucide icons, closing the MUI half of this gap (Radix vs. the package's own `@bcl32/utils` primitives is a separate, still-open question). |

### Dead code

- `extractLabels` in `src/utils.ts` — defined and exported from `utils.ts` but not imported anywhere in the package's own source files.

---

[← Back to packages overview](../00-OVERVIEW.md)
