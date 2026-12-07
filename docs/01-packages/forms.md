# @bcl32/forms

> Reference documentation for the `@bcl32/forms` package.
> See also: [Packages Overview](../00-OVERVIEW.md)

| | |
| --- | --- |
| **Package** | `@bcl32/forms` |
| **Version** | `3.0.0` |
| **Tier** | `composite` |

## Purpose

`@bcl32/forms` provides **data-driven CRUD form components** — add, edit, bulk-edit, and
delete — that are driven entirely by a `ModelData` / `ModelAttribute` descriptor object
(from [`@bcl32/data-utils`](./data-utils.md)). It also ships a set of **standalone field
primitives** (colour pickers, an auto-growing textarea, a button-style date/time picker, an
inline relation-collection editor) and a small **debounce utility hook**.

The descriptor pattern means consumers never write inline field configuration; instead they
construct a `ModelData` object whose `model_attributes` array declares each field's `name`,
`type`, `editable` flag, `options`, `reference`, `colour_presets`, `help_text`, etc., and the
forms render themselves from that.

## Installation & Import

This is a workspace package; it is consumed via the pnpm `workspace:` protocol:

```jsonc
// package.json
{
  "dependencies": {
    "@bcl32/forms": "workspace:^3.0.0"
  }
}
```

Imports may use the barrel entry point or per-component subpaths (both are declared in the
package `exports` map):

```ts
// Barrel import
import { AddModelForm, EditModelForm, FormElement } from "@bcl32/forms";

// Subpath import (deeper tree-shaking / explicit dependency)
import AddModelForm from "@bcl32/forms/AddModelForm";
import { ColourField } from "@bcl32/forms/ColourField";
```

> **Caveat:** `ColourField` is **not** re-exported from the barrel (`index.ts`). It is only
> reachable through the `@bcl32/forms/ColourField` subpath. `ColourArrayField`, by contrast,
> is available from both the barrel and the `@bcl32/forms/ColourArrayField` subpath.

