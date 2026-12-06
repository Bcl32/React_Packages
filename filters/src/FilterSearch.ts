import { formatNumber, formatNumberRange, parseNumber, type UnitAdapter } from "@bcl32/data-utils/numbers";
import type { AdapterResolver } from "@bcl32/utils/NumberAdapter";

import { adapterOf } from "./adapterOf";

import { baseFieldName, resolveFilterKind } from "./BuildFilterCatalog";
import { DATE_PRESETS, isDatePreset } from "./dateOnly";
import { parseBooleanValue } from "./predicates";
import { humanizeFieldName } from "./utils";
import type {
  BooleanFilterValue,
  DatasetStats,
  DatePreset,
  FilterInitialValue,
  FilterKind,
  FilterOption,
  Filters,
  ModelAttribute,
  NumberRange,
} from "./types";

/**
 * Schema-driven filter search: turn a typed query ("PLA", "weight > 200",
 * "material: petg") into ranked, appliable filter suggestions.
 *
 * Three pure pieces, mirroring the catalog/create/apply split the dynamic
 * filters already use:
 *   BuildFilterSearchIndex — model attributes + dataset stats → searchable index
 *   SearchFilterIndex      — index + query → scored FilterSuggestion[]
 *   ApplyFilterSuggestion  — suggestion → change_filters / add_filter calls
 *
 * The index is value-first: every enumerable value (options lists, tag/colour
 * pools, distinct string values) knows which field owns it, so a bare "PLA"
 * resolves to "BaseMaterial: PLA" without any syntax from the user.
 */

/** The kind a field searches as: the same kinds the picker uses. */
export type SearchFieldKind = FilterKind;

export interface SearchValueEntry {
  value: string;
  label: string;
  /** Rows in the full dataset carrying this value, when stats know it. */
  count?: number;
}

export interface SearchFieldEntry {
  field: string;
  title: string;
  /** Extra names this field answers to (schema `searchAliases` passthrough). */
  aliases: string[];
  kind: SearchFieldKind;
  /** Enumerable values for value-first matching; empty for number/datetime. */
  values: SearchValueEntry[];
  /**
   * A text column's values too long to offer as suggestions, normalised for
   * matching. They are searched, not shown: typed text found in one is
   * offered as a plain "contains" on the column.
   */
  unlisted?: string[];
  /**
   * A text column with more distinct values than the index holds. What typed
   * text would match beyond them is unknown, so the plain "contains" is always
   * on offer for it.
   */
  partial?: boolean;
  /** Live data bounds, kind-specific — shown as the suggestion detail. */
  min?: number;
  max?: number;
  earliest?: string;
  latest?: string;
  /** The attribute this entry indexes, by reference (see FilterValue.attr). */
  attr: ModelAttribute;
}

export type FilterSearchAction =
  | { type: "options-value"; field: string; value: string }
  | { type: "string-value"; field: string; value: string }
  | { type: "boolean-value"; field: string; value: Exclude<BooleanFilterValue, null> }
  | { type: "date-preset"; field: string; value: DatePreset }
  | { type: "number-range"; field: string; min?: number; max?: number }
  | { type: "add-field"; field: string };

export interface FilterSuggestion {
  field: string;
  /** Primary display text, e.g. `BaseMaterial: PLA` or `Weight > 200 g`. */
  label: string;
  /** Muted right-hand hint: row count, or what applying will do. */
  detail?: string;
  score: number;
  action: FilterSearchAction;
  /** The canonical full query that expresses this suggestion, when the typed
   * text is a prefix of it — drives the inline ghost-text autocomplete. */
  completion?: string;
}

interface GroupCountLike {
  name: string;
  length: number;
}

/** Values longer than this can't be a useful chip/suggestion (textarea junk). */
const MAX_VALUE_LENGTH = 60;
/**
 * Bound per-field index size so a huge free-text column stays cheap to scan on
 * every keystroke. High enough that a page's names all fit (a column of 567
 * part names lost 262 of them to a bound of 300); a text column that still
 * overflows it is marked `partial`. Listed and unlisted values share it.
 */
const MAX_VALUES_PER_FIELD = 5000;
/** Typed text shorter than this is not offered as a "contains" search. */
const MIN_CONTAINS_LENGTH = 2;

