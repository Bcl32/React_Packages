# @bcl32/filters

## 5.10.1

### Patch Changes

- 873c36e: fix(filters): find every name in the filter search

## 5.10.0

### Minor Changes

- dfc28cc: Add filter dialog: a tab per topic in place of the sidebar list, each tab showing that topic's controls side by side; values set on several attributes are collected and added together; one click on the Common tab adds a filter; and the Common tab can be customised (a star beside each control, kept under the new `commonFiltersStorageKey`).

## 5.9.0

### Minor Changes

- 4f7c1dc: Add `AddFilterDialog`: "+ Add filter" as a dialog that lists the attributes beside the chosen one's real control, so a filter lands on the page already set. A page opts in with `useDataTableFilterBar({ addFilterUi: "dialog", datasetStats, dataset, filterGroups })`; the dropdown stays the default. `FilterProvider` gains `commitDelay`, and `addFilter` a `rule` option.

## 5.8.0

### Minor Changes

- def0add: feat(filters): a "mobile" variant, chosen on FilterProvider (or useDataTableFilterBar's `variant`): 44px touch targets, 16px inputs, sentence-case labels, no rule pills, an "All" item on toggle and chip rows, option rows that scroll sideways. "compact" stays the default and is unchanged. Toggle labels that are already mixed case ("openGrid", "eSUN") are no longer capitalised.

### Patch Changes

- Updated dependencies [f421a69]
  - @bcl32/hooks@4.3.1

## 5.7.0

### Minor Changes

- c650283: A field's unit is printed beside its number instead of inside its title. `schema_utils` 0.23.0 drops the "(cm)" from titles and sends `unit_label`, and this release reads it: a number box shows the unit inside its border, filter chips and search suggestions print it after the value, and a filter card's header and a table's card and sort labels add it in parentheses. A `UnitAdapter`'s suffix replaces the stored unit, so a field shown in inches reads "in" everywhere. New in `@bcl32/data-utils/numbers`: `displayUnit` and `labelWithUnit`. Publish this before regenerating any app's metadata with `schema_utils` 0.23.0, or those fields lose their unit.

### Patch Changes

- Updated dependencies [c650283]
  - @bcl32/data-utils@2.10.0

## 5.6.0

### Minor Changes

- 88e8c22: Numbers know their bounds, their decimal places and whether they are money (R13).

  - **data-utils**: `ModelAttribute` declares `min`, `max`, `min_exclusive`, `max_exclusive` and `decimals` (planned: schema_utils emits them next) and `format: "money"`. `parseNumber` refuses a value outside the bounds (`"range"`) and more digits than the field holds (`"decimals"`; money holds 2). `formatNumber` shows a column's `decimals`, prints money at its full places — as currency when the adapter carries one (`$1,249.50`) — and reads a plain decimal string (`"12.50"`) as its number instead of printing "—". New helpers: `numberDecimals`, `withinBounds`, `convertsUnits`, `currencySymbol`; `UnitAdapter` gains `currency`.
  - **utils**: `NumberAdapterProvider` takes `currency` (one per app) and `adapterFor` becomes optional.
  - **forms**: the reasons are named under the field ("Between 1 and 5", "More than $0.00", "2 decimal places at most") and block the submit; the number box takes native `min`/`max`, steps by the column's last place, and shows a money field's currency symbol. A currency-only adapter keeps the `number` box.
  - **filters**: the number card never steps finer than a column's last decimal place; chips, summary and search print money as currency.

### Patch Changes

- Updated dependencies [88e8c22]
  - @bcl32/data-utils@2.9.0
  - @bcl32/utils@2.16.0

## 5.5.0

### Minor Changes

- 8e9eda6: Numbers carry numbers, end to end, with one seam for unit conversion.

  - **data-utils**: `parseNumber` (typed text → stored number; `""` is null, unreadable text is an error, a fraction on an `integer` field is refused), `formatEditable` and `toNumberValue` in `./numbers`. `UnitAdapter` gains optional `parse`, `formatEditable` and `step`. `ModelAttribute` declares `integer` (planned: schema_utils emits it next).
  - **utils**: new `./NumberAdapter` — `NumberAdapterProvider`, `useNumberAdapter`, `NO_ADAPTER`, `AdapterResolver`. No provider means no change anywhere.
  - **forms**: the number box emits `number | null`, never the browser's string, so request bodies carry `12` and `null` where they carried `"12"` and `""` (a cleared optional number now saves as NULL instead of a 422). Edit diffs against a normalised row (a Decimal retyped is no change). An emptied non-nullable number, unreadable text and a fraction on an integer field are named under the field and block the submit.
  - **filters**: the number card's boxes hold draft text and commit on blur or Enter (clamp, swap an inverted pair, empty = no limit, unreadable text kept and marked, Escape reverts, arrow keys step); the step is a readable 1/2/5 × 10ⁿ; the +/− buttons leave the tab order; no echo write after an outside reset. Chips, summary, search and the add-filter picker read the app's `NumberAdapter`, and a typed search number is converted to the stored unit.

### Patch Changes

- Updated dependencies [8e9eda6]
  - @bcl32/data-utils@2.8.0
  - @bcl32/utils@2.15.0

## 5.4.1

### Patch Changes

- 39942aa: Every filter and form control has an accessible name.

  - utils: `Combobox` takes an `id`, put on its text input so a `<label htmlFor>` can name it.
  - forms: `FormElement`'s labels point at the id their control carries (`input_<name>`). The select, datetime, list, single_combobox, id_list and reference fields pointed at a bare name no element had.
  - filters: the number filter's min and max boxes are named "<label> minimum"/"maximum", and their +/− buttons "Raise/Lower <label> minimum/maximum". The text filter's box is named after its field.

- Updated dependencies [39942aa]
  - @bcl32/utils@2.14.0

## 5.4.0

### Minor Changes

- 84fdfa3: `ModelAttribute` declares every key: the 33 schema_utils writes, plus `accept`, `searchAliases`, `unit_label`, `description` and `groupBy`, and it has no index signature any more, so a misspelt key is a type error. Value types are honest where they were loose or wrong: `type` is `AttributeType | (string & {})`, `options` is `{value, label}[] | string[]` (was `unknown`), `filter_type` is `AttributeFilterType`, `filter_rule` is `string | null` (datetime and date filters carry null), `stats` is `unknown` (was `boolean`), and `cell_shape`, `selection`, `display`, `colour_presets` and `options_source` take their own types. `description` and `groupBy` are deprecated. `ModelData` adds `set_name`, `chart_filters`, `api_url_base` and `get_api_url` and keeps its index signature.

  `@bcl32/data-utils` exports the new `AttributeType`, `AttributeFilterType` and `AttributeOptionsSource`, and `FilterDisplay`, `FilterCellShape`, `FilterSelection` and `ColourPresetsConfig`, which moved down from `@bcl32/filters`. `@bcl32/data-utils/modelAttributeKeys` adds `MODEL_ATTRIBUTE_KEYS` (each key with its origin: generated, hand-written, react-only or planned), checked against the type with `satisfies`, so the list and the interface cannot disagree.

  `@bcl32/filters` re-exports the moved types from the same places as before, `FilterKind` is `AttributeFilterType | "custom"`, and `FilterData` is narrowed to `FilterValue & { name: string }` (it was an index signature). A filter built from an attribute whose `filter_rule` is null now gets `rule: undefined`, as the type always said.

  `@bcl32/hooks`' internal `AttrLike` drops its index signature. `@bcl32/forms`, `@bcl32/filters` and `@bcl32/datatable` read the newly declared keys without casts; nothing else changes at runtime.

- f8e738c: One number formatter. `@bcl32/data-utils/numbers` adds `formatNumber(value, attr?, opts?)` and `formatNumberRange(min, max, attr?, opts?)`: exact by default (at most 3 decimals, 3 significant digits below 1, thousands separators), `compact: true` for previews ("1.2M"), locale pinned to en-CA, and "—" for anything that isn't a finite number. A unit suffix and a `UnitAdapter` are in the options but off by default. The filter UI now prints numbers through it: the three private `formatBound` copies are gone, the chip and the summary show a set range exactly and alike (`12,012.346 – 1,234,567`; the summary's hyphen becomes an en dash), the Min/Max tooltips and typed search suggestions are exact, and the histogram's tick labels are compact.

