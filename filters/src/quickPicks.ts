import { extractRowValues, predicateFor, type Row } from "./predicates";
import { sameRange } from "./numberRange";
import type { FilterValue, NumberRange } from "./types";

/**
 * One-click values for a filter, taken from the rows: the common values of a
 * text or options column, or a few ranges that split a number column into
 * roughly equal shares. The Add filter dialog offers them beside the real
 * control, because the control alone is a poor way into skewed data (a slider
 * over 0.09 g to 1.15 kg where most parts weigh under 20 g) and into a text
 * box that does not say what the column holds.
 *
 * Pure and React-free. Internal to the package: not re-exported.
 */
export interface QuickPick {
  /** Unique within one filter's picks. */
  id: string;
  label: string;
  /** Rows the pick alone would leave, of the rows handed in. */
  count: number;
  /** Whether `filter` is already set to this pick. */
  isOn(filter: FilterValue): boolean;
  /** What choosing it writes; choosing a pick that is on takes it off. */
  apply(filter: FilterValue): Partial<Pick<FilterValue, "value" | "rule">>;
}

export interface QuickPickOptions {
  /** Prints a number of this filter's column, unit included ("25 g"). */
  formatNumber?: (value: number) => string;
  /** Prints a span of it with the unit once ("5 – 25 g"); defaults to "5 g to 25 g". */
  formatRange?: (min: number, max: number) => string;
  /** Most picks returned (default 8; number ranges are at most 4). */
  max?: number;
}

const DEFAULT_MAX = 8;
/** A text value longer than this is prose, not a category worth a chip. */
const MAX_VALUE_CHARS = 40;
/** Fewer values than this and a quantile says nothing. */
const MIN_NUMBERS = 8;

export function quickPicksFor(
  filter: FilterValue,
  column: string,
  rows: Row[],
  options: QuickPickOptions = {},
): QuickPick[] {
  const max = options.max ?? DEFAULT_MAX;
  switch (filter.type) {
    case "number":
      return numberPicks(filter, column, rows, options);
    case "string":
      return stringPicks(filter, column, rows, max);
    case "options":
      return optionPicks(filter, column, rows, max);
    default:
      // A boolean is already two buttons, a date has its presets, and a
      // datetime its shortcuts.
      return [];
  }
}

/** Rows a filter set to `value` would leave. */
function countWith(filter: FilterValue, column: string, rows: Row[], patch: Partial<FilterValue>): number {
  const probe = { ...filter, ...patch };
  const test = predicateFor(probe)?.rowTest(probe, column);
  return test ? rows.filter(test).length : rows.length;
}

/** The nearest of 1, 2, 2.5, 5 or 10 times a power of ten: a boundary someone would pick. */
export function niceNumber(value: number): number {
  if (!Number.isFinite(value) || value === 0) return 0;
  const sign = value < 0 ? -1 : 1;
  const size = Math.abs(value);
  const magnitude = 10 ** Math.floor(Math.log10(size));
  let best = magnitude;
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (Math.abs(step * magnitude - size) < Math.abs(best - size)) best = step * magnitude;
  }
  // 2.5 × 10^-1 is 0.25000000000000006 in binary64.
  return sign * Number(best.toPrecision(12));
}

/** Every number in a column, in row order; blanks and unreadable cells skipped. */
export function columnNumbers(rows: Row[], column: string): number[] {
  const values: number[] = [];
  for (const row of rows) {
    const raw = row?.[column];
    for (const cell of Array.isArray(raw) ? raw : [raw]) {
      if (cell == null || cell === "") continue;
      const n = typeof cell === "number" ? cell : Number(cell);
      if (Number.isFinite(n)) values.push(n);
    }
  }
  return values;
}

