import dayjs from "dayjs";
import { Plus } from "lucide-react";

import { formatNumberRange } from "@bcl32/data-utils/numbers";
import type { AdapterResolver } from "@bcl32/utils/NumberAdapter";
import { adapterOf } from "./adapterOf";
import type { FilterCatalogEntry } from "./types";

// What the Add filter dropdown (AddFilterPicker) and the Add filter dialog
// (AddFilterDialog) share: the trigger button, and how one catalog entry reads
// in a list of addable attributes (its section, its span, a preview of its
// data), so a row says the same thing in both. Internal to the package: not
// re-exported.

interface AddFilterTriggerProps {
  label: string;
  /** `default` matches the table-toolbar chips; `large` a page-level bar. */
  size: "default" | "large";
  /** Whether the dropdown or dialog it opens is showing. */
  open: boolean;
  onClick: () => void;
}

/** The dashed "+ Add filter" pill. */
export function AddFilterTrigger({ label, size, open, onClick }: AddFilterTriggerProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed font-medium transition-colors ${
        size === "large" ? "px-4 py-2 text-base" : "px-2.5 py-1 text-xs"
      } ${
        open
          ? "border-primary text-primary"
          : "border-border text-muted-foreground hover:border-primary hover:text-primary"
      }`}
    >
      <Plus size={size === "large" ? 17 : 13} />
      {label}
    </button>
  );
}

/** Compact span for a datetime attribute: "Mar 4 '25 – Aug 2 '26". */
const DATE_FORMAT = "MMM D 'YY";

/** Section order and headings when one picker offers several kinds. */
const KIND_ORDER = ["number", "date", "datetime", "string", "boolean", "options"] as const;
export const KIND_LABEL: Record<string, string> = {
  number: "Numeric",
  // A calendar day (due, purchased) and an instant (created, updated) are
  // different controls, so they are different sections.
  date: "Date",
  datetime: "Date & time",
  string: "Text",
  boolean: "Flags",
  options: "Options",
};

export function kindOrder(type: string): number {
  const at = (KIND_ORDER as readonly string[]).indexOf(type);
  return at === -1 ? KIND_ORDER.length : at;
}


/** The live data span shown on the right of a picker row. */
export function formatRange(entry: FilterCatalogEntry, adapterFor: AdapterResolver): string {
  // A boolean's value list is a fixed pair, so the row just says what control
  // it will add rather than pretending to summarise the data.
  if (entry.type === "boolean") return "yes / no";
  if (entry.type === "string" || entry.type === "options") {
    // Textareas have no grouped stats, so there's no count to show — the row
    // still adds a perfectly good contains-search. An options column with no
    // grouped stats is array-valued (tags), where the declared vocabulary
    // stands in; if even that is absent, name the control instead of lying
    // about a range.
    if (typeof entry.distinct !== "number") {
      return entry.type === "options" ? "options" : "text";
    }
    return `${entry.distinct} value${entry.distinct === 1 ? "" : "s"}`;
  }
  if (entry.type === "date") {
    // Days, formatted by dayjs, which reads `YYYY-MM-DD` as a local day.
    if (!entry.earliest || !entry.latest) return "no dates yet";
    return `${dayjs(entry.earliest).format(DATE_FORMAT)} – ${dayjs(entry.latest).format(DATE_FORMAT)}`;
  }
  if (entry.type === "datetime") {
    if (!entry.earliest || !entry.latest) return "—";
    return `${dayjs(entry.earliest).format(DATE_FORMAT)} – ${dayjs(entry.latest).format(DATE_FORMAT)}`;
  }
  if (typeof entry.min !== "number" || typeof entry.max !== "number") return "—";
  return formatNumberRange(entry.min, entry.max, entry.attr, {
    compact: true,
    adapter: adapterOf(adapterFor, entry.attr),
    unit: true,
  });
}

/**
 * Bin counts as a 12px strip of bars — enough to tell "clustered near zero"
 * from "evenly spread" at a glance, which is what decides whether a range
 * filter is worth adding. Heights are square-rooted so one dominant bin
 * doesn't flatten every other bar to nothing.
 */
export function Sparkline({ values }: { values: number[] }): JSX.Element {
  // Log scale, not linear or sqrt: these distributions are heavily skewed (most
  // parts weigh very little, a few weigh a lot), and on a linear scale the one
  // dominant bin flattens every other bar into an unreadable line.
  const peak = Math.log1p(Math.max(...values, 1));
  return (
    <span className="flex h-4 items-end gap-[1px]" aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          className={`w-[3px] rounded-[1px] ${value > 0 ? "bg-primary/70" : "bg-primary/15"}`}
          style={{
            height: value > 0 ? `${Math.max(18, (Math.log1p(value) / peak) * 100)}%` : "12%",
          }}
        />
      ))}
    </span>
  );
}

/** Longest single value shown in a preview before it's clipped. */
const MAX_VALUE_CHARS = 16;

/** "makerworld · printables · thingiverse" — what's actually in the column. */
export function TopValues({
  values,
}: {
  values: { value: string; count: number }[];
}): JSX.Element {
  // Clip each value rather than the joined string: one long URL would
  // otherwise fill the row and hide the other values entirely, which is the
  // opposite of a preview.
  const preview = values
    .map((v) =>
      v.value.length > MAX_VALUE_CHARS
        ? `${v.value.slice(0, MAX_VALUE_CHARS - 1)}…`
        : v.value,
    )
    .join(" · ");

  return (
    <span
      className="truncate text-[10px] text-muted-foreground/80"
      title={values.map((v) => `${v.value} (${v.count})`).join("\n")}
    >
      {preview}
    </span>
  );
}