### Patch Changes

- Updated dependencies [4df26c9]
- Updated dependencies [84fdfa3]
- Updated dependencies [f8e738c]
  - @bcl32/utils@2.13.0
  - @bcl32/data-utils@2.7.0
  - @bcl32/hooks@4.2.4

## 5.3.0

### Minor Changes

- b1869bc: feat(filters): custom sub-filters. A `CustomSubFilterSpec` hangs an app-drawn control under one value of an options filter — the app supplies the component, the predicate and the chip text (`CustomFilterDef`), the package gives it the sub-filter's scoping, ordering, chip and reset. `useEntityFilters`' `subFilters` takes a list of specs per parent field, so one value can carry a kind group and a custom control side by side; several sub-filters under one value AND together. New filter kind `custom`. A custom card may take the right half of the panel (`width: "half"`). `FilterHeader` is exported so a custom card can wear the same chrome.

## 5.2.0

### Minor Changes

- 4b24e43: feat(filters): per-field option sizes and icons for toggle filters; sub-filters (a scoped toggle group under each selected value of an options filter, via useEntityFilters `subFilters`)

### Patch Changes

- Updated dependencies [4b24e43]
  - @bcl32/utils@2.12.0

## 5.1.0

### Minor Changes

- cc323e0: A `date` filter kind for calendar-day fields: relative presets (Before today, Today, Next 7 days, Has a date, No date) stored as tokens, or an inclusive YYYY-MM-DD range, compared as days rather than instants so "from June 15" keeps June 15 west of UTC. Driven by `filter_type: "date"` from bcl32-schema-utils; metadata still declaring `string` keeps its text box.

### Patch Changes

- Updated dependencies [9920c6f]
  - @bcl32/hooks@4.2.3

## 5.0.1

### Patch Changes

- 99d2a85: fix: dropdowns carry ids, so same-named records can be picked
- Updated dependencies [99d2a85]
  - @bcl32/utils@2.10.4
  - @bcl32/data-utils@2.6.4
  - @bcl32/hooks@4.2.2

## 5.0.0

### Major Changes

- 5c3c6fd: Booleans become their own filter type, and `source_kind` is renamed to `cell_shape`. Apps need ModelData from schema_utils 0.18 or later.

  - **Boolean filters.** A boolean attribute builds a `type: "boolean"` filter whose value is `true`, `false`, `"unknown"` or `null` (no filter), replacing the options filter over a Yes/No list. Yes and No can no longer both be selected. Yes matches `true` and No matches `false`. On a `nullable` field, Unknown matches an empty cell. Metadata that still describes booleans as options filters builds the boolean filter too.
    - New `BooleanFilter` control: a segmented Any · Yes · No by default (plus Unknown on a nullable field), or a single checkbox with `display: "checkbox"`, `checkedValue` and `checkedLabel` ("Hide archived"). A nullable field always gets the segmented control.
    - Chips read "Archived", "Not archived" or "Archived: unknown", and a checkbox's checked side reads as its own label.
    - Search suggests Yes / No (/ Unknown) and writes the boolean value, chart clicks write `true` / `false`, and booleans stay groupable (lanes Yes / No).
    - `initialValues`, `setFilterValue` and `addFilter` take `true` / `false` / `"unknown"`. They also accept `"true"` / `"false"` / `"unknown"` and a one-element array of them, which is what a group-lane drill-in passes. `seedFilter` no longer skips a `false` seed.
  - **Removed:** `filterTypeFor`. A filter's `type` is now its kind (`FilterValue["type"]` is `FilterKind`).
  - **Renamed, no alias:** `source_kind` → `cell_shape` on attributes and filters, and the `FilterSourceKind` type → `FilterCellShape`. `OptionsFilter`'s `source_kind` prop is now `cell_shape`. `resolveFilterKind` throws on an attribute that has `source_kind` but no `cell_shape`, naming the field and asking for a ModelData regeneration, so un-regenerated metadata fails loudly instead of matching tag and colour lists as single values.
  - New types `BooleanFilterValue` and `FilterCellShape`. `FilterDisplay` gains `"segmented"` and `"checkbox"`, and `FilterValue` gains `checkedValue`, `checkedLabel` and `nullable`.