function statValue(stats: DatasetStats, field: string, name: string): unknown {
  return stats?.[field]?.find((s) => s.name === name)?.value;
}

/** Distinct-value groups from CalculateFeatureStats, keyed for count lookups. */
function countGroups(stats: DatasetStats, field: string): GroupCountLike[] {
  const raw = statValue(stats, field, "count");
  return Array.isArray(raw)
    ? (raw as GroupCountLike[]).filter((g) => g && typeof g.name === "string")
    : [];
}

function toValueEntries(
  options: FilterOption[] | undefined,
  groups: GroupCountLike[],
  optionsStat: unknown,
): SearchValueEntry[] {
  const counts = new Map(groups.map((g) => [g.name, g.length]));

  // Enriched schema options are canonical when present: they carry the label
  // mapping for id-backed fields (systems) where the raw value is an id.
  if (Array.isArray(options) && options.length > 0) {
    return options.map((o) => ({
      value: String(o.value),
      label: String(o.label ?? o.value),
      count: counts.get(String(o.value)) ?? counts.get(String(o.label)),
    }));
  }

  // list/colour attributes publish an "options" stat (the distinct value pool).
  if (Array.isArray(optionsStat) && optionsStat.length > 0) {
    return (optionsStat as unknown[]).map((v) => ({
      value: String(v),
      label: String(v),
      count: counts.get(String(v)),
    }));
  }

  // string/select attributes only have grouped counts.
  return groups.map((g) => ({ value: g.name, label: g.name, count: g.length }));
}

/**
 * Build the search index for one entity. Fields with nothing to filter on
 * (no stats, degenerate ranges, zero distinct values) are left out entirely —
 * same philosophy as the picker's hidden "unavailable" section.
 */
export function BuildFilterSearchIndex(
  model_attributes: ModelAttribute[],
  datasetStats: DatasetStats,
): SearchFieldEntry[] {
  if (!Array.isArray(model_attributes)) return [];
  const index: SearchFieldEntry[] = [];

  for (const item of model_attributes) {
    const kind = resolveFilterKind(item);
    if (!kind) continue;

    const field = item["name"];
    const base: Omit<SearchFieldEntry, "values"> = {
      field,
      title: item.title ?? humanizeFieldName(field),
      aliases: item.searchAliases ?? [],
      kind,
      attr: item,
    };

    if (kind === "number") {
      const min = statValue(datasetStats, field, "min");
      const max = statValue(datasetStats, field, "max");
      if (typeof min !== "number" || typeof max !== "number" || min === max) continue;
      index.push({ ...base, values: [], min, max });
      continue;
    }

    if (kind === "datetime") {
      const earliest = statValue(datasetStats, field, "earliest");
      const latest = statValue(datasetStats, field, "latest");
      if (!earliest || !latest || earliest === latest) continue;
      index.push({
        ...base,
        values: [],
        earliest: String(earliest),
        latest: String(latest),
      });
      continue;
    }

    if (kind === "date") {
      // The presets are the values: "due: before today" and a bare "today"
      // both resolve without the user knowing the control's shape.
      index.push({ ...base, values: DATE_PRESETS.map((p) => ({ value: p.value, label: p.label })) });
      continue;
    }

    if (kind === "boolean") {
      // Fixed values, not read from the attribute: Yes and No, and Unknown
      // where the field can be empty.
      const values: SearchValueEntry[] = [
        { value: "true", label: "Yes" },
        { value: "false", label: "No" },
      ];
      if (item["nullable"] === true) values.push({ value: "unknown", label: "Unknown" });
      index.push({ ...base, values });
      continue;
    }

    const groups = countGroups(datasetStats, field);

    if (kind === "string") {
      // Zero distinct values = column never populated; no count stat at all
      // (textareas) still supports a useful contains-search, so keep the field.
      const hasCountStat = statValue(datasetStats, field, "count") !== undefined;
      if (hasCountStat && groups.length === 0) continue;
      const values: SearchValueEntry[] = [];
      const unlisted: string[] = [];
      for (const g of groups.slice(0, MAX_VALUES_PER_FIELD)) {
        if (g.name.length <= MAX_VALUE_LENGTH) values.push({ value: g.name, label: g.name, count: g.length });
        else unlisted.push(normalize(g.name));
      }
      index.push({
        ...base,
        values,
        unlisted: unlisted.length > 0 ? unlisted : undefined,
        partial: groups.length > MAX_VALUES_PER_FIELD,
      });
      continue;
    }

    // options
    const values = toValueEntries(
      item["options"] as FilterOption[] | undefined,
      groups,
      statValue(datasetStats, field, "options"),
    ).filter((v) => v.label.length <= MAX_VALUE_LENGTH);
    if (values.length === 0) continue;
    index.push({ ...base, values: values.slice(0, MAX_VALUES_PER_FIELD) });
  }

  return index;
}

