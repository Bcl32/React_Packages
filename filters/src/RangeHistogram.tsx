import * as React from "react";

import { formatNumber, formatNumberRange } from "@bcl32/data-utils/numbers";
import { useNumberAdapter } from "@bcl32/utils/NumberAdapter";
import { adapterOf } from "./adapterOf";
import { axisTicks, binCounts, isSkewed, makeScale, snapValue, type ScaleKind } from "./histogramScale";
import type { ModelAttribute, NumberRange } from "./types";

export interface RangeHistogramProps {
  /** The column's values among the rows being counted. */
  values: number[];
  /** The column's whole span: a range equal to it filters nothing. */
  domain: NumberRange;
  /** The range chosen so far. */
  value: NumberRange;
  onChange: (range: NumberRange) => void;
  /** The filtered field, for number formatting and whole-number columns. */
  attr?: ModelAttribute;
  /** The field's title, for the handles' names. */
  label: string;
}

/** Bars across the plot. */
const BINS = 32;
/** A whole-number column no wider than this gets one bar per value. */
const ONE_EACH_SPAN = 40;
/** How near (px) a press must be to an edge of the selection to take hold of it. */
const GRAB = 8;
/** A press that moves less than this (px) is a click on a bar, not a drag. */
const CLICK_SLOP = 3;

interface Drag {
  /** An edge of the selection being moved, or a new range swept from where the press landed. */
  mode: "min" | "max" | "brush";
  /** Where the press landed, across the plot (0 to 1) and on screen. */
  from: number;
  startX: number;
  /** False until the pointer has travelled: a press that never does is a click. */
  moved: boolean;
}

/**
 * A number column's distribution, large, as the way to choose a range: drag
 * across the bars to select, drag either edge to adjust, click one bar for its
 * range. A skewed column opens on a log axis so its long tail is not one tall
 * bar and a flat line. Values land on round numbers (histogramScale's
 * `snapValue`), and an edge dragged to the end of the plot means no limit on
 * that side.
 *
 * Presentational: it reads `value` and reports through `onChange`. Internal to
 * the package (the Add filter dialog draws it): not re-exported.
 */