## 4.0.0

### Major Changes

- 9e4e9d2: Filter matching moves into one per-kind table, unused exports are removed, and the filter text, chart clicks and seeding get tests.

  - **Removed** (no app imports them): `GroupFilters`, the `GroupedFilters` type, `AllFilters`, and `FilterValue.timespan_begin` from `@bcl32/filters`; `StatsTable` from `@bcl32/datatable`. The `./AllFilters`, `./GroupFilters`, `./InitializeFilters`, `./ProcessDataset`, `./FilterContext` and `./StatsTable` subpaths are gone, and `InitializeFilters`, `ProcessDataset` and the raw `FilterContext` are internal: use `useEntityFilters`, `FilterProvider` and `useFilterContext`.
  - `ApplyFilters`, `GetActiveFilters`, `emptyFor` and `addFilter`'s opening value now read one internal table of per-kind rules (`src/predicates.ts`), keyed by `FilterKind` so booleans already have a slot. Matching rules are unchanged except:
    - A string filter with no `rule` now matches as `contains`. It used to count as active (showing a chip) while matching every row.
    - `GetActiveFilters` returns the filter objects themselves. It no longer copies a moved datetime start with `timespan_begin: "filter"`, which nothing read.
  - Chip text, summary text, the bar/pie click logic and `addFilter` seeding moved into small internal modules with characterization tests; their output is unchanged. The number filter's typed input has its first component test (jsdom).

### Minor Changes

- 03a04c9: Filters, catalog entries and search entries now carry the model attribute they were built from, and one function decides every attribute's filter kind.

  - `FilterValue.attr` (optional), `FilterCatalogEntry.attr` and `SearchFieldEntry.attr` hold a reference to the attribute, so keys `CreateFilter` doesn't copy (`unit`, `searchAliases`, anything added later) reach the filter UI without another copy list. When fetched options arrive, `useEntityFilters` now swaps in the enriched attribute along with `options`, so `filter.attr.options` and `filter.options` agree.
  - New `resolveFilterKind`, `filterTypeFor` and `emptyFor`, plus the `FilterKind` type. `CreateFilter`, `BuildFilterCatalog` and `BuildFilterSearchIndex` all resolve kinds through `resolveFilterKind`. `dynamicFilterKind` remains as the same function; `DynamicFilterKind` and `SearchFieldKind` are aliases of `FilterKind`.
  - `CreateFilter` resolves an invalid declared `filter_type` (such as `"select"`) to an options filter, matching what the picker already showed, instead of building a filter no control understood.
  - Fix: a number, text, datetime or options attribute with no `filter_empty` now builds like a generated one instead of throwing (B3). Security-Benchmarks' hand-written judge-score filters could not be added from the picker.
  - Fix: datetime bounds follow the resolved filter type (B9). A date field declared as a datetime filter is bounded by its data, and a datetime field declared as a string filter no longer throws.

- d262610: `useEntityFilters` gains an `initialValues` option and a `setFilterValue` function, so pages stop writing filter value shapes by hand.

  - `initialValues: { [field]: value }` sets opening values (a URL drill-through, a page default such as "Archived: No") once, when the filters are first built. There's no need to wait for the filters in an effect, and a field whose filter is created on demand is added pinned.
  - `setFilterValue(key, value)` changes a filter, or creates it pinned when it doesn't exist yet. An empty value clears it, and clearing a filter that isn't there does nothing.
  - Both take the same value shapes as `addFilter`'s `initial` and go through the same per-kind checks. For example, an empty datetime start keeps the data's earliest date instead of becoming an invalid date that matches no rows.

## 3.11.0

### Minor Changes

- 13daf3b: The barrel may no longer publish what the exports map does not

  Three surfaces answer "what is public" here: the exports map, the build's
  entry list, and `src/index.ts`. `tsup-entries.ts` derived the second FROM the
  first so those two cannot disagree; the barrel was left independent, and
  `RowEditButton` is what that cost — re-exported from `index.ts`, absent from
  the map, therefore never built, therefore unreachable at
  `@bcl32/datatable/RowEditButton`. It failed in a consumer's CI, one repo away,
  after release.

  `.github/scripts/check-barrel.mjs` closes it. Every module the barrel
  re-exports must either be named in the exports map or listed in
  `bcl32.barrelOnlyModules` — public both ways, or barrel-only on purpose. The
  check compares two files, so it runs ungated and before the build, and a stale
  list entry (a module that has since gained a subpath, or left the barrel) is an
  error in its own right. Nothing can infer this intent, which is why it is asked
  for rather than derived: a module re-exported from the barrel and nowhere else
  is indistinguishable from one deliberately kept off the subpath list.

  **Six modules gain the subpath they should always have had.** Each was chosen
  on evidence rather than taste — consumers already reaching for it, or a direct
  sibling that has one:

  - `datatable/SectionNesting` and `datatable/TreeBoard` — imported from the root
    barrel by Home Helper, House Hunter and Print-Tracker today, in fifteen
    statements, because there was no other way in
  - `filters/useEntityGroups` — the same, in Print-Tracker
  - `datatable/SectionsView` — the only one of five views without a subpath
    (`TableView`, `CardView`, `BoardView`, `DetailPaneView` all have one)
  - `datatable/CardActions` — the card-shaped half of `RowActions`, which has one
  - `filters/FilterSearchBar` — named in 3.10.0's own changelog beside
    `AddFilterPicker`, which has one

  **Ten are declared barrel-only**, which is a decision recorded rather than a
  gap: `datatable` `CardCells`, `ColumnLabels`, `GroupControl`, `GroupSections`,
  `SortControl`, `ViewDefs`, `ViewScroll`; `filters` `EntityGroupCards`,
  `FilterSearch`; `data-utils` `apiCapabilities`. None has a consumer, and the
  asymmetry is deliberate: adding a subpath later is additive, withdrawing one is
  breaking, so absent evidence the reversible answer wins. Flipping any of them is
  one exports entry and a rebuild.

  Nothing is removed and no existing import changes — the barrel exports stay, so
  both spellings work for the six.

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