> **Since 3.11.0** there are three subpaths that are **not** in the barrel, on purpose,
> because their point is what they do *not* pull in: `@bcl32/forms/fields` (the light field
> layer, renders on a server), `@bcl32/forms/validate` (pure validation, Node-safe) and
> `@bcl32/forms/ColourFieldView` (the colour field without its fetch). See
> [Light entries](#light-entries-fields-and-validate-since-3110).

## Public Exports

### Form components

| Name | Kind | Description | Signature / Props |
| --- | --- | --- | --- |
| `AddModelForm` | component | Renders a 2-column grid form for creating a new entity. Derives defaults from `ModelData` via `getFormDefault`, POSTs via `useDatabaseMutation`, and fires a sonner toast on success. | `(props: { ModelData: ModelData; add_api_url: string; query_invalidation: string[]; processing_function?: () => void; onClose?: () => void; onSuccess?: () => void }) => JSX.Element` |
| `EditModelForm` | component | Same 2-column grid pre-populated with `obj_data`. Computes a **minimal PATCH body** (only changed fields, via `changedFields` / `_diff.ts`), PATCHes to `ModelData.update_api_url/:id`, and toasts on success. With `ModelData.update_answers_list_row: true` (the app's claim that the PATCH answers with the row as its lists carry it) the answer is written into every cached list in `query_invalidation` that holds the row and those lists are left stale, not downloaded again; the other keys are invalidated as usual. | `(props: { ModelData: ModelData & { update_api_url: string }; query_invalidation: string[]; obj_data: { id: string \| number; [key: string]: unknown }; processing_function?: () => void; onSuccess?: (formData: FormData, objData: ObjData) => void; onClose?: () => void }) => JSX.Element` |
| `BulkEditModelForm` | component | Lets the user enable individual fields to patch across multiple selected rows. POSTs `{ ids, data, merge_fields }` to `resolveBulkUpdateUrl(ModelData)`. Handles the `colour_array` paired `_ids` sibling, merge-vs-replace mode for `list`/`id_list` fields, and avoids the rowSelection-clear-before-`isSuccess` unmount bug via refs. | `(props: { ModelData: ModelData; query_invalidation: string[]; rowSelection: Record<string, boolean>; setRowSelection: Dispatch<SetStateAction<Record<string, boolean>>>; onSuccess?: (ids: string[], data: FormData) => void; onClose?: () => void }) => JSX.Element` |
| `DeleteModelForm` | component | Confirms and POSTs deletion of selected row ids to `delete_api_url/bulk`. Handles `409` conflict responses with a structured skip-or-cascade resolution UI (internal `DeleteConflictView`). | `(props: { delete_api_url: string; query_invalidation: string[]; rowSelection: Record<string, boolean>; setRowSelection: Dispatch<SetStateAction<Record<string, boolean>>>; onClose?: () => void; onSuccess?: () => void }) => JSX.Element` |

> **Number fields carry numbers.** `FieldInput`'s number box holds the typed
> text itself and emits only what it means — a number, or `null` for an emptied
> box — through `@bcl32/data-utils/numbers`' `parseNumber`, never the browser's
> string. Unreadable text, a fraction on an `integer` field, more decimal places
> than the field's `decimals` (money: 2) and a value outside its `min`/`max`
> are reported (`onInvalid`) and never emitted. `EditModelForm` normalises the
> loaded row with `toNumberValue` and diffs against that, so a Decimal's
> `"12.50"` retyped as 12.5 is no change; Add and Bulk normalise their defaults
> the same way. All three show the reason under the field (`Width is required`
> for an emptied number whose attribute is not `nullable`, `Whole numbers only`,
> `2 decimal places at most`, `Between 1 and 5` / `At least 0` / `More than
> $0.00`, `Not a number`) and refuse to submit while one shows. The box takes
> inclusive bounds as native `min`/`max`, steps by the column's last place, and
> a money field shows its currency symbol inside the box. Under a
> `NumberAdapterProvider` (`@bcl32/utils/NumberAdapter`) a converting adapter
> makes the box show and read the display unit (a `text` box) while the form
> still holds stored units; money's currency-only adapter keeps a `number` box.

> **`ButtonDatePicker` was removed in 3.0.0 (MAJOR).** The old MUI
> `MobileDateTimePicker`-backed button (which required a parent
> `@mui/x-date-pickers` `LocalizationProvider`) is gone; `FormElement`'s
> `"datetime"` case now renders [`@bcl32/utils/DateTimePicker`](./utils.md) directly
> — no `LocalizationProvider` wrapper needed. If you imported `ButtonDatePicker`
> directly (rather than only through `FormElement`), switch to
> `@bcl32/utils/DateTimePicker`, whose props are `{ value: Dayjs | null, onChange,
> id?, disabled?, format?, placeholder?, triggerVariant?, className? }` (it commits
> on OK, not per keystroke — see the utils package doc).

### Field renderers & primitives

| Name | Kind | Description | Signature / Props |
| --- | --- | --- | --- |
| `FormElement` | component | Single-field renderer dispatched on `ModelAttribute.type`. Supported types: `string`, `textarea`, `number`, `boolean`, `list` (freeSolo Combobox), `single_combobox` (single-select freeSolo Combobox over the schema's `options`, with a clear button that writes `null`; since 3.4.0), `id_list` (multi-select with value/label mapping), `select`, `datetime` (`@bcl32/utils/DateTimePicker`, since 3.0.0 — see caveat below), `colour`, `colour_array`, `relation_collection`, `id` (with `reference` → `IdReferenceField` Combobox), `file`. Returns `null` for unrecognised types. **Since 3.11.0** a renderer registry is consulted first: the `renderers` prop, then the nearest `FieldRegistryProvider` (`@bcl32/forms/fields`); a registered type is drawn through `FieldShell` with the admin `:` after its label, and overrides a built-in type of the same name. A `resolve` prop (and the provider's) can pick a registry key per attribute instead. With neither, the switch runs exactly as before. | `(props: { entry_data: ModelAttribute; formData: FormData; setFormData: Dispatch<SetStateAction<FormData>>; change_datetime: (value: Dayjs \| null, name: string) => void; fieldError?; onFieldError?; renderers?: FieldRegistry<ModelAttribute>; resolve?: FieldResolver<ModelAttribute> }) => JSX.Element \| null` |
| `canRenderFormElement` | util | Predicate that mirrors `FormElement`'s non-null branches. Used by `BulkEditModelForm` and `EditModelForm` to filter out "ghost" cards for attributes that would render `null` (e.g. an `id` without `reference`, or unknown types). Since 3.11.0 it is also true for a type in `renderers`; both forms pass the context's registry, so a `FieldRegistryProvider` around a DataTable reaches its Edit and Bulk-edit dialogs. A third argument, a `resolve`, counts the key it picks (both forms pass the context's). A second argument that is not an object, or a third that is not a function, is ignored, so `.filter(canRenderFormElement)` still works. | `(attr: ModelAttribute, renderers?: FieldRegistry \| null, resolve?: FieldResolver \| null) => boolean` |
| `ColourField` | component | Single-colour picker button backed by `ColourPickerPopover`. When the field name matches `*_colour(s)` it writes a parallel `*_ids` array into `formData` for FK tracking. Colour presets are fetched via `useGroupedSwatches` using `ModelAttribute.colour_presets`. Since 3.11.0 it is that fetch plus `ColourFieldView`, takes `allowCustom` and `renderSwatchIcon` (passed to the popover), and its popover closes on Escape with focus back on the trigger. **Subpath-only export.** | `(props: { entry_data: ModelAttribute; formData: FormData; setFormData: Dispatch<SetStateAction<FormData>>; allowCustom?: boolean; renderSwatchIcon?: (s: ColourSwatch) => ReactNode }) => JSX.Element` |
| `ColourFieldView` | component | The colour field with no fetch (since 3.11.0, subpath `@bcl32/forms/ColourFieldView`, also re-exported from `./ColourField`): swatches come in as a prop, so the module never imports `@bcl32/hooks` or react-query. Same label, trigger and popover as `ColourField`; closes on a pick, an outside mouse-down and Escape. | `(props: { attr: ModelAttribute; value: string; onSelect: (hex: string, id?: string) => void; swatchGroups: SwatchGroups; currentId?: string; allowCustom?: boolean; renderSwatchIcon?: (s: ColourSwatch) => ReactNode; id?: string }) => JSX.Element` |
| `ColourArrayField` | component | Multi-colour swatch array editor. Each colour renders as a clickable circle with a remove badge; a `+` button adds new colours. Tracks a parallel `*_ids` FK array alongside the hex array. Edit/add each open a `ColourPickerPopover`. | `(props: { entry_data: ModelAttribute; formData: FormData; setFormData: Dispatch<SetStateAction<FormData>> }) => JSX.Element` |
| `AutoGrowTextarea` | component | A controlled `<textarea>` that auto-sizes its height to `scrollHeight` on every value change (via `useLayoutEffect` in the browser; since 3.11.0 a plain effect on a server, so a prerender prints no warning). Accepts a `ref`. No dependencies beyond React. | `React.ForwardRefExoticComponent<AutoGrowTextareaProps & React.RefAttributes<HTMLTextAreaElement>>`, where `AutoGrowTextareaProps` extends `TextareaHTMLAttributes` with a required `value: string` |
| `EditableDetailItem` | component | Click-to-edit field for a detail grid (since 3.9.0; moved from Home Helper and Print Tracker). Shows the value under a small-caps label; a click swaps in its editor, blur or Enter saves through `onSave({ [field]: value })`, Escape cancels, a `select` saves on change, and nothing is sent when the value did not change. A `number` edits in `FieldInput`'s number box (unit adapter, money's currency inside the box, `min`/`max`/`decimals`/`integer`, `number \| null` out): refused text (badInput, fraction, decimals, range) keeps the editor open, `aria-invalid`, with `fieldErrorText`'s reason under it (`role="alert"`, also the box's `title`), and a Decimal's `"12.50"` retyped as 12.5 is no change. `list` edits as chips inline, `id_list` in a dialog (ids on the wire), `single_combobox` as a free-text combobox. Editable only when the field's attribute in `modelData` is `editable` and `onSave` is given. Spacing is `density` (`tight`, the default, or `comfortable`), set app-wide by `DetailDensityProvider` from the same subpath. Also from the barrel. | `(props: { label: string; value: unknown; field: string; onSave?: (patch: Record<string, unknown>) => unknown; saving?: boolean; modelData?: { model_attributes?: ModelAttribute[] } \| null; inputType?: string; children?: ReactNode; icon?: ComponentType<{ className?: string }>; valueClassName?: string; density?: "tight" \| "comfortable" }) => JSX.Element` |
| `RelationCollectionField` | component | Inline-editable child-collection panel (`relation_collection` type). **Live mode** (`baseUrl` present): fetches rows via `useGetRequest`, renders each as a card with per-row debounced PATCH (in read mode a row's `note` is rendered as Markdown — GFM, raw HTML shown as text — and a long or multi-paragraph note spans the whole row), and supports add, delete, sort, and an optional thumbnail (fetch/upload/clear). **Create mode** (no `baseUrl`): shows a disabled notice. | `(props: { entry_data: ModelAttribute; baseUrl?: string; entityLabel?: string; resolveAssetUrl?: (path: string) => string; formData?: FormData; setFormData?: Dispatch<SetStateAction<FormData>> }) => JSX.Element` |

### Light entries: `/fields` and `/validate` (since 3.11.0)

One field contract and one validation semantics for the admin forms and for customer forms
on a prerendered page. Neither entry is in the barrel. `./fields` never imports
`@bcl32/hooks`, react-query, sonner, dayjs, `Combobox`, `DateTimePicker`, `Tooltip`,
`RelationCollectionField` or `ColourField` (`fields.imports.test.ts` walks its import graph),
and renders with `renderToString` in plain Node with no providers. Measured (esbuild,
minified, gzip -9, React external, utils and data-utils bundled): `./fields` 13.1 KB (16.3 KB
before its checkbox went native), of which tailwind-merge is about 6.6 KB; `./validate` 2.6 KB;
`FormElement` 96.5 KB for comparison. `fields.imports.test.ts` also keeps Radix's checkbox and
presence out of `./fields`.

**`@bcl32/forms/fields`**

| Name | Kind | Description |
| --- | --- | --- |
| `FieldInput` | component | The bare widget for `string`, `textarea`, `number`, `boolean`, `select`, `date` (what FormElement, EditableDetailItem and RelationCollectionField draw). Public since 3.11.0, so its props are semver surface. New, all optional: `size` (`sm` = `compact`, `md` = today, `lg` = 48 px, text-base; wins over `compact` when set), `classNames: { control?, input? }` and `inputProps` (below). `invalid` / `describedBy` now set `aria-invalid` / `aria-describedby` on every type; unset, nothing is written. A `string` or `textarea` whose descriptor has `min_length` / `max_length` gets native `minLength` / `maxLength`. **`boolean` is a native `<input type="checkbox">` here** (`h-6 w-6 accent-primary`, `lg`: `h-7 w-7`), so the entry carries no Radix; FormElement, EditableDetailItem and RelationCollectionField draw the package's internal FieldInput, which keeps the Radix checkbox byte for byte. With none of the new props and no limits on the descriptor, the markup of every other type is byte-identical. |
| `inputProps` | prop | `FieldInputHTMLProps`: extra attributes for the element FieldInput draws (the `<input>`, `<textarea>` or `<select>`): `autoComplete`, `spellCheck`, `enterKeyHint`, `inputMode`, `disabled`, a `maxLength` the descriptor lacks… The keys FieldInput owns are left out of the type and dropped at run time, so they never replace its own: `id`, `name`, `value`, `defaultValue`, `checked`, `onChange`, `onInput`, `onBlur`, `type`, `size`, `className`, every `aria-*`; and props it sets after them win too (a number's `step` / `min` / `max`, the descriptor's `minLength` / `maxLength`). Not passed to the admin path's Radix checkbox. |
| `FieldShell` | component | Label, inline hint and error (`role="alert"`) around a control: a plain `<label>` (no Radix, no tooltip). `labelAs`: `label` (default), `legend` (a `<fieldset>`), `inline` (control first, a checkbox) or `none`. Takes `labelSuffix`, `size`, `classNames`, `optional` + `optionalMark`, `errorIcon`. |
| `FieldSet` | component | Controlled group of fields for any descriptor type: `{ attrs, value, onChange(next, changed), errors?, showErrors?: "touched" \| "submitted" \| "always", submitted?, touched?, onBlur?, onParseError?, renderers?, resolve?, filter?, idPrefix? = "input_", labelSuffix?, size?, classNames?, children?(fields) }`. `onChange` always gets a new object. No `<form>`, submit, fetch or toast. Renderer lookup: the key `resolve` picks (this prop's, then the providers'), then `attr.type`, each through `renderers`, then the context, then `lightRenderers` (see [Choosing a renderer](#choosing-a-renderer-per-attribute)); an attr with no renderer, or `editable: false`, is skipped. The optional mark shows only on a field that may really be left empty (below). Errors are `FieldIssue`s (worded with `issueText`) or strings; "touched" (default) shows them after a change, blur or submit, so a server render never prints one. Hint and error ids are `${id}-hint` / `${id}-error`. |
| `useFieldSetState` | hook | `useFieldSetState(initial)` → `{ value, setValue, touched, submitted, markSubmitted, parseErrors, onParseError, reset, bind }`; spread `bind` onto `FieldSet` and pass `parseErrors` to `validate`. |
| `FieldRegistryProvider`, `useFieldRegistry`, `useFieldResolver`, `mergeRegistries` | component / hook / util | `<FieldRegistryProvider registry? resolve?>`: a registry, and optionally a `resolve`, in context, seen by every `FormElement` and `FieldSet` below it, including the forms `@bcl32/datatable` hosts. Nested providers merge (inner wins per type; the inner `resolve` is asked first, the outer one when it gives no key). A registered type overrides the built-in of the same name below the provider, so mount it as low as the page allows, or register the control under its own key and pick it per field with `resolve`. `useFieldResolver()` returns the chained resolver, for hosts that filter with `canRenderFormElement`. |
| `FieldRegistry`, `FieldRenderer`, `FieldRenderProps`, `FieldResolver`, `FieldInputHTMLProps` | types | `FieldRenderer = { Control: (props: FieldRenderProps) => ReactNode; labelAs?; isEmpty?(value); validate?(attr, value, values) }`. `FieldRenderProps = { attr, id, label, name, value, onChange, onChangeMany(patch), values, onBlur?, invalid, describedBy?, onParseError?, size, classNames }`; `label` is what the shell shows (`fieldLabel(attr)`, without the suffix or the optional mark), for a control that draws its own legend. `FieldResolver = (attr) => string \| null \| undefined`. |
| `lightRenderers` | registry | FieldInput's six types as renderers (`boolean` is the native checkbox, `labelAs: "inline"`). |
| `FieldStyleProvider`, `useFieldStyle` | component / hook | `size`, `classNames`, `labelSuffix`, `optionalMark`, `errorIcon` for every FieldSet and registered field below it. Props win over it, it wins over the defaults. FieldInput never reads it. `optionalMark` is shown only on a field that may really be left empty: not `required`, and either `nullable`, or with no non-empty `default` and nothing `validate` refuses empty (a non-nullable `number`, a string with `min_length >= 1`). So a choice with a default does not read "(optional)". |
| `FieldSize`, `FieldClassNames`, `FieldStyle`, `FieldBase`, `FieldIssue`, `FieldIssueCode` | types | Slots: `root`, `label`, `legend`, `optional`, `hint`, `control`, `input`, `error`, merged over the defaults with tailwind-merge. |

**`@bcl32/forms/validate`** (pure: no React, no DOM; imports only `@bcl32/data-utils/numbers`)

| Name | Kind | Description |
| --- | --- | --- |
| `validate` | util | `(attrs, values, opts?) => Record<string, FieldIssue>`: each field's first issue. Order: the number box's parse error, then empty-and-required, then the type's rules, then the registry's `validate`, then `crossField` rules (which only fill fields with no issue yet). Skips `editable: false` and what `only` excludes. Options: `only`, `parseErrors`, `charsets`, `registry`, `resolve` (the registry key per attribute, as FieldSet's picks it, for the entry's `isEmpty` / `validate`; the generic rules still go by `attr.type`), `crossField`, `skipUntouched`, `trim`. |
| `validateField` | util | The same for one field. |
| `trim` | option | Default `false`. When true, a string is stripped of leading and trailing whitespace before the required, length, charset and pattern checks (and the registry's `isEmpty` / `validate` see the stripped value), matching Pydantic's `str_strip_whitespace`. The set is Unicode White_Space, which is what Pydantic strips (it uses Rust's `trim`), not JS's `trim()`: U+0085 is stripped and U+FEFF is not. The form's value is never changed. |
| `textLength` | util | Code points after NFC (`"😀".length` is 2; this is 1, and e + a combining accent is 1). JSON Schema counts code points; Python's `len()` and a plain Pydantic `max_length` do too but **do not normalise**, so Pydantic refuses `"A" * 23 + "e\u0301"` at `max_length=24`. See [Agreeing with the server](#agreeing-with-the-server). |
| `isEmptyValue` | util | `undefined`, `null`, `""`, `[]`. |
| `issueText` | util | `(label, issue, attr?, adapter?) => string`. The number reasons in exactly `fieldErrorText`'s words (which now delegates to it), plus `At least 3 characters`, `At most 20 characters`, `Not in the expected format`, `These characters can't be used: ★ ♥`, `Choose one of the options`, and an `x-` issue's own `message`. Uses Intl: show it after interaction on prerendered pages. |
| `FieldBase`, `RuleSource`, `FieldIssue`, `ValidateOptions`, `CrossFieldRule`, `CharsetPolicy`, `RuleRegistry` | types | `RuleSource` is structural: a `ModelAttribute` fits with no cast (data-utils declares `required`, `min_length`, `max_length`, `pattern`, `charset`, `group` and `order`, which schema_utils 0.24.0 writes), and so does a hand-written descriptor, which may also carry `normalise: "NFC"`. |

Rules: `required` is `attr.required`, a non-nullable `number` that is `null` (today's rule) or
`""` on a string with `min_length >= 1`; `undefined` is untouched (empty for `required`
unless `skipUntouched`). Strings: `min_length` / `max_length` in NFC code points, then a
named `charset` policy (reports the offending characters, never the value), then `pattern`
as an **unanchored search**, like Pydantic (`[a-z]+` accepts `"ABCd"`; anchor with `^…$`). A
pattern JS cannot compile (with `u`, then without) is not checked and never throws. Numbers:
the value itself against `integer`, `decimals` (money: 2) and `min`/`max`. A `select`'s value
must be one of its `options`. An empty optional value passes the type rules.

#### Agreeing with the server

`validate` gives instant hints; the server stays the authority. For the two to agree on text:

- **Normalise to NFC on the server, before the length check.** `textLength` counts NFC code
  points; plain Pydantic counts raw code points. A `BeforeValidator` does it:

  ```python
  import unicodedata
  from typing import Annotated
  from pydantic import BeforeValidator, Field

  def nfc(v):
      return unicodedata.normalize("NFC", v) if isinstance(v, str) else v

  LidText = Annotated[str, BeforeValidator(nfc), Field(max_length=24)]
  ```

- **Pass `trim: true`** when the model uses `str_strip_whitespace`.
- **The browser's `maxLength`** (FieldInput sets it from `max_length`) counts UTF-16 units and
  does not normalise: an emoji is 2, a decomposed accent is 2. It can refuse text the server
  would take but never lets through text a raw or NFC code-point limit refuses, save the few
  characters NFC itself expands (U+0344, U+0F73, U+FB2C: 1 unit, 2 or 3 code points after
  NFC). `minLength` is looser for the same reason and only checked on submit.

#### Choosing a renderer per attribute

A registry is keyed by name. By default the name is `attr.type`, so registering `select`
replaces every select below the provider. To draw only some, register the control under its
own key and return that key from `resolve`:

```tsx
const registry = { "radio-cards": { Control: RadioCards, labelAs: "legend" } };
const resolve = (attr) => (attr.type === "select" && attr.group === "Lid" ? "radio-cards" : undefined);

<FieldRegistryProvider registry={registry} resolve={resolve}>
  <FieldSet attrs={attrs} {...form.bind} />
</FieldRegistryProvider>
```

Precedence, for each attribute:

1. The key: the `resolve` prop (FieldSet, FormElement) is asked first, then the nearest
   provider's, then outer providers'. The first that returns a string wins.
2. That key is looked up through every registry in order: the `renderers` prop, the
   provider's registry, then (FieldSet only) `lightRenderers`. A resolved key therefore beats
   a registered `attr.type` even in an earlier registry.
3. If no key was given, or no registry holds it, `attr.type` is looked up the same way, and
   then FormElement falls back to its built-in switch. FormElement's built-in types are not a
   registry, so resolving to `"textarea"` there finds nothing and falls back; on a FieldSet it
   finds `lightRenderers.textarea`.

`canRenderFormElement(attr, renderers?, resolve?)` follows the same rule, and `EditModelForm` /
`BulkEditModelForm` pass the context's registry and resolver. Pass the same `resolve` to
`validate` so a resolved entry's `isEmpty` / `validate` run.

Nothing in the existing forms calls `validate` yet, so `fieldErrors` and every form behave as
before (a parity test pins `fieldErrors` ≡ `validate` on number fields with in-range values).

### Hooks

| Name | Kind | Description | Signature |
| --- | --- | --- | --- |
| `useDebouncedCallback` | hook | Returns `{ debounced, flush, cancel }` for a callback. Trailing-edge debounce; latest args win; flushes on unmount. Used internally by `RelationCollectionField` for auto-save. | `<A extends unknown[]>(fn: (...args: A) => void, delay?: number) => { debounced: (...args: A) => void; flush: () => void; cancel: () => void }` |

### Types

| Name | Kind | Description | Signature |
| --- | --- | --- | --- |
| `FormData` | type | Plain index-signature type used as the state shape for all form components. | `export interface FormData { [key: string]: unknown }` |
| `FormElementProps` | type | Props interface for `FormElement`, exported for consumers that build custom wrappers. | `export interface FormElementProps { entry_data: ModelAttribute; formData: FormData; setFormData: Dispatch<SetStateAction<FormData>>; change_datetime: (value: Dayjs \| null, name: string) => void; fieldError?: FieldError; onFieldError?: (name, reason) => void; renderers?: FieldRegistry<ModelAttribute>; resolve?: FieldResolver<ModelAttribute> }` |
| `EntryData` | type | **Deprecated** re-export alias for `ModelAttribute` from `@bcl32/data-utils` (JSDoc-marked `@deprecated`). Use `ModelAttribute` directly. | `export type EntryData = ModelAttribute` |

## Dependencies

### Internal (`@bcl32/*`)

| Package | Used for |
| --- | --- |
| [`@bcl32/data-utils`](./data-utils.md) | `ModelData`, `ModelAttribute`, `getFormDefault`, and related descriptor types. |
| [`@bcl32/hooks`](./hooks.md) | `useDatabaseMutation`, `useGetRequest`, and `apiFetch` (used directly by `DeleteModelForm`). |
| [`@bcl32/utils`](./utils.md) | Shared UI primitives — `Combobox`, `ColourPickerPopover`, Radix `ToggleGroup` (in the delete conflict view), etc. |

### Peer dependencies

These must be supplied by the consuming app:

| Package | Range | |
| --- | --- | --- |
| `react` | `^18.2.0` | |
| `react-dom` | `^18.2.0` | |
| `@tanstack/react-query` | `^5.18.1` | optional since 3.11.0 |
| `dayjs` | `^1.11.10` | optional since 3.11.0 |
| `sonner` | `^2.0.7` | optional since 3.11.0 |

The three are `peerDependenciesMeta.optional`, so an app that imports only `./fields`,
`./validate` or `./ColourFieldView` is not made to install them. Every other entry (the CRUD
forms, `FormElement`, `ColourField`, `RelationCollectionField`, …) still needs them, as
before. `@bcl32/hooks`, a dependency, still declares react-query as a required peer of its
own.

### External (bundled) dependencies

`lucide-react`. (`@mui/material`, `@mui/icons-material`, and `@mui/x-date-pickers`
were removed in 3.0.0 along with `ButtonDatePicker`.)

### UI libraries

- **lucide-react** — icons throughout, e.g. `DeleteModelForm`'s `Trash2` (replaces
  the old `@mui/icons-material` `DeleteIcon` — see [Conventions](#conventions--patterns)).
- **`@bcl32/utils/DateTimePicker`** — powers the `datetime` field type (replaces
  MUI's `MobileDateTimePicker`-based `ButtonDatePicker`, removed in 3.0.0).
- **Radix** — used indirectly via `@bcl32/utils`' `ToggleGroup` in `DeleteModelForm`'s conflict view.
- **Tailwind CSS** — utility classes used throughout for layout, spacing, and colour.

## Conventions & Patterns

Things a consumer **must** know to use this package correctly:

- **ModelData descriptor pattern.** All CRUD forms are driven by a `ModelData` object whose
  `model_attributes` array declares each field. Consumers must construct and pass this
  descriptor — no inline field config is accepted.
- **Edit requires `update_api_url`.** `EditModelForm` requires the `ModelData` to be extended
  with `update_api_url` (`ModelData & { update_api_url: string }`). `AddModelForm` instead takes
  `add_api_url` as a **separate** prop, and `DeleteModelForm` takes `delete_api_url` directly.
- **`BulkEditModelForm` takes plain `ModelData` and resolves its own URL.** It posts to
  `resolveBulkUpdateUrl(ModelData)` (from `@bcl32/data-utils`), which as of data-utils 2.4.0
  reads the generated `bulk_update_api_url` and nothing else — the fallback to
  `update_api_url + "/bulk-update"` was a migration window and is gone. Bulk update is
  therefore its **own** capability: an entity can be row-editable with no bulk route, and this
  form must not be mounted for one. `DataTableToolbar` gates on the same resolver.
- **`colour_array` carries a sibling `_ids` array.** `colour_array` (and `*_colour(s)`) fields
  silently manage a parallel `*_ids` FK array in `formData` (derived by replacing
  `/_colours?$/` with `/_ids/`). The backend schema must include this sibling key.
  `BulkEditModelForm` propagates it automatically, but `AddModelForm` / `EditModelForm`
  callers should be aware it will be submitted.
- **`datetime` fields need no provider (as of 3.0.0).** `FormElement`'s `"datetime"`
  case renders `@bcl32/utils/DateTimePicker` directly — there is no
  `LocalizationProvider` (or any other ancestor requirement) to wire up, unlike the
  old MUI-based `ButtonDatePicker` it replaced.
- **`RelationCollectionField` is dual-mode.** Without `baseUrl` it is a disabled placeholder;
  with `baseUrl` it fetches and manages child rows directly via `apiFetch` (bypassing the
  TanStack Query write path). On detail pages, pass `baseUrl` resolved to the parent entity's
  collection endpoint.
- **Do not clear `rowSelection` synchronously in `BulkEditModelForm`.** The form conditionally
  unmounts when `selectedIds.length === 0`, which kills the `isSuccess` effect before it
  fires. The form clears selection **itself** inside the success effect — do not clear it in an
  `onSuccess` callback or in `handleSubmit`.
- **409 conflict shape.** `DeleteModelForm` handles `409` conflicts via `ApiError.details`
  with the `ConflictDetail` shape `{ blocked, deletable, message?, code? }`. The backend must
  return this shape for the cascade UI to appear.
- **TanStack Query context is required.** A `QueryClientProvider` must wrap all consumers,
  since `useDatabaseMutation`, `useGetRequest`, and `DeleteModelForm`'s `useMutation` all
  depend on it. (`./fields`, `./validate` and `./ColourFieldView` need no provider at all.)

## Known Smells & Caveats

These are documented limitations and rough edges to be aware of (none are dead code):

- **Duplicated `LabelWithHelp`.** Defined verbatim in `ColourFieldView.tsx`,
  `ColourArrayField.tsx`, and `FormElement.tsx`. Should be a shared internal module.
- **dayjs plugin setup is in one place (since 3.11.0).** `datetimeSetup.ts` extends dayjs with
  utc and timezone; only FormElement's datetime renderer imports it. The four module-scope
  copies in FormElement and the CRUD forms are gone.
- **Untyped bulk mutation payload.** `BulkEditModelForm` casts `(mutation.data as any)?.updated`
  in two places (lines 169 and 253) because `useDatabaseMutation` returns an untyped result,
  losing compile-time safety on the success payload.
- **`EntryData` is deprecated but still exported.** It is marked `@deprecated` in
  `FormElement.tsx` yet still re-exported from `index.ts`, with no migration deadline beyond
  "use `ModelAttribute` from `@bcl32/data-utils`".
- **`RelationCollectionField`'s `formData` / `setFormData` are unused.** They exist only for
  `FormElement` compatibility (`RelationCollectionField.tsx` lines 72-75) but do nothing —
  passing `setFormData` will not wire any state updates. Misleading API.
- **Imperative DOM manipulation for datetime labels.** `AddModelForm` uses
  `document.getElementById` (line 44) to update a datetime display label, bypassing React
  state. The same pattern appears in `BulkEditModelForm.tsx` (lines 82-84) and
  `EditModelForm.tsx` (lines 47-55).
- **`DeleteModelForm` bypasses the mutation abstraction.** It calls `useMutation` from
  `@tanstack/react-query` directly (line 287) and imports `apiFetch` from `@bcl32/hooks/apiFetch`
  directly, rather than using `useDatabaseMutation` like the other forms — an inconsistency in
  the mutation layer.
- **`useGroupedSwatches` is internal-only.** Used by `ColourField` and `ColourArrayField` but
  not in `index.ts` or the package `exports` map. Consumers building a custom colour field
  cannot reuse its swatch-fetching logic.
- **`_diff.ts` helpers are not exported.** `deepEqual` and `changedFields` are internal; in
  particular `deepEqual` would be useful for consumers comparing form state externally but is
  inaccessible.

## Minimal Usage Example

```tsx
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AddModelForm } from "@bcl32/forms";
import type { ModelData } from "@bcl32/data-utils";

const queryClient = new QueryClient();

// The descriptor that drives the form.
const SpoolModelData: ModelData = {
  model_name: "spool",
  model_attributes: [
    { name: "name", type: "string", editable: true, help_text: "Display name" },
    { name: "weight_grams", type: "number", editable: true },
    { name: "material", type: "select", editable: true, options: ["PLA", "PETG", "ABS"] },
  ],
};

export function AddSpoolDialog({ onClose }: { onClose: () => void }) {
  return (
    // useDatabaseMutation requires a QueryClientProvider in the tree.
    <QueryClientProvider client={queryClient}>
      <AddModelForm
        ModelData={SpoolModelData}
        add_api_url="/api/spools"
        query_invalidation={["spools"]}
        onSuccess={() => console.log("created")}
        onClose={onClose}
      />
    </QueryClientProvider>
  );
}
```

---

_Part of the `@bcl32/*` React package suite — see the [Packages Overview](../00-OVERVIEW.md)._