export function RangeHistogram({ values, domain, value, onChange, attr, label }: RangeHistogramProps): JSX.Element | null {
  const adapterFor = useNumberAdapter();
  const adapter = adapterOf(adapterFor, attr);
  const plotRef = React.useRef<HTMLDivElement>(null);
  const [drag, setDrag] = React.useState<Drag | null>(null);
  const [hover, setHover] = React.useState<number | null>(null);

  const sorted = React.useMemo(
    () => values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b),
    [values],
  );
  const span = domain.max - domain.min;
  const integer = attr?.integer === true;
  // One bar per whole number: the plot's domain is half a unit wider each way,
  // so each bar is centred on its value.
  const oneEach = integer && span <= ONE_EACH_SPAN;
  const pad = oneEach ? 0.5 : 0;
  const bins = oneEach ? span + 1 : BINS;

  const [kindChoice, setKindChoice] = React.useState<ScaleKind | null>(null);
  const kind: ScaleKind = oneEach ? "linear" : (kindChoice ?? (isSkewed(sorted, domain) ? "log" : "linear"));
  const scale = React.useMemo(
    () => makeScale(kind, { min: domain.min - pad, max: domain.max + pad }),
    [kind, domain.min, domain.max, pad],
  );
  const counts = React.useMemo(() => binCounts(sorted, scale, bins), [sorted, scale, bins]);

  if (!(span > 0) || sorted.length === 0) return null;

  const peak = Math.max(...counts, 1);
  const full = value.min <= domain.min && value.max >= domain.max;
  const fromAt = scale.toUnit(value.min - pad);
  const toAt = scale.toUnit(value.max + pad);

  /** The value a place across the plot stands for, on a round number. */
  const valueAt = (unit: number, shift = 0): number => {
    if (oneEach) return Math.min(domain.max, Math.max(domain.min, Math.round(scale.fromUnit(unit) + shift)));
    return snapValue(scale.fromUnit(unit), scale, domain, { bins, integer });
  };
  /** The range one bar stands for. */
  const binRange = (index: number): NumberRange => {
    if (oneEach) return { min: domain.min + index, max: domain.min + index };
    return { min: valueAt(index / bins), max: valueAt((index + 1) / bins) };
  };
  const unitOf = (clientX: number): number => {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box || !(box.width > 0)) return 0;
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  };
  const binOf = (unit: number) => Math.min(bins - 1, Math.floor(unit * bins));
  const ordered = (a: number, b: number): NumberRange => (a <= b ? { min: a, max: b } : { min: b, max: a });

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const unit = unitOf(e.clientX);
    const width = plotRef.current?.getBoundingClientRect().width ?? 0;
    const nearFrom = Math.abs(unit - fromAt) * width <= GRAB;
    const nearTo = Math.abs(unit - toAt) * width <= GRAB;
    plotRef.current?.setPointerCapture?.(e.pointerId);
    // Edges only take hold once a range is set: on the full span they sit at
    // the plot's ends, where a press should start a new range instead.
    const mode: Drag["mode"] =
      full || !(nearFrom || nearTo)
        ? "brush"
        : nearFrom && nearTo
          ? unit < (fromAt + toAt) / 2
            ? "min"
            : "max"
          : nearFrom
            ? "min"
            : "max";
    setDrag({ mode, from: unit, startX: e.clientX, moved: false });
    e.preventDefault();
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const unit = unitOf(e.clientX);
    // Kept current through a drag too, so the readout is right the moment it ends.
    setHover(binOf(unit));
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.startX) < CLICK_SLOP) return;
    if (!drag.moved) setDrag({ ...drag, moved: true });
    if (drag.mode === "min") {
      onChange(ordered(valueAt(unit, pad), value.max));
    } else if (drag.mode === "max") {
      onChange(ordered(value.min, valueAt(unit, -pad)));
    } else {
      const [lo, hi] = drag.from <= unit ? [drag.from, unit] : [unit, drag.from];
      onChange(ordered(valueAt(lo), valueAt(hi)));
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    plotRef.current?.releasePointerCapture?.(e.pointerId);
    if (drag && !drag.moved) {
      // A click, wherever it landed (a narrow selection is mostly edge): that
      // bar's range, or back to the whole span when it is already the selection.
      const range = binRange(binOf(drag.from));
      onChange(range.min === value.min && range.max === value.max ? { ...domain } : range);
    }
    setDrag(null);
  }

  /** Arrow keys on a handle: one bar at a time; Home and End to the plot's ends. */
  function onHandleKey(bound: "min" | "max", e: React.KeyboardEvent<HTMLDivElement>) {
    const at = bound === "min" ? fromAt : toAt;
    const shift = bound === "min" ? pad : -pad;
    let next: number;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = valueAt(at - 1 / bins, shift);
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") next = valueAt(at + 1 / bins, shift);
    else if (e.key === "Home") next = domain.min;
    else if (e.key === "End") next = domain.max;
    else return;
    e.preventDefault();
    onChange(bound === "min" ? ordered(next, value.max) : ordered(value.min, next));
  }

  const short = (n: number) => formatNumber(n, attr, { adapter, compact: true });
  const rangeText = (range: NumberRange) => formatNumberRange(range.min, range.max, attr, { adapter, compact: true, unit: true });

  const ticks = oneEach
    ? Array.from({ length: span + 1 }, (_, i) => domain.min + i).filter(
        (_, i) => i % Math.ceil((span + 1) / 12) === 0,
      )
    : axisTicks(scale, domain);

  const hovered = hover !== null && !drag ? binRange(hover) : null;
  const readout = hovered
    ? `${rangeText(hovered)}: ${counts[hover as number]} ${counts[hover as number] === 1 ? "row" : "rows"}`
    : full
      ? "Drag across the bars to choose a range, or click one bar."
      : `${rangeText(value)} selected. Drag an edge to adjust.`;

  const handle = (bound: "min" | "max", at: number) => (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`${label} range ${bound === "min" ? "start" : "end"}`}
      aria-orientation="horizontal"
      aria-valuemin={domain.min}
      aria-valuemax={domain.max}
      aria-valuenow={value[bound]}
      aria-valuetext={formatNumber(value[bound], attr, { adapter, unit: true })}
      onKeyDown={(e) => onHandleKey(bound, e)}
      className={`group absolute inset-y-0 z-10 -ml-[5px] flex w-[10px] cursor-col-resize items-center justify-center outline-none ${
        full ? "opacity-0 focus-visible:opacity-100" : ""
      }`}
      style={{ left: `${at * 100}%` }}
    >
      {/* The edge itself, and a grip on it that reads as something to take hold of. */}
      <span className="absolute inset-y-0 w-px bg-foreground/60" />
      <span className="relative h-7 w-[9px] rounded-full border-2 border-primary bg-background shadow-sm group-focus-visible:ring-2 group-focus-visible:ring-ring" />
    </div>
  );

  return (
    <div className="select-none" data-range-histogram>
      <div className="mb-1.5 flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground" aria-live="off">
          {readout}
        </p>
        {!full && (
          <button
            type="button"
            onClick={() => onChange({ ...domain })}
            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            Clear range
          </button>
        )}
        {!oneEach && (
          <span className="flex shrink-0 overflow-hidden rounded-md border text-[11px]" role="group" aria-label="Axis scale">
            {(["log", "linear"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={kind === option}
                onClick={() => setKindChoice(option)}
                className={`px-2 py-0.5 transition-colors ${
                  kind === option ? "bg-primary/15 font-semibold text-primary" : "text-muted-foreground hover:bg-accent"
                }`}
                title={
                  option === "log"
                    ? "Stretch the low end, for a column with a long tail"
                    : "Even spacing from the lowest value to the highest"
                }
              >
                {option === "log" ? "Log" : "Linear"}
              </button>
            ))}
          </span>
        )}
      </div>

      <div
        ref={plotRef}
        className={`relative h-36 touch-none rounded-sm border-b border-border ${drag ? "cursor-col-resize" : "cursor-crosshair"}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => setHover(null)}
      >
        {/* The kept range, behind the bars. */}
        {!full && (
          <div
            className="pointer-events-none absolute inset-y-0 bg-primary/10"
            style={{ left: `${fromAt * 100}%`, width: `${Math.max(0, toAt - fromAt) * 100}%` }}
          />
        )}
        {counts.map((count, index) => {
          const left = index / bins;
          const right = (index + 1) / bins;
          // Any overlap counts as kept, as on the small strip: a bar straddling
          // an edge is partly included.
          const kept =
            full ||
            (right > fromAt + 1e-9 && left < toAt - 1e-9) ||
            (toAt - fromAt < 1e-9 && binOf(fromAt) === index);
          return (
            <div
              key={index}
              data-bar={index}
              data-kept={kept}
              className={`pointer-events-none absolute bottom-0 rounded-t-[2px] transition-colors ${
                kept ? "bg-primary" : "bg-muted-foreground/25"
              } ${hover === index && !drag ? "opacity-70" : ""}`}
              style={{
                left: `calc(${left * 100}% + 1px)`,
                width: `calc(${(right - left) * 100}% - 2px)`,
                height: count > 0 ? `${Math.max(3, (count / peak) * 100)}%` : 0,
              }}
            />
          );
        })}
        {handle("min", fromAt)}
        {handle("max", toAt)}
      </div>

      <div className="relative mt-1 h-4 text-[10px] tabular-nums text-muted-foreground">
        {ticks.map((tick, index) => {
          const at = scale.toUnit(tick);
          const edge = !oneEach && (index === 0 || index === ticks.length - 1);
          return (
            <span
              key={tick}
              className="absolute top-0 whitespace-nowrap"
              style={
                edge
                  ? index === 0
                    ? { left: 0 }
                    : { right: 0 }
                  : { left: `${at * 100}%`, transform: "translateX(-50%)" }
              }
            >
              {short(tick)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