const normalize = (s: string) => s.toLowerCase().replace(/[_\s]+/g, " ").trim();

/** 3 = exact, 2 = prefix, 1 = substring, 0 = no match. */
function matchScore(candidate: string, query: string): number {
  if (candidate === query) return 3;
  if (candidate.startsWith(query)) return 2;
  if (candidate.includes(query)) return 1;
  return 0;
}

function fieldMatchScore(entry: SearchFieldEntry, query: string): number {
  let best = 0;
  for (const name of [entry.title, entry.field, ...entry.aliases]) {
    best = Math.max(best, matchScore(normalize(name), query));
    if (best === 3) break;
  }
  return best;
}

// A custom filter is never indexed — it is only ever a sub-filter, built from
// no attribute — but the kind-keyed tables still need its row to typecheck.
const KIND_DETAIL: Record<SearchFieldKind, string> = {
  number: "numeric range",
  datetime: "date range",
  date: "day",
  string: "text search",
  boolean: "yes / no",
  options: "options",
  custom: "",
};

/** The live-data summary for a field-level suggestion ("12 – 511", "8 values"). */
function fieldDetail(entry: SearchFieldEntry, adapterFor?: AdapterResolver): string {
  if (entry.kind === "number" && entry.min !== undefined && entry.max !== undefined) {
    return formatNumberRange(entry.min, entry.max, entry.attr, {
      compact: true,
      adapter: adapterOf(adapterFor, entry.attr),
      unit: true,
    });
  }
  if (entry.kind === "datetime" && entry.earliest && entry.latest) {
    return `${entry.earliest.slice(0, 10)} – ${entry.latest.slice(0, 10)}`;
  }
  if (entry.kind === "boolean") return KIND_DETAIL.boolean;
  if (entry.values.length > 0) {
    return `${entry.values.length} value${entry.values.length === 1 ? "" : "s"}`;
  }
  return KIND_DETAIL[entry.kind];
}

/** Small boost so enum-style hits outrank free-text hits at equal match. */
const KIND_BOOST: Record<SearchFieldKind, number> = {
  options: 10,
  boolean: 8,
  string: 5,
  number: 0,
  datetime: 0,
  date: 0,
  custom: 0,
};

function countDetail(count: number | undefined): string | undefined {
  return typeof count === "number" ? `${count} in data` : undefined;
}

interface SearchOptions {
  filters: Filters;
  /** Whether unmounted fields can be instantiated (addFilter is wired). */
  canAdd: boolean;
  maxResults?: number;
  /**
   * The app's unit adapters (`useNumberAdapter`). A typed number is in the
   * field's DISPLAY unit, so it is converted to the stored unit before it
   * becomes a filter value, and labels print the stored value back.
   */
  adapterFor?: AdapterResolver;
}

/**
 * A number typed in a field's display unit, as the stored value; null when the
 * text is not one. No attribute is passed on purpose: "rating > 3.5" is a fair
 * question about an integer column, which parseNumber would refuse as a value.
 */
function typedNumber(text: string, adapter: UnitAdapter | null): number | null {
  const parsed = parseNumber(text, undefined, { adapter });
  return parsed.ok ? parsed.value : null;
}

/** The filter-map keys' resolved data columns — what's already on screen. */
function mountedFields(filters: Filters): Set<string> {
  const mounted = new Set<string>();
  for (const key of Object.keys(filters ?? {})) {
    mounted.add(filters[key]?.field ?? baseFieldName(key));
  }
  return mounted;
}