function numberPicks(
  filter: FilterValue,
  column: string,
  rows: Row[],
  options: QuickPickOptions,
): QuickPick[] {
  const format = options.formatNumber ?? String;
  const formatRange = options.formatRange ?? ((min: number, max: number) => `${format(min)} to ${format(max)}`);
  const domain = filter.filter_empty as NumberRange | undefined;
  if (!domain || typeof domain.min !== "number" || typeof domain.max !== "number") return [];
  if (!(domain.max > domain.min)) return [];

  const values = columnNumbers(rows, column);
  if (values.length < MIN_NUMBERS) return [];
  values.sort((a, b) => a - b);

  // Quartiles, moved to round numbers, kept only where they still cut the domain.
  const whole = filter.attr?.integer === true;
  const cuts: number[] = [];
  for (const q of [0.25, 0.5, 0.75]) {
    let cut = niceNumber(values[Math.floor(q * (values.length - 1))]);
    if (whole) cut = Math.round(cut);
    if (cut > domain.min && cut < domain.max && !cuts.includes(cut)) cuts.push(cut);
  }
  if (cuts.length === 0) return [];
  cuts.sort((a, b) => a - b);

  const edges = [domain.min, ...cuts, domain.max];
  const picks: QuickPick[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const range: NumberRange = { min: edges[i], max: edges[i + 1] };
    const label =
      i === 0
        ? `up to ${format(range.max)}`
        : i === edges.length - 2
          ? `${format(range.min)} and over`
          : formatRange(range.min, range.max);
    picks.push({
      id: `${range.min}:${range.max}`,
      label,
      count: countWith(filter, column, rows, { value: range }),
      isOn: (f) => sameRange(f.value as NumberRange, range),
      apply: (f) =>
        sameRange(f.value as NumberRange, range)
          ? { value: { ...(f.filter_empty as NumberRange) } }
          : { value: { ...range } },
    });
  }
  return picks;
}

function stringPicks(filter: FilterValue, column: string, rows: Row[], max: number): QuickPick[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const cell = row?.[column];
    if (typeof cell !== "string" || cell === "" || cell.length > MAX_VALUE_CHARS) continue;
    counts.set(cell, (counts.get(cell) ?? 0) + 1);
  }
  // A column where nothing repeats (names, hashes) has no common values.
  const common = [...counts.entries()].filter(([, count]) => count > 1);
  common.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const isOn = (f: FilterValue, value: string) =>
    f.rule === "equals" && typeof f.value === "string" && f.value.toLowerCase() === value.toLowerCase();

  return common.slice(0, max).map(([value]) => ({
    id: value,
    label: value,
    // Through the predicate, which compares without case: "PLA" also counts "pla".
    count: countWith(filter, column, rows, { value, rule: "equals" }),
    isOn: (f) => isOn(f, value),
    apply: (f) => (isOn(f, value) ? { value: "" } : { value, rule: "equals" }),
  }));
}

function optionPicks(filter: FilterValue, column: string, rows: Row[], max: number): QuickPick[] {
  // Swatch presets match on an id beside the colour, and the grid already
  // shows every one of them.
  if (filter.colour_presets) return [];

  const valueKey = filter.value_key ?? "value";
  const counts = new Map<string, number>();
  for (const row of rows) {
    // A set, so a row listing a tag twice still counts once.
    for (const token of new Set(extractRowValues(row?.[column], filter.cell_shape, valueKey))) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  const labels = new Map((filter.options ?? []).map((o) => [String(o.value), o.label]));
  const ranked = [...counts.entries()]
    // A value with no declared option cannot be selected in the control either.
    .filter(([token]) => labels.size === 0 || labels.has(token))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  const selected = (f: FilterValue) => (Array.isArray(f.value) ? (f.value as unknown[]).map(String) : []);

  return ranked.slice(0, max).map(([token, count]) => ({
    id: token,
    label: labels.get(token) ?? token,
    count,
    isOn: (f) => selected(f).includes(token),
    apply: (f) => {
      const now = selected(f);
      if (now.includes(token)) return { value: now.filter((v) => v !== token) };
      // A single-choice filter holds one value at a time.
      return { value: f.selection === "single" ? [token] : [...now, token] };
    },
  }));
}
