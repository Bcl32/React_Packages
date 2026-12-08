# Changelog

## 3.12.0

### Minor Changes

- fed0128: hooks: `useDatabaseMutation` takes `options.onAnswer`, which may write the server's answer into cached reads and return their urls so they are left stale instead of re-read; `putRowInCachedLists` does that for list reads. forms: `EditModelForm` uses it when `ModelData.update_answers_list_row` is true, so a row edit no longer downloads the whole list again. datatable: board lanes and sections draw 60 cards and a "show more" button (`LANE_PAGE`), and card motion stops above 60 rows (`CARD_MOTION_MAX_ROWS`).

### Patch Changes

- Updated dependencies [fed0128]
  - @bcl32/hooks@4.4.0

## 3.11.0

### Minor Changes

- 0e25b27: Forms: a light field layer, pure validation and a renderer registry. All additive: with no new props, no registry and no provider every existing form renders and behaves as before (characterisation snapshots of FormElement, FieldInput, ColourField and ColourPickerPopover are unchanged).

  **@bcl32/forms**

  - `@bcl32/forms/validate` (new subpath, pure, Node-safe; imports only `@bcl32/data-utils/numbers`): `validate(attrs, values, opts)`, `validateField`, `textLength` (code points after NFC; plain Pydantic counts code points without normalising, so a server that must agree normalises first, e.g. a `BeforeValidator`), `isEmptyValue`, `issueText`. Rules: required (`attr.required`, a non-nullable null number, `""` with `min_length >= 1`), `min_length` / `max_length`, named `charset` policies that report the offending characters, `pattern` as an unanchored search like Pydantic (an uncompilable pattern is skipped, never thrown), number bounds / integer / decimals on the value, a select's options, the registry's per-type rule, cross-field rules and `x-` custom codes. `trim` (default off) strips a string before the required, length, charset and pattern checks, as Pydantic's `str_strip_whitespace` does (Unicode White_Space, not JS `trim()`); `resolve` picks a registry entry per attribute, as FieldSet's does. Works on a structural `FieldBase` / `RuleSource`: a generated `ModelAttribute` fits with no cast, and so does a hand-written descriptor. Opt-in: nothing calls it yet, and `fieldErrors` output is unchanged; `fieldErrorText` now delegates to `issueText` with identical words.
  - `@bcl32/forms/fields` (new subpath, renders on a server with no providers, never imports hooks, react-query, sonner, dayjs, Combobox, DateTimePicker, Tooltip, RelationCollectionField or ColourField): `FieldInput` (now public; props unchanged, plus optional `size`, `classNames` and `inputProps`; a descriptor's `min_length` / `max_length` become native `minLength` / `maxLength`; `boolean` is a native checkbox here, while FormElement, EditableDetailItem and RelationCollectionField keep the Radix one), `FieldShell` (plain label, inline hint, error), `FieldSet` (controlled, returns a new object) and `useFieldSetState`, `FieldRegistryProvider` (`registry`, `resolve`) / `useFieldRegistry` / `useFieldResolver` / `mergeRegistries` and the `FieldRegistry` / `FieldRenderer` / `FieldRenderProps` / `FieldResolver` / `FieldInputHTMLProps` types, `lightRenderers`, `FieldStyleProvider`. About 13 KB gzip (no Radix checkbox).
  - Choosing a renderer per attribute: `resolve(attr)` on `FieldRegistryProvider`, `FieldSet` and `FormElement` returns a registry key. That key is looked up first, through every registry in order (props, provider, then `lightRenderers` on a FieldSet), then `attr.type` as before; undefined, null or a key no registry holds falls back to the type. A prop's `resolve` is asked before the provider's, nested providers inner first. So a page can draw some selects as radio cards without registering `select` and replacing them all. `canRenderFormElement(attr, renderers?, resolve?)` and the Edit / Bulk-edit forms honour it.
  - `FieldRenderProps.label`: the label the shell shows (`fieldLabel(attr)`, no suffix or mark), for controls that draw their own legend.
  - The optional mark shows only on a field that may really be left empty: not `required`, and `nullable`, or with no non-empty `default` and nothing `validate` refuses empty (a non-nullable number, `min_length >= 1`). A choice with a default no longer reads "(optional)".
  - `inputProps` on `FieldInput`: extra attributes (`autoComplete`, `spellCheck`, `enterKeyHint`…) for the element it draws. The keys FieldInput owns (`id`, `name`, `value`, `onChange`, `onBlur`, `type`, the class, `aria-*`, a number's `step` / `min` / `max`, the descriptor's limits) are left out of the type and dropped at run time. The browser's `maxLength` counts UTF-16 units without NFC, so it is never looser than the server's code-point limit (save the few characters NFC expands, such as U+FB2C); `validate` stays the check that agrees with the server.
  - `FormElement` gains a `renderers` prop and reads `FieldRegistryProvider`: a registered type is drawn before the built-in switch, which is untouched. `canRenderFormElement(attr, renderers?)` knows registered types (a non-object second argument is ignored, so `.filter(canRenderFormElement)` still works). `EditModelForm` and `BulkEditModelForm` read the context, so forms hosted by `@bcl32/datatable` see a provider without a datatable release.
  - `FieldInput` forwards `invalid` / `describedBy` as `aria-invalid` / `aria-describedby` on every type; nothing is written when neither is passed.
  - Styling: `size` (`sm` = today's compact, `md` = today's default, `lg` = 48 px, text-base) and `classNames` slots (root, label, legend, optional, hint, control, input, error) on `FieldShell`, `FieldInput` and `FieldSet`, merged with tailwind-merge. Unset, the markup is byte-identical.
  - `@bcl32/forms/ColourFieldView` (new subpath): the colour field with swatches as a prop and no fetch. `ColourField` is now its fetch plus this view, with the same props and markup, and also accepts `allowCustom` and `renderSwatchIcon`. Its popover now closes on Escape and returns focus to the trigger, instead of Escape reaching (and closing) a dialog behind it.
  - SSR: `RelationCollectionField` reads its folded sections only when there is a window (still synchronously on the client, so nothing flashes open); `AutoGrowTextarea` and the folded-note measure use an isomorphic layout effect; the dayjs utc/timezone setup moved from four module-scope copies into one `datetimeSetup` module used by the datetime renderer.
  - `@tanstack/react-query`, `dayjs` and `sonner` are now optional peers (`peerDependenciesMeta`); the CRUD forms still need them, as before.

  **@bcl32/utils**

  - `ColourPickerPopover`: `allowCustom` (default `true`) hides the Custom colour input when false; optional `onClose`, called on Escape, which then stops at the popover (a dialog behind stays open) and returns focus to the element that had it when the popover opened. Without `onClose`, Escape is untouched. Default markup is unchanged.

  **@bcl32/data-utils**

  - `ModelAttribute` and `MODEL_ATTRIBUTE_KEYS` declare the keys schema_utils 0.24.0 writes, all `generated`: `required` (written only when true: the field is in the Create schema's `required` list), `min_length` / `max_length` (code points), `pattern` (an unanchored search, like Pydantic), and the layout and charset extras `group`, `order`, `charset`. Types only; nothing reads them in data-utils. Forms' `RuleSource` accepts a `ModelAttribute` with no cast.

### Patch Changes

- Updated dependencies [0e25b27]
  - @bcl32/utils@2.18.0
  - @bcl32/data-utils@2.11.0

## 3.10.1

### Patch Changes

- 21c804b: feat(forms): stacked layout for RelationCollectionField
- Updated dependencies [4f00649]
- Updated dependencies [1832e25]
  - @bcl32/utils@2.17.0

## 3.10.0

### Minor Changes

- c650283: A field's unit is printed beside its number instead of inside its title. `schema_utils` 0.23.0 drops the "(cm)" from titles and sends `unit_label`, and this release reads it: a number box shows the unit inside its border, filter chips and search suggestions print it after the value, and a filter card's header and a table's card and sort labels add it in parentheses. A `UnitAdapter`'s suffix replaces the stored unit, so a field shown in inches reads "in" everywhere. New in `@bcl32/data-utils/numbers`: `displayUnit` and `labelWithUnit`. Publish this before regenerating any app's metadata with `schema_utils` 0.23.0, or those fields lose their unit.

### Patch Changes

- Updated dependencies [c650283]
  - @bcl32/data-utils@2.10.0

## 3.9.0

### Minor Changes

- a35130b: `EditableDetailItem` moves into forms (`@bcl32/forms/EditableDetailItem`, also from the barrel), out of Home Helper and Print Tracker, which each carried a near-identical ~500-line copy. The click-to-edit detail field keeps its UX — a click opens the editor, blur or Enter saves through `onSave({ [field]: value })`, Escape cancels, a select saves on change, an unchanged value sends nothing — and its number editing is now `FieldInput`'s number box, so a detail field gains the unit adapter, money's currency inside the box, `min`/`max`, `decimals` and `integer`. Refused text (unreadable, a fraction, a third decimal, out of range) keeps the editor open and `aria-invalid` with the reason under it. The apps' own `coerceValue`/`isChange` are gone with the copies. Spacing is a `density` prop (`tight` default, `comfortable`), set app-wide with `DetailDensityProvider`; `icon` draws before the label.

## 3.8.0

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

## 3.7.0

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

## 3.6.2

### Patch Changes

- 39942aa: Every filter and form control has an accessible name.

  - utils: `Combobox` takes an `id`, put on its text input so a `<label htmlFor>` can name it.
  - forms: `FormElement`'s labels point at the id their control carries (`input_<name>`). The select, datetime, list, single_combobox, id_list and reference fields pointed at a bare name no element had.
  - filters: the number filter's min and max boxes are named "<label> minimum"/"maximum", and their +/− buttons "Raise/Lower <label> minimum/maximum". The text filter's box is named after its field.

- Updated dependencies [39942aa]
  - @bcl32/utils@2.14.0

## 3.6.1

### Patch Changes

- 84fdfa3: `ModelAttribute` declares every key: the 33 schema_utils writes, plus `accept`, `searchAliases`, `unit_label`, `description` and `groupBy`, and it has no index signature any more, so a misspelt key is a type error. Value types are honest where they were loose or wrong: `type` is `AttributeType | (string & {})`, `options` is `{value, label}[] | string[]` (was `unknown`), `filter_type` is `AttributeFilterType`, `filter_rule` is `string | null` (datetime and date filters carry null), `stats` is `unknown` (was `boolean`), and `cell_shape`, `selection`, `display`, `colour_presets` and `options_source` take their own types. `description` and `groupBy` are deprecated. `ModelData` adds `set_name`, `chart_filters`, `api_url_base` and `get_api_url` and keeps its index signature.

  `@bcl32/data-utils` exports the new `AttributeType`, `AttributeFilterType` and `AttributeOptionsSource`, and `FilterDisplay`, `FilterCellShape`, `FilterSelection` and `ColourPresetsConfig`, which moved down from `@bcl32/filters`. `@bcl32/data-utils/modelAttributeKeys` adds `MODEL_ATTRIBUTE_KEYS` (each key with its origin: generated, hand-written, react-only or planned), checked against the type with `satisfies`, so the list and the interface cannot disagree.

  `@bcl32/filters` re-exports the moved types from the same places as before, `FilterKind` is `AttributeFilterType | "custom"`, and `FilterData` is narrowed to `FilterValue & { name: string }` (it was an index signature). A filter built from an attribute whose `filter_rule` is null now gets `rule: undefined`, as the type always said.

  `@bcl32/hooks`' internal `AttrLike` drops its index signature. `@bcl32/forms`, `@bcl32/filters` and `@bcl32/datatable` read the newly declared keys without casts; nothing else changes at runtime.

- Updated dependencies [4df26c9]
- Updated dependencies [84fdfa3]
- Updated dependencies [f8e738c]
  - @bcl32/utils@2.13.0
  - @bcl32/data-utils@2.7.0
  - @bcl32/hooks@4.2.4

## 3.6.0

### Minor Changes

- dbeed2c: feat(forms): export `NoteMarkdown` (`@bcl32/forms/NoteMarkdown`), the renderer resource notes already use, so an app can draw Markdown it stores elsewhere with the same styling.

## 3.5.0

### Minor Changes

- 8e66577: feat(forms): RelationCollectionField renders notes as Markdown (GFM tables, lists, links; raw HTML shown as text), and a long or multi-paragraph note spans the whole row. Adds `markdown-to-jsx` 7.x as a dependency.
- d7cb0ae: RelationCollectionField draws a collection as two boxes — Links (rows with a URL, a compact list with thumbnails or an app-supplied `linkIcon`) and Notes (Markdown cards that fold when tall) — and edits one item at a time in place instead of switching the whole section into a form. Paste a web address to add a link (its preview image is fetched when the collection has thumbnails), delete with an Undo toast, and drag or Alt+↑/↓ to reorder within a box. A collection whose sub-fields include `section` also folds each box into named sections: add, rename, ungroup, add an item into one, and drag items or whole sections; who folded what is kept per viewer in localStorage. No new dependencies.

## 3.4.2

### Patch Changes

- 9920c6f: fix(hooks,forms): invalidate each listed url as its own query key
- Updated dependencies [9920c6f]
  - @bcl32/hooks@4.2.3

## 3.4.1

### Patch Changes

- 99d2a85: fix: dropdowns carry ids, so same-named records can be picked
- Updated dependencies [99d2a85]
  - @bcl32/utils@2.10.4
  - @bcl32/data-utils@2.6.4
  - @bcl32/hooks@4.2.2

## 3.4.0

### Minor Changes

- fb874b6: FormElement renders the `single_combobox` field type

  The schema generator has emitted `single_combobox` (from a Pydantic
  `json_schema_extra` `format`) for a long time, and `FormElement` had no branch
  for it: the field hit `default: return null` and `canRenderFormElement` returned
  false, so every generated add/edit/bulk-edit dialog silently dropped it. Only
  the apps' hand-written `EditableDetailItem` handled the type, which is why the
  gap was invisible until somebody tried to edit such a field from a table.

  It now renders as the single-select sibling of `list` — a free-text Combobox
  over the schema's suggested options, plus a clear button that writes `null`
  rather than an empty string.

  Two fields in the fleet are affected and will start appearing in generated
  forms: Home-Helper `furniture_item.current_room` and Print-Tracker
  `print_job.bed_type`.

## 3.3.2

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
  - @bcl32/hooks@4.2.1
  - @bcl32/utils@2.10.3

## 3.3.1

### Patch Changes

- cd112e9: feat: match swatch filters on preset identity, not colour
- Updated dependencies [cd112e9]
  - @bcl32/utils@2.10.2

## 3.3.0

### Minor Changes

- 1ee9939: Render a `date` attribute as a native date picker

  Pairs with bcl32-schema-utils, which now emits `type: "date"` for a
  `datetime.date` column instead of letting it fall through to `string`. Until
  now every calendar-day field — a due date, a purchase date, a budget window —
  got a free-text box: no picker, no validation, no calendar.

  **`@bcl32/forms`** — `FieldInput` gains a `date` case rendering
  `<input type="date">`, and `FormElement` routes `date` through the same
  single-line layout as `string`. It is deliberately NOT the existing `datetime`
  branch: that one is a dayjs-backed date-and-time control, and a due date has no
  time to ask for.

  The value format is the wire format. An `<input type="date">` reads and writes
  `"YYYY-MM-DD"`, which is exactly what a Pydantic `date` accepts and emits, so
  no parsing, formatting or timezone conversion sits between the picker and the
  column — verified round-tripping the 1st of a month, where a UTC/local slip
  would surface as the last day of the previous month.

  **`@bcl32/data-utils`** — `CalculateFeatureStats` counts `date` alongside
  `string` and `select`. This is what keeps the change behaviour-neutral: a date
  field filters as a string, so it needs the same grouped-count stat a string
  gets, or its stats entry would come back empty and its filter would behave
  differently from the free-text box it replaced.

  **Upgrading:** adopt this BEFORE regenerating metadata against schema-utils
  with the date type. `canRenderFormElement` returns `false` for a type it does
  not know, so metadata declaring `type: "date"` against an older `@bcl32/forms`
  makes those fields **vanish from the form** rather than fall back to a text
  box. Publish → deps-sync → regenerate, in that order.

  Filtering is unchanged: `date` still filters as a string (contains). A real
  date-range filter needs a date-only comparison first — the `datetime` filter
  parses a bare `"2026-06-15"` as UTC midnight and compares it against a
  local-time bound, which drops boundary days west of UTC.

### Patch Changes

- Updated dependencies [1ee9939]
  - @bcl32/data-utils@2.5.0

## 3.2.0

### Minor Changes

- 9e81236: Read the bulk-update endpoint as a capability instead of deriving it

  A generated ModelData file's URL keys are feature flags — `update_api_url` gates
  row editing, `delete_api_url` gates bulk delete. Bulk edit was the exception: it
  had no URL of its own and was built as `update_api_url + "/bulk-update"`, so it
  was always present wherever editing was, and the button shipped on tables whose
  API has no such route (Print-Tracker's `UploadJob`, Base-POC, which batches at
  `/batch`) — a dialog that 405s on submit.

  bcl32-schema-utils 0.13.0 emits `bulk_update_api_url` only when the route exists
  in the app's OpenAPI document. This release consumes it:

  - **data-utils** — new `resolveBulkUpdateUrl(ModelData)`, and `ModelData` gains
    the `bulk_update_api_url` field. It falls back to the old derivation while the
    key is absent, so a frontend that upgrades before regenerating its metadata
    keeps bulk edit; that fallback is a migration window and is marked for deletion
    once every app emits the key.
  - **forms** — `BulkEditModelForm` posts to the resolved URL, and its
    `ModelData` prop no longer requires `update_api_url`.
  - **datatable** — the bulk-edit button and its disabled placeholder gate on the
    resolved bulk URL rather than on row editability, and the Create button now
    requires `add_api_url` as well as `create_enabled` (the same "URL as well as
    the flag" rule bulk delete already followed) — with no create route, that
    button posted to `""`.

### Patch Changes

- Updated dependencies [9e81236]
  - @bcl32/data-utils@2.3.0

## 3.1.0

### Minor Changes

- c5b1d68: New EditableStringList component: inline click-to-edit bullet list for
  array-of-strings fields (ModelData type "list"). Click a row to edit in
  place, ghost row appends, Enter chains into the next item, committing empty
  deletes the row; commits PATCH the whole array via onSave({ field: string[] }).

## 3.0.2

### Patch Changes

- da6d2d8: Form labels now use the schema-provided `title` instead of the raw field name.

  The label expression `name[0].toUpperCase() + name.slice(1)` was inlined at
  twelve call sites in two variants — half of them replaced underscores and half
  didn't, which is how a single dialog ended up showing "Vendor id:" next to
  "Sub_type:" and "Colour_hex:". All twelve now go through one `fieldLabel(attr)`
  helper that prefers `attr.title` (which the API humanizes to "Volume (mm³)",
  "Source 3MF filename", "Object ID") and falls back to the humanized field name
  for hand-built attributes with no title.

  `fieldLabel` is exported for consumers that render their own field scaffolding.

- Updated dependencies [16ccd13]
- Updated dependencies [4fc115b]
  - @bcl32/utils@2.8.0
  - @bcl32/hooks@4.0.1

## 3.0.1

### Patch Changes

- Updated dependencies [1c61ce6]
  - @bcl32/hooks@4.0.0

## 3.0.0

### Major Changes

- 449d4de: Remove MUI entirely; unify theming on themes.json tokens.

  BREAKING: forms drops ButtonDatePicker (datetime fields use the new
  @bcl32/utils DateTimePicker); charts drops BokehLineChart (with the
  @bokeh/bokehjs dependency). utils adds DateTimePicker; themes adds the
  shared tailwind-preset, themeMeta.isLightTheme(), and warning tokens;
  filters/datatable swap MUI icons for lucide-react.

### Patch Changes

- Updated dependencies [449d4de]
  - @bcl32/utils@2.5.0

## 2.6.2

### Patch Changes

- f0e5208: refactor(forms): extract FieldInput; render relation_collection via shared inputs

## 2.6.1

### Patch Changes

- c23f9c5: style(forms): enlarge relation-collection resource titles to text-lg

## 2.6.0

### Minor Changes

- 59253e3: feat(forms): show a thumbnail on each relation-collection row
- f8a2014: feat(forms): add RelationCollectionField + AutoGrowTextarea + useDebouncedCallback, and FormElement cases for the `relation_collection` and `textarea` form-input types

## 2.5.10

### Patch Changes

- 2c5779f: feat(forms,utils): two-level grouping in colour swatch picker
- 451ef87: feat: PATCH only changed fields from EditModelForm
- aee527f: feat(forms,data-utils,datatable): id_list support for bulk-edit and stats

  FormElement now renders id_list as a label-space Combobox over `attr.options`
  ({value, label} pairs), BulkEditModelForm includes id_list fields in its
  list-style merge/replace toggle (defaulting to "Add to existing"), and
  StatsTable skips id_list rather than falling through to default rendering.
  Unlocks bulk-editing reference-array fields like Part.systems.

- Updated dependencies [2c5779f]
- Updated dependencies [dd1cf42]
- Updated dependencies [aee527f]
  - @bcl32/utils@2.4.4
  - @bcl32/data-utils@2.1.10

## 2.5.9

### Patch Changes

- 4b98b89: feat(hooks,forms,datatable): structured ApiError system + cascade-delete conflict UX
- 45dcfbc: fix(forms,hooks,utils): standardize @tanstack/react-query as peerDep + externalize in tsup
- Updated dependencies [4b98b89]
- Updated dependencies [45dcfbc]
  - @bcl32/hooks@2.2.8
  - @bcl32/utils@2.4.2

## 2.5.8

### Patch Changes

- 94e4ba1: feat(hooks,forms): multipart auto-detect in mutations + file type in FormElement
- Updated dependencies [94e4ba1]
  - @bcl32/data-utils@2.1.9
  - @bcl32/hooks@2.2.7

## 2.5.7

### Patch Changes

- 02e5334: fix(forms): skip unrenderable attributes and normalise combobox options

## 2.5.6

### Patch Changes

- 47ed598: fix(forms,utils): preserve filament identity in colour_array bulk edits
- Updated dependencies [47ed598]
  - @bcl32/utils@2.3.9

## 2.5.5

### Patch Changes

- 557b351: fix(forms): BulkEditModelForm onSuccess callback never fired

  `handleSubmit` awaited `mutation.mutate()` (which returns void, not a promise) and then called `setRowSelection({})` synchronously. Consumers like DataTable conditionally render BulkEditModelForm on `selectedIds.length > 0`, so clearing the selection eagerly unmounted the form before TanStack Query flipped `mutation.isSuccess` to true — the success useEffect never ran, and `onSuccess` was silently dropped.

  Fix: drop the bogus `await` and the eager selection clear. The existing success useEffect already handles toast, close, selection reset, and the callback once the form is still guaranteed to be mounted.

## 2.5.4

### Patch Changes

- 8ff52b8: refactor(filters,forms): replace MUI Autocomplete with Combobox
- Updated dependencies [e6a1b83]
- Updated dependencies [fa21c39]
  - @bcl32/utils@2.3.8

## 2.5.3

### Patch Changes

- acd0e2c: feat(filters): add colour filter type with shared ColourPickerPopover
- Updated dependencies [acd0e2c]
  - @bcl32/utils@2.3.7
  - @bcl32/data-utils@2.1.8

## 2.5.2

### Patch Changes

- 881c819: fix(forms): remove unused React import in ColourPickerPopover
- 7b18930: fix(forms): remove unused filamentIds variable in ColourArrayField
- 19d9b2a: Click-to-change colour swatches in ColourArrayField and DialogButton updates
- Updated dependencies [bf5f36e]
- Updated dependencies [19d9b2a]
  - @bcl32/data-utils@2.1.7
  - @bcl32/utils@2.3.6

## 2.5.1

### Patch Changes

- 62396de: Fix version bump that was missed by the previous auto-bump system
- Updated dependencies [62396de]
  - @bcl32/utils@2.3.5
  - @bcl32/data-utils@2.1.6
  - @bcl32/hooks@2.2.6

## 2.5.0 (2026-03-16)

### Features

- add ColourArrayField and edit success callbacks

## 2.4.0 (2026-03-15)

### Features

- add ColourField component and bulk edit merge mode

## 2.3.0 (2026-03-12)

### Features

- add bulk edit dialog button

## 2.2.0 (2026-03-12)

### Features

- add BulkEditModelForm component