const COMPARISON_RE = /^(.+?)\s*(>=|<=|>|<|==?|:)\s*(.+)$/;
/** A comparison the user is still typing — field and operator, no value yet. */
const PARTIAL_COMPARISON_RE = /^(.+?)\s*(>=|<=|>|<|==?|:)\s*$/;
const RANGE_RE = /^(.+?)\s+(-?\d+(?:\.\d+)?)\s*(?:-|–|\bto\b)\s*(-?\d+(?:\.\d+)?)$/;

/** Starter ordering when the box is focused but empty. */
const STARTER_SCORE: Record<SearchFieldKind, number> = {
  options: 50,
  boolean: 40,
  string: 30,
  number: 20,
  date: 15,
  datetime: 10,
  custom: 0,
};

/** What picking one of a field's values does. */
function valueAction(entry: SearchFieldEntry, value: string): FilterSearchAction {
  if (entry.kind === "string") return { type: "string-value", field: entry.field, value };
  if (entry.kind === "date" && isDatePreset(value)) {
    return { type: "date-preset", field: entry.field, value };
  }
  if (entry.kind === "boolean") {
    const parsed = parseBooleanValue(value);
    if (parsed != null) return { type: "boolean-value", field: entry.field, value: parsed };
  }
  return { type: "options-value", field: entry.field, value };
}

function comparisonLabel(op: string): string {
  if (op === "=" || op === "==" || op === ":") return "=";
  return op;
}

/**
 * Rank the index against a query. Three passes share one result pool:
 * structured comparisons ("weight > 200", "material: pla"), explicit numeric
 * ranges ("weight 100-200"), and the bare value/field scan. Duplicates (same
 * resulting action) keep their best score.
 */