- Updated dependencies [13daf3b]
- Updated dependencies [31ef177]
  - @bcl32/data-utils@2.6.2
  - @bcl32/charts@3.2.1
  - @bcl32/hooks@4.2.1
  - @bcl32/utils@2.10.3

## 3.10.1

### Patch Changes

- d5368df: fix(filters): actually build PageFilterBar

## 3.10.0

### Minor Changes

- 8ac1749: `useDataTableFilterBar` can run without its fold, and `PageFilterBar` lays it out at the top of a page

  The bar has only ever lived inside a `DataTable` toolbar, where it must stay small: chips scroll sideways, the cards fold away behind a "Filters" toggle. A page whose filters govern more than the table — a colour wheel, a map, facet rows — wants the bar above all of it, always open. Until now the only way was House-Hunter's: render `toolbar` and `panel` at page level and live with the toggle.

  `useDataTableFilterBar` gains `collapsible` and `size` (defaults `true` and `"default"`, so every existing caller is unchanged). `size: "large"` scales the search box, picker, toggle and chips a step up, and gives the chips a fill, ring and weight so they read as the page's headline state; `FilterSearchBar` and `AddFilterPicker` take the same `size` prop. With `false` the toggle is gone, the cards are always on screen, an empty card set renders nothing rather than the "pick an attribute" hint, and keyboard targeting's `reveal` scrolls the bar into view instead of unfolding it.

  The hook's result now also carries each piece on its own — `search`, `addPicker`, `toggle`, `chips`, `activeCount` — alongside the composed `toolbar`/`panel`, so a page can put the search in one row and the chips in another.

  `PageFilterBar` is the layout those pieces were split for: one wrapping row of `title` "(shown/total)" · `leading` · search · add · chips · `trailing`, the cards beneath. The title and count move up into the bar, and the table beneath is given no `title` and no `filter` (see `@bcl32/datatable`, which makes `title` optional in the same release). Print-Tracker's Filaments page is the first consumer.

  Also drops the 3.9.0 changelog's mention of `panelLeading`, which was announced but never existed.

## 3.9.0

### Minor Changes

- 75339f1: Options filters honour `primaryFilter`, and the panel gains `hiddenFields`

  Options filters were the one kind that ignored `primaryFilter`: `dynamicFilterKind`
  returned `null` for them, so `InitializeFilters` always mounted them eagerly and
  `BuildFilterCatalog` never offered them in "+ Add filter". A page had no way to
  choose its own defaults for an options filter — `filter: true` meant "always
  rendered", and `filter: false` meant "not filterable at all".

  They now resolve to an `"options"` kind and join the add-on-demand pool, so
  pinned ones keep their slot and the rest move to the picker, exactly as numeric,
  text and date filters already behave. `dynamicFilterKind` mirrors `CreateFilter`'s
  type resolution so the catalog and the filter it creates cannot disagree.

  **This changes default panels.** Any options filter not flagged `primaryFilter`
  now starts in "+ Add filter" rather than on screen. Pass a narrowed
  `dynamicFilters` array to opt a page back out.

  Also adds `hiddenFields` to `useDataTableFilterBar`: suppress the card for a
  filter whose UI lives elsewhere on the page, without disturbing matching, chips
  or keyboard targeting.

## 3.8.0

### Minor Changes

- b4c1336: feat(filters): optional labelFor display mapping on chart filters

## 3.7.2

### Patch Changes

- cd112e9: feat: match swatch filters on preset identity, not colour
- Updated dependencies [cd112e9]
  - @bcl32/utils@2.10.2

## 3.7.1

### Patch Changes

- 0326303: feat(filters): let a toggle-buttons options filter be single-select

## 3.7.0

### Minor Changes

- aa925c8: Grouped sections layout and view-preset support.

  datatable: new "sections" base view — groups packed into a six-track grid sized
  by population, nested grouping via `BoardConfig.subGroups`, per-group collapse
  with `defaultCollapsed` (top level only), per-lane pinned `span` honored while
  expanded; `GroupSections` module (span tiers, tier→class maps,
  `GroupSectionHeader`) shared with the curated section pages; `GroupControl`
  rebuilt as a chip+menu with a "then by" nesting picker; `BoardConfig` gains
  `laneAggregate` roll-ups; DataTable gains controlled `sorting`/`onSortingChange`
  and `onColumnVisibilityChange` (columns become controlled when the callback is
  supplied; per-view re-seed skipped in controlled mode).

  filters: `GroupVisualResolver` now receives the group's rows as a fourth
  argument (additive) so visuals can summarise group contents — e.g. swatch
  clusters; `useEntityGroups` accumulates per-group row references.

