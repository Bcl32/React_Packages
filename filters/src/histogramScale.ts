import { niceNumber } from "./quickPicks";
import type { NumberRange } from "./types";

/**
 * The arithmetic behind RangeHistogram: where a value sits across the plot on
 * a linear or a log axis, how many values fall in each bar, the round number a
 * dragged edge lands on, and where the axis labels go.
 *
 * Pure and React-free. Internal to the package: not re-exported.
 */
export type ScaleKind = "linear" | "log";

export interface Scale {
  kind: ScaleKind;
  /** A value's place across the plot, 0 (the domain's start) to 1 (its end). */
  toUnit(value: number): number;
  /** The value at a place across the plot. */
  fromUnit(unit: number): number;
}

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Floating-point residue off a computed number (0.30000000000000004 → 0.3). */
const tidy = (n: number) => Number(n.toPrecision(12));

/**
 * A log axis spreads a skewed column out: most parts weigh a few grams and a
 * few weigh a kilogram, and on a linear axis that is one tall bar and a flat
 * line. A domain that starts above zero gets a true log axis. One that starts
 * at or below zero has no logarithm, so it gets the log of the distance from
 * its start, in thousandths of the span: the same shape, defined everywhere.
 */
export function makeScale(kind: ScaleKind, domain: NumberRange): Scale {
  const { min, max } = domain;
  const span = max - min;
  if (kind === "linear" || !(span > 0)) {
    return {
      kind: "linear",
      toUnit: (value) => (span > 0 ? clamp01((value - min) / span) : 0),
      fromUnit: (unit) => min + clamp01(unit) * span,
    };
  }
  if (min > 0) {
    const low = Math.log(min);
    const range = Math.log(max) - low;
    return {
      kind,
      toUnit: (value) => clamp01((Math.log(Math.max(value, min)) - low) / range),
      fromUnit: (unit) => Math.exp(low + clamp01(unit) * range),
    };
  }
  const grain = span / 1000;
  const top = Math.log1p(span / grain);
  return {
    kind,
    toUnit: (value) => clamp01(Math.log1p(Math.max(0, value - min) / grain) / top),
    fromUnit: (unit) => min + grain * Math.expm1(clamp01(unit) * top),
  };
}

/** How many of `values` fall in each of `bins` equal slices of the plot. */
export function binCounts(values: number[], scale: Scale, bins: number): number[] {
  const counts = new Array<number>(bins).fill(0);
  for (const value of values) {
    counts[Math.min(bins - 1, Math.floor(scale.toUnit(value) * bins))]++;
  }
  return counts;
}

/**
 * Whether a log axis is the better opening view: half the values sit in the
 * first seventh of the span. `sorted` is ascending.
 */
export function isSkewed(sorted: number[], domain: NumberRange): boolean {
  const span = domain.max - domain.min;
  if (sorted.length < 2 || !(span > 0)) return false;
  return (sorted[Math.floor(sorted.length / 2)] - domain.min) / span < 0.15;
}

/**
 * The value a dragged edge lands on: rounded to a step about half a bar wide
 * where it is (so 4.37 g reads 4 g on a log axis and 1140 g reads 1150 g),
 * whole on an integer column, and exactly the domain's end within half a bar
 * of it, which is what lets a drag to the edge mean "no limit on this side".
 */
export function snapValue(
  value: number,
  scale: Scale,
  domain: NumberRange,
  options: { bins: number; integer?: boolean },
): number {
  const half = 0.5 / options.bins;
  const unit = scale.toUnit(value);
  if (unit <= half) return domain.min;
  if (unit >= 1 - half) return domain.max;
  const width = scale.fromUnit(unit + half) - scale.fromUnit(unit - half);
  let step = niceNumber(width / 2);
  if (options.integer) step = Math.max(1, Math.round(step));
  if (!(step > 0)) return value;
  const snapped = tidy(Math.round(value / step) * step);
  return Math.min(domain.max, Math.max(domain.min, snapped));
}

/** Closest two axis labels may sit, as a share of the plot's width. */
const TICK_GAP = 0.11;

/**
 * Values to label along the axis, ascending: the domain's two ends, and
 * between them round numbers (multiples of a round step on a linear axis;
 * powers of ten, then twos and fives, on a log one) far enough apart to read.
 */
export function axisTicks(scale: Scale, domain: NumberRange): number[] {
  const { min, max } = domain;
  const span = max - min;
  if (!(span > 0)) return [min];

  let candidates: number[] = [];
  if (scale.kind === "linear") {
    const step = niceNumber(span / 5);
    if (step > 0) {
      for (let tick = Math.ceil(min / step) * step; tick < max; tick += step) candidates.push(tidy(tick));
    }
  } else {
    // Powers of ten first, so they win a place over the twos and fives.
    const lowest = min > 0 ? min : span / 1000;
    const from = Math.floor(Math.log10(lowest));
    const to = Math.ceil(Math.log10(Math.max(Math.abs(max), lowest)));
    for (const lead of [1, 5, 2]) {
      for (let exponent = from; exponent <= to; exponent++) candidates.push(tidy(lead * 10 ** exponent));
    }
    if (min <= 0 && max > 0) candidates = candidates.filter((tick) => tick > 0);
  }

  const kept = [min, max];
  for (const tick of candidates) {
    if (!(tick > min && tick < max)) continue;
    const at = scale.toUnit(tick);
    if (kept.every((other) => Math.abs(scale.toUnit(other) - at) >= TICK_GAP)) kept.push(tick);
  }
  return kept.sort((a, b) => a - b);
}