export function SearchFilterIndex(
  index: SearchFieldEntry[],
  rawQuery: string,
  { filters, canAdd, maxResults = 8, adapterFor }: SearchOptions,
): FilterSuggestion[] {
  const query = normalize(rawQuery);
  const mounted = mountedFields(filters);
  const usable = (entry: SearchFieldEntry) => mounted.has(entry.field) || canAdd;
  const pool: FilterSuggestion[] = [];

  // Empty box, focused: offer every filterable field as a starting point so
  // the vocabulary is discoverable without typing anything.
  if (!query) {
    return index
      .filter(usable)
      .map((entry) => ({
        field: entry.field,
        label: `Filter by ${entry.title}`,
        detail: fieldDetail(entry, adapterFor),
        score: STARTER_SCORE[entry.kind],
        action: { type: "add-field", field: entry.field } as FilterSearchAction,
      }))
      .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
      .slice(0, maxResults);
  }

  // "material:" / "weight >" — the value is still being typed. Enumerate the
  // field's values as ready-to-apply completions; for range kinds fall back to
  // a field suggestion whose detail shows the live bounds to type against.
  const partial = PARTIAL_COMPARISON_RE.exec(query);
  if (partial) {
    const fieldPart = partial[1].trim();
    const rawPrefix = rawQuery.trimEnd();
    for (const entry of index) {
      const fieldScore = fieldMatchScore(entry, fieldPart);
      if (fieldScore === 0 || !usable(entry)) continue;

      if (entry.values.length > 0) {
        for (const v of entry.values) {
          pool.push({
            field: entry.field,
            label: `${entry.title}: ${v.label}`,
            detail: countDetail(v.count) ?? KIND_DETAIL[entry.kind],
            score:
              70 +
              fieldScore * 3 +
              Math.min(5, Math.log2(1 + (v.count ?? 0))),
            action: valueAction(entry, v.value),
            completion: `${rawPrefix} ${v.label}`,
          });
        }
        continue;
      }

      pool.push({
        field: entry.field,
        label: `Filter by ${entry.title}`,
        detail: fieldDetail(entry, adapterFor),
        score: 60 + fieldScore * 3,
        action: { type: "add-field", field: entry.field },
      });
    }
  }

  const comparison = partial ? null : COMPARISON_RE.exec(query);
  if (comparison) {
    const [, fieldPart, op, valuePart] = comparison;
    // The user's casing for free-text application — re-parse the raw query,
    // since `valuePart` went through normalization.
    const rawValue = COMPARISON_RE.exec(rawQuery.trim())?.[3]?.trim() ?? valuePart.trim();
    for (const entry of index) {
      const fieldScore = fieldMatchScore(entry, fieldPart.trim());
      if (fieldScore === 0 || !usable(entry)) continue;

      if (entry.kind === "number") {
        const adapter = adapterOf(adapterFor, entry.attr);
        const num = typedNumber(valuePart, adapter);
        if (num === null) continue;
        const range =
          op === ">" || op === ">="
            ? { min: num }
            : op === "<" || op === "<="
              ? { max: num }
              : { min: num, max: num };
        pool.push({
          field: entry.field,
          label: `${entry.title} ${comparisonLabel(op)} ${formatNumber(num, entry.attr, { adapter, unit: true })}`,
          detail: KIND_DETAIL.number,
          score: 90 + fieldScore * 3,
          action: { type: "number-range", field: entry.field, ...range },
        });
        continue;
      }

      if (op !== ":" && op !== "=" && op !== "==") continue;

      if (entry.kind === "options" || entry.kind === "boolean" || entry.kind === "date") {
        const typedEnd = rawQuery.trimEnd();
        for (const v of entry.values) {
          const valueScore = Math.max(
            matchScore(normalize(v.label), valuePart.trim()),
            matchScore(normalize(v.value), valuePart.trim()),
          );
          if (valueScore === 0) continue;
          const completes =
            rawValue.length > 0 &&
            v.label.toLowerCase().startsWith(rawValue.toLowerCase()) &&
            typedEnd.toLowerCase().endsWith(rawValue.toLowerCase());
          pool.push({
            field: entry.field,
            label: `${entry.title}: ${v.label}`,
            detail: countDetail(v.count) ?? KIND_DETAIL[entry.kind],
            score: 85 + valueScore * 5 + fieldScore * 3,
            action: valueAction(entry, v.value),
            completion: completes
              ? typedEnd.slice(0, typedEnd.length - rawValue.length) + v.label
              : undefined,
          });
        }
        continue;
      }

      if (entry.kind === "string") {
        // Free text: apply whatever the user typed, preserving their casing.
        pool.push({
          field: entry.field,
          label: `${entry.title} contains "${rawValue}"`,
          detail: KIND_DETAIL.string,
          score: 80 + fieldScore * 3,
          action: { type: "string-value", field: entry.field, value: rawValue },
        });
      }
    }
  }

  const range = RANGE_RE.exec(query);
  if (range) {
    const [, fieldPart, lo, hi] = range;
    for (const entry of index) {
      if (entry.kind !== "number") continue;
      const fieldScore = fieldMatchScore(entry, fieldPart.trim());
      if (fieldScore === 0 || !usable(entry)) continue;
      const adapter = adapterOf(adapterFor, entry.attr);
      const a = typedNumber(lo, adapter);
      const b = typedNumber(hi, adapter);
      if (a === null || b === null) continue;
      const min = Math.min(a, b);
      const max = Math.max(a, b);
      pool.push({
        field: entry.field,
        label: `${entry.title}: ${formatNumberRange(min, max, entry.attr, { adapter, unit: true })}`,
        detail: KIND_DETAIL.number,
        score: 90 + fieldScore * 3,
        action: { type: "number-range", field: entry.field, min, max },
      });
    }
  }

  // Bare scan: values first (the "PLA" case), then field names.
  const typed = rawQuery.trim();
  // Text columns with no values to look in at all (a description): offered as
  // a "contains" search only when nothing else matched, see below.
  const blind: FilterSuggestion[] = [];
  for (const entry of index) {
    if (!usable(entry)) continue;

    if (entry.kind === "string" && typed.length >= MIN_CONTAINS_LENGTH) {
      const contains: FilterSuggestion = {
        field: entry.field,
        label: `${entry.title} contains "${typed}"`,
        detail: KIND_DETAIL.string,
        score: 6,
        action: { type: "string-value", field: entry.field, value: typed },
      };
      // The text is in a value too long to list, so the plain search is sure
      // to find it; or the column holds more than was indexed, and it may.
      if (entry.partial || entry.unlisted?.some((value) => value.includes(query))) pool.push(contains);
      else if (entry.values.length === 0 && !entry.unlisted) blind.push({ ...contains, score: 2 });
    }

    for (const v of entry.values) {
      const labelScore = matchScore(normalize(v.label), query);
      const valueScore =
        v.value === v.label ? labelScore : Math.max(labelScore, matchScore(normalize(v.value), query));
      if (valueScore === 0) continue;
      const popularity = Math.min(5, Math.log2(1 + (v.count ?? 0)));
      pool.push({
        field: entry.field,
        label: `${entry.title}: ${v.label}`,
        detail: countDetail(v.count) ?? KIND_DETAIL[entry.kind],
        score: valueScore * 20 + KIND_BOOST[entry.kind] + popularity,
        action: valueAction(entry, v.value),
        completion: v.label.toLowerCase().startsWith(rawQuery.trim().toLowerCase())
          ? v.label
          : undefined,
      });
    }

    const fieldScore = fieldMatchScore(entry, query);
    if (fieldScore > 0) {
      pool.push({
        field: entry.field,
        label: `Filter by ${entry.title}`,
        detail: fieldDetail(entry, adapterFor),
        score: fieldScore * 10,
        action: { type: "add-field", field: entry.field },
      });
    }
  }

  // Nothing matched anywhere: the typed text may still be in a column whose
  // values were never counted, which beats "No matching filters".
  if (pool.length === 0) pool.push(...blind);

  // Dedupe on the resulting action, keeping the best-scored variant.
  const best = new Map<string, FilterSuggestion>();
  for (const s of pool) {
    const key = JSON.stringify(s.action);
    const prev = best.get(key);
    if (!prev || s.score > prev.score) best.set(key, s);
  }

  return [...best.values()]
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, maxResults);
}