## 3.6.0

### Minor Changes

- 23f5a19: Self-labelling filter charts on a shared chart palette.

  Filter charts draw their own header instead of relying on the consuming app to
  label them from outside. Histogram, PieChartFilter and BarChartFilter take an
  optional `title`, falling back to a humanized field name, so a chart is
  self-describing wherever it is dropped. `ChartMetadata.title?: string` is new —
  additive, hence minor. Single-series charts drop their now-redundant legend.

  Themes: the chart palette is reworked across the theme set so `--chart-1..n`
  read as one deliberate ramp per theme rather than unrelated accents. No presets
  added or removed, so nothing breaks — but every consuming app's chart colours
  change on upgrade.

  Consumers that hand-rolled a label above each chart (e.g. the app-side
  `entry.type !== "bar"` header block) should drop it and pass `title` through the
  chart metadata instead, or the label will render twice.

## 3.5.0

### Minor Changes

- 4ad8e69: Add filter targeting: reach a specific filter from outside the page that owns it

  Filter state lives in per-page React state with no provider at the app root, so
  until now nothing outside a page could open one of its filters. `FilterSearchBar`
  already faced this and solved it with a DOM attribute, which works for moving
  focus but not for calling `addFilter` or expanding the panel.

  New subpath `@bcl32/filters/FilterTargeting`:

  - `requestFilter(field, { path })` — reveal the panel, mount `field` if it isn't
    already, scroll its card into view with the same landing flash the `/` hotkey
    uses, and focus its control. A combobox opens its list on focus, so an options
    filter lands ready to type a value.
  - `requestFilterSearch({ path })` / `requestAddFilter({ path })` — focus the
    filter search box, or open the "+ Add filter" picker.
  - `registerFilterBar` / `pumpFilterRequests` — the registry `useDataTableFilterBar`
    now uses to publish itself. Consumers don't call these.

  Requests are queued rather than executed immediately, which is what lets a
  shortcut navigate to another entity's page first: each retries as the route
  lands, the bar mounts, and the dataset loads, then expires after 8s. The
  optional `path` pins a request to a route so bars on the page you left can't
  answer for a field name they happen to share.

  Also exported: `flash` and `topmostFilterRoot` from `./FilterSearchHotkey`, and
  `AddFilterPicker` accepts optional controlled `open` / `onOpenChange` props.
  Rendered filter cards carry `data-filter-field="<filter key>"`, and the shared
  filter header row carries `data-filter-header`.

  Backwards compatible: no existing prop or export changed behaviour.

## 3.4.4

### Patch Changes

- 8fe20b1: fix(filters): label the options combobox with its title, not the raw field
- 09a8828: feat(filters): move the Add filter picker into the filter toolbar

## 3.4.3

### Patch Changes

- 1c5b15d: feat: let a board pick its own grouping, and lane by discrete values

## 3.4.2

### Patch Changes

- 3e499d2: feat: focus the filter search bar with a "/" hotkey

## 3.4.1

### Patch Changes

- c36fa7d: feat(datatable,filters): add a board view that fuses the card grid with entity groups

## 3.4.0

### Minor Changes

- 4623304: feat(filters): compact the filter panel, and pin the name filter first

  **Density.** The panel spent most of its height on chrome rather than controls: a
  24px line of body text above every filter, three nested padded wrappers around
  the grid, and a control set sized for a form rather than a toolbar. Measured on a
  six-filter page at 1600px, the panel went from 276px to 170px and the cards from
  104px tall / 322px wide to 45–72px / 252px.

  - New internal `FilterHeader` gives all four filter types one caption row
    (`text-[11px]` uppercase, 16px) in place of three different label sizes and two
    different ✕ paddings. It carries the any/all and equals/contains rule pill, an
    `actions` slot, and the remove ✕.
  - Controls step down together: comboboxes and text inputs to `h-8`/`text-xs`,
    toggle buttons to `h-6`, colour swatches to 24px, number inputs to `h-6` with a
    `h-1` slider track and a 28px histogram strip.
  - `TimeFilter` drops its From/To captions for an arrow between the two triggers,
    and its Shortcuts/Reset buttons become icon-only — neither label fit beside a
    long field title in a narrower column.
  - The panel's `pt-2` / `py-2` / `pb-1` wrapper stack collapses to one `py-1.5`,
    and `p-2` comes off the number and time cards, so every filter type now sits on
    the same rhythm.
  - The grid goes from `1/2/3/4` at `gap-2` to `1/2/3/4/5` at `gap-x-3 gap-y-1.5`.
    `AllFilters` gets a `1/2/3` grid of its own — it was stacking every filter in a
    single column.

  **`prettyOptionLabel`** (internal) formats enum-backed options for the
  combobox/dropdown displays and the active-filter summary chip, which previously
  disagreed with what the toggle buttons rendered. It rewrites _only_ pure
  lowercase snake tokens, so `in_progress` → `In progress` while `eSUN` and
  `Black PLA` are untouched.

  **Ordering.** `OrderFilters` now puts a filter on the `name` field at the head of
  the pinned block, ahead of any declared `filterOrder`. Doing it here rather than
  by annotating each entity covers pages whose pinned set isn't declared at all but
  seeded from the table's columns, and entities added later that nobody remembers
  to annotate. Consumers that deliberately ordered something else first will see
  `name` move ahead of it.

  Also fixes a latent bug in the same comparator: two pinned filters with no
  declared `filterOrder` compared as `Infinity - Infinity` = `NaN`, which the
  engine only read as "equal" by accident.

  **`@bcl32/utils`** — `Combobox` gains `size?: "default" | "sm"`. `sm` shrinks the
  input, the selected-value chips and the option rows together; sizing only the
  input left the chips towering over it.

### Patch Changes