export interface ApplySuggestionContext {
  filters: Filters;
  change_filters: (name: string, key: string, value: unknown) => void;
  add_filter?: (field: string, initial?: FilterInitialValue) => string | null;
}

/** The filter-map key currently backed by `field`, if one is mounted. */
function mountedKeyFor(field: string, filters: Filters): string | null {
  for (const key of Object.keys(filters ?? {})) {
    if ((filters[key]?.field ?? baseFieldName(key)) === field) return key;
  }
  return null;
}

/**
 * Apply a suggestion to live filter state. Mounted filters are updated through
 * change_filters (options values union in; number ranges merge with the
 * current bounds); unmounted fields are instantiated via add_filter with the
 * parsed value as the seed. Returns the affected filter key, or null when the
 * action needed add_filter and it isn't wired / declined.
 */
export function ApplyFilterSuggestion(
  suggestion: FilterSuggestion,
  { filters, change_filters, add_filter }: ApplySuggestionContext,
): string | null {
  const action = suggestion.action;
  const key = mountedKeyFor(action.field, filters);

  switch (action.type) {
    case "options-value": {
      if (key) {
        const current = (filters[key].value as string[]) ?? [];
        if (!current.includes(action.value)) {
          change_filters(key, "value", [...current, action.value]);
        }
        return key;
      }
      return add_filter?.(action.field, [action.value]) ?? null;
    }

    case "boolean-value": {
      if (key) {
        change_filters(key, "value", action.value);
        return key;
      }
      return add_filter?.(action.field, action.value) ?? null;
    }

    case "date-preset": {
      if (key) {
        change_filters(key, "value", { preset: action.value, from: "", to: "" });
        return key;
      }
      return add_filter?.(action.field, action.value) ?? null;
    }

    case "string-value": {
      if (key) {
        change_filters(key, "value", action.value);
        return key;
      }
      return add_filter?.(action.field, action.value) ?? null;
    }

    case "number-range": {
      if (key) {
        const current = filters[key].value as NumberRange;
        change_filters(key, "value", {
          min: action.min ?? current.min,
          max: action.max ?? current.max,
        });
        return key;
      }
      const seed: Partial<NumberRange> = {};
      if (action.min !== undefined) seed.min = action.min;
      if (action.max !== undefined) seed.max = action.max;
      return add_filter?.(action.field, seed) ?? null;
    }

    case "add-field":
      return key ?? add_filter?.(action.field) ?? null;
  }
}