- Updated dependencies [4623304]
  - @bcl32/utils@2.9.0

## 3.3.1

### Patch Changes

- 3d778c0: feat(utils,filters): scale up the colour picker for colour filters
- Updated dependencies [3d778c0]
  - @bcl32/utils@2.8.1

## 3.3.0

### Minor Changes

- 16ccd13: Reorganize the time filter and its shortcuts dialog.

  **`TimeFilter`** no longer imposes its own `xl:grid-cols-3` layout. It nested
  inside the filter bar's page grid with no gutters, which crushed the two date
  pickers and the action buttons into a single narrow column. It now renders as a
  single-column card matching the sibling filters' `p-2 space-y-1.5` rhythm, with
  the label and actions on one row and From/To pickers aligned on a two-column
  grid below. Trigger labels use an abbreviated `MMM D 'YY, h:mma` format so they
  fit the column.

  **`TimeEditDialog`** moves off the `big` dialog size (`max-w-screen-2xl` and
  full viewport height) to `medium`, and is grouped into three sections: the
  selected span, quick ranges, and fine tuning. Spacing comes from `space-y`/`gap`
  utilities instead of bare `<br />` tags, and the hardcoded `w-[32rem]` on the
  step selector is gone.

  - Adds **Past 15 minutes**, **Past 1 hour**, and **Past 6 hours** shortcuts
    alongside the existing day/week/month/year ranges.
  - The span summary now prints only non-zero units — a 15 minute window read
    "0 Years 0 Months 0 Days 0 Hours 15 Minutes" before.
  - Warns when the end time precedes the start time, which previously rendered
    silently as a negative span.
  - The step-size selector no longer sets `bg-muted-foreground` (a foreground
    token) as a background.

  **`RadioButton`** gains optional `groupName` and `id` props. It previously
  hardcoded `name="option"` and derived `id` from the label, so several groups on
  one page formed a single radio group and shared duplicate DOM ids — with more
  than one time filter in the bar, changing the step size in one cleared it in the
  others. Both props default to the previous behaviour. Checked styling now uses
  `bg-primary`/`text-primary-foreground` instead of `bg-primary/50`/`text-white`,
  which was low-contrast in light themes.

- 2934754: Add a schema-driven filter search bar: type a value ("PLA"), a field
  ("weight"), or an expression ("weight > 200", "material: petg") and apply the
  suggested filter directly from the toolbar.

  Three pure pieces in the new `FilterSearch` module, mirroring the
  catalog/create/apply split the dynamic filters use:

  - `BuildFilterSearchIndex(model_attributes, datasetStats)` — one entry per
    filterable attribute with its kind, title, optional `searchAliases`
    (passed through from the schema attribute when present), and the
    enumerable value pool: enriched schema options, list/colour option stats,
    or distinct string values from the grouped counts. Fields with nothing to
    filter on (missing stats, degenerate ranges, zero distinct values) are
    left out, matching the picker's "unavailable" philosophy.
  - `SearchFilterIndex(index, query, { filters, canAdd })` — ranked
    `FilterSuggestion[]`. Value-first: a bare "PLA" resolves to
    `BaseMaterial: PLA` (exact value match on an options field) above
    `Name: …PLA…` substring hits, with row counts as the ranking tiebreak and
    the suggestion detail. A small grammar handles `field > n`, `field < n`,
    `field: value`, `field = value` and `field 10-20` ranges; operators are
    constrained by the field's kind so parses stay unambiguous.
  - `ApplyFilterSuggestion(suggestion, ctx)` — mounted filters update through
    `change_filters` (options values union into the selection, number ranges
    merge with current bounds); unmounted fields are instantiated via
    `add_filter` seeded with the parsed value.

  New `FilterSearchBar` component (input + keyboard-navigable suggestion
  dropdown) renders in `useDataTableFilterBar`'s toolbar when the new optional
  `searchIndex` prop is supplied; applying a suggestion opens the filter panel
  so the result is immediately visible. `useEntityFilters` now returns
  `searchIndex`.

  Autosuggest layers on top of the ranked dropdown:

  - Focusing the empty box lists every filterable field with its live data
    shape ("Filter by BaseMaterial — 5 values", "Filter by Weight G — 12 – 511"),
    so the vocabulary is discoverable without typing.
  - A partial expression ("material:", "weight >") enumerates that field's
    values ranked by row count; range kinds show their bounds to type against.
  - When the highlighted suggestion completes the typed text, the remainder
    renders as inline ghost text — Tab (or → at the end of the input) accepts
    the completion without applying, Enter applies. Suggestions carry the
    canonical query as `completion` for this.

  `FilterInitialValue` gains `string[]`: `addFilter(field, ["PLA"])` seeds an
  options-typed instance's selection, which is how search applies a value to a
  not-yet-mounted boolean/options filter.

- 2934754: Add user-created ("dynamic") filter instances, and collapse the filter bar's
  Main/Filters/Numerical/Time tabs into a single section.

  Numeric, date, text and boolean filters are no longer instantiated at mount —
  the user adds them from one "+ Add filter" picker. Across Print-Tracker's
  entities that was 117 text, ~90 numeric, ~55 date and 10 boolean filters
  rendered up front; Part alone declared 16 numeric + 16 text + 3 date + 4
  boolean. What remains on screen by default is just the `primaryFilter`-flagged
  ones plus the options filters.

  Once every kind is add-on-demand the per-kind tabs are mostly empty containers
  for a picker, so `useDataTableFilterBar` now renders one panel behind a single
  "Filters" toggle (with an active-filter count), ordered by the new
  `OrderFilters`: pinned filters by `filterOrder`, then options filters, then
  user-added instances in the order they were added — across kinds, so a date and
  a number added back-to-back stay adjacent. `AllFilters` loses its tabs the same
  way. `GroupFilters` is still exported and unchanged.

  Booleans are catalogued as their own kind ("Flags" in the picker) even though
  they filter as options: their Yes/No list is fixed by the schema rather than
  derived from the data, which is what makes them collapsible. Data-derived
  options filters — tag/system combos, colour swatches — still render eagerly for
  exactly the opposite reason.

  **Core change — filter identity is no longer the column name.** `FilterValue`
  gains an optional `field`, and everything that reads row data resolves the
  column as `filter.field ?? key`. Schema-declared filters leave `field` unset, so
  their behaviour is byte-identical; user-added instances get a synthetic key
  (`weight_g#2`) and point at the real column through `field`. That's what makes
  several independent ranges over one attribute possible.

  **Lazy creation.** The per-attribute construction inside `InitializeFilters` is
  extracted to a pure `CreateFilter(attribute, datasetStats)`, so eager init and
  runtime `addFilter` share one code path. Bounds are free — `CalculateFeatureStats`
  already computes min/max for every attribute, filtered or not.

  **New API** (all additive and optional, so existing consumers are unaffected):

  - `useDataTableFilterBar` accepts the data table's `columns` /
    `columnVisibility` / `hasPrimaryFilters`. When an entity declares **no**
    `primaryFilter` at all (Vendors, Printers, …) the panel used to open empty;
    it now pins the table's own visible columns instead — they're already a
    curated, ordered view of the entity — capped at 6, skipping columns with no
    data. Entities that declare primaries are untouched.

    `hasPrimaryFilters` is read from the model rather than from `filters`, which
    is briefly empty after the catalog is ready but before the declared filters
    are built — long enough for the fallback to fire on an entity that never
    needed it.

  - `addFilter(field, initial, { pinned: true })` creates a filter that sorts and
    behaves like a declared primary (resets rather than removes).

  - **Numeric filters draw their distribution.** `DebouncedNumberFilter` renders a
    histogram directly above its range slider, over the same domain, so each bar
    sits above the values it counts. Bars outside the selected range fade;
    clicking a bar snaps the range to that bin, and dragging across bars selects
    the span between them (in either direction, applied live as you sweep so the
    fade doubles as the preview). Bars are positioned by
    percentage rather than flexed because d3's bins aren't equal width; heights
    are log-scaled because a linear scale collapses these skewed columns into one
    spike. d3 rounds bin edges outwards, so the outermost bins spill past the
    slider's domain; only whole bins are drawn (keeping every bar the same width)
    and the leftover shows as a gap at the edge of the strip. A spilled bin's
    count folds into the nearest drawn bar and that bar's _selection_ range
    stretches to the domain edge, so nothing is lost and clicking it still filters
    to everything it represents — drawn extent and selected extent are tracked
    separately. The bins ride along on the filter as `FilterValue.histogram`, attached
    by `CreateFilter` from the full-dataset stats — a domain that shifted while
    you dragged would be unusable, so it deliberately doesn't track the filtered
    set. Filters with no usable bins keep the previous single-row layout.

  - `useEntityFilters` returns `addFilter`, `removeFilter`, `filterCatalog` and
    `hasPrimaryFilters`, and takes `{ dynamicFilters }` — `true` for every kind,
    or an array such as `["number", "datetime"]` to narrow it.

    **`dynamicFilters` defaults to OFF.** Opting in without also passing
    `addFilter` / `removeFilter` / `filterCatalog` into the filter UI would leave
    those filters uncreatable and invisible, so existing consumers keep their
    eager behaviour until they wire the picker through. They still get the
    single-section layout.

  - `FilterProvider` / `FilterContextValue` accept `addFilter`, `removeFilter`,
    `filterCatalog`.
  - `useDataTableFilterBar` accepts the same three; supply them to turn the
    Numerical tab into the picker, omit them and it renders exactly as before.
  - New `AddFilterPicker` — a searchable popover whose rows show each attribute's
    live data shape (numeric bounds, an earliest–latest date span, or a distinct
    value count for text), and mark the ones already in use.

    Attributes with nothing to filter on are collapsed behind a `N unavailable`
    footer toggle instead of being listed greyed out — measured against live data
    they are **29% of every declared filter** (mostly columns that are never
    populated, plus entities with no rows yet), and they crowded out the usable
    ones. A search that matches only unavailable attributes reveals them anyway,
    so "no matches" never lies about a column that exists but is empty.

    Rows also describe their data rather than just its extent: numeric rows get a
    log-scaled sparkline of the column's distribution, text rows the most common
    values (each clipped, so one long URL can't crowd the others out). Both come
    from stats `CalculateFeatureStats` already computed — the `bins` array in
    particular was being thrown away.

  - `BuildFilterCatalog` returns `[]` until dataset stats exist. Entries built
    from model attributes alone advertise attributes that `CreateFilter` will
    refuse to build (it needs stats for the bounds), so an empty catalog is both
    honest and a usable "ready" signal for callers.
  - New `BuildFilterCatalog`, `CreateFilter`, `catalogForKind`, `OrderFilters`
    and the `FilterCatalogEntry` / `FilterInitialValue` types.
  - `TimeFilter`, `DebouncedTextFilter` and `OptionsFilter` take an optional
    `onRemove` (TimeFilter's existing Reset stays — widening an instance back to
    full range shouldn't destroy the slot).

  Policy: range filters flagged `primaryFilter` keep their always-visible slot;
  every other numeric or datetime filter becomes add-on-demand. A ✕ on a
  user-added instance (chip, filter card, or the summary's button) removes the
  slot rather than resetting it.

  Also fixes a latent hook-order violation in `DebouncedNumberFilter` and
  `DebouncedTextFilter` — the debounce `useEffect` sat after an early return in
  both, which would have thrown "rendered fewer hooks than expected" the moment a
  mounted filter disappeared from context.

### Patch Changes

- Updated dependencies [16ccd13]
- Updated dependencies [4fc115b]
  - @bcl32/utils@2.8.0
  - @bcl32/hooks@4.0.1

## 3.2.6

### Patch Changes

- 1ef7569: feat(filters): numeric-array range filter (any-axis min/max slider)
- Updated dependencies [1ef7569]
  - @bcl32/data-utils@2.2.3

## 3.2.5

### Patch Changes

- 55871b7: fix(filters): humanize panel filter labels and honour attribute title

## 3.2.4

### Patch Changes

- 8c076cf: perf(filters): skip redundant unfiltered-stats pass on filter change
- Updated dependencies [c91423d]
  - @bcl32/utils@2.7.0

## 3.2.3

### Patch Changes

- e82db94: fix(filters): buildChartConfig cycles chart colour tokens beyond 5 keys (--chart-6+ is undefined and rendered invisible slices)
- e82db94: fix(filters): PieChartFilter slice clicks now filter — chart-level onClick never receives activePayload for pies; the handler moved onto the Pie itself (legend clicks already worked)
- Updated dependencies [47a1f90]
  - @bcl32/charts@3.1.2

## 3.2.2

### Patch Changes

- 963cf6b: fix(data-utils,filters): kill phantom "Invalid Date" datetime filter chip on all-null columns
- Updated dependencies [963cf6b]
  - @bcl32/data-utils@2.2.2

## 3.2.1

### Patch Changes

- Updated dependencies [1c61ce6]
  - @bcl32/hooks@4.0.0
  - @bcl32/charts@3.0.1

## 3.2.0

### Minor Changes

- 449d4de: Remove MUI entirely; unify theming on themes.json tokens.

  BREAKING: forms drops ButtonDatePicker (datetime fields use the new
  @bcl32/utils DateTimePicker); charts drops BokehLineChart (with the
  @bokeh/bokehjs dependency). utils adds DateTimePicker; themes adds the
  shared tailwind-preset, themeMeta.isLightTheme(), and warning tokens;
  filters/datatable swap MUI icons for lucide-react.

### Patch Changes

- Updated dependencies [449d4de]
  - @bcl32/charts@3.0.0
  - @bcl32/utils@2.5.0

## 3.1.2

### Patch Changes

- 3ab5612: feat(filters): add EntityGroupCards for grouping entities by attribute
- dd2b0ef: fix(filters): drop unused React import in EntityGroupCards

## 3.1.1

### Patch Changes

- 9e43685: feat(filters): group colour-swatch filter by submaterial
- Updated dependencies [2c5779f]
- Updated dependencies [dd1cf42]
- Updated dependencies [aee527f]
  - @bcl32/utils@2.4.4
  - @bcl32/data-utils@2.1.10

## 3.1.0

### Minor Changes

- ddc65e5: feat(hooks,filters): auto-enrich options_source URLs

  @bcl32/hooks gains useOptionsEnrichment, a hook that fetches every
  attr.options_source.url declared on a ModelData and injects the response
  as attr.options. @bcl32/filters' useEntityFilters now calls it internally
  and returns enrichedModelData, so consumers can drop manual enrichment
  calls and pass enrichedModelData straight to DataTable / forms.

### Patch Changes

- Updated dependencies [ddc65e5]
  - @bcl32/hooks@2.3.0

## 3.0.6

### Patch Changes

- bcafd31: chore(datatable,filters): move Radix UI deps to peerDependencies

## 3.0.4

### Patch Changes

- c1d7749: chore: bump workspace dependency floors to latest versions
- Updated dependencies [c1d7749]
  - @bcl32/charts@2.1.6

## 3.0.3

### Patch Changes

- c15c157: fix(filters): default options value_key to "value"

## 3.0.2

### Patch Changes

- ae8e1c3: fix(filters): guard optional filterData in toggleRule closures
- a0181af: refactor(filters): replace ToggleGroup with inline button for equals/contains rule in DebouncedTextFilter

  Matches the inline any/all toggle styling introduced for list filters — a single compact button that flips between "Contains" and "Equals" sits next to the label, replacing the wider ToggleGroup row.

- d7eb9d1: fix(filters): make string filter matching case-insensitive for both equals and contains rules

## 2.5.0

### Minor Changes

- d1091d4: Add DataTable filter toolbar integration and compact toolbar style

  DataTable: refactor toolbar to compact flex layout with filter slot, toolbar actions, selection-aware bulk edit/delete buttons, and count display.
  Filters: add DataTableFilterBar component with tabbed filter panel, active filter chips, and primary filter support.

### Patch Changes

- a03b98e: feat(filters): add toggle filter type and main tab for primary filters

## 2.4.2

### Patch Changes

- 8ff52b8: refactor(filters,forms): replace MUI Autocomplete with Combobox
- Updated dependencies [e6a1b83]
- Updated dependencies [fa21c39]
  - @bcl32/utils@2.3.8

## 2.4.1

### Patch Changes

- acd0e2c: feat(filters): add colour filter type with shared ColourPickerPopover
- Updated dependencies [acd0e2c]
  - @bcl32/utils@2.3.7
  - @bcl32/data-utils@2.1.8

## 2.4.0

### Minor Changes

- bf5f36e: FilterProvider and useEntityFilters hook, percentage-based column widths, and hardened numeric parsing

### Patch Changes

- Updated dependencies [bf5f36e]
- Updated dependencies [19d9b2a]
  - @bcl32/data-utils@2.1.7
  - @bcl32/utils@2.3.6

## 2.3.1

### Patch Changes

- 62396de: Fix version bump that was missed by the previous auto-bump system
- Updated dependencies [62396de]
  - @bcl32/utils@2.3.5
  - @bcl32/data-utils@2.1.6
  - @bcl32/charts@2.1.5
