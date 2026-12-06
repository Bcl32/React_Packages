import * as React from "react";
import { ArrowLeft, ChevronDown, ChevronRight, Search } from "lucide-react";

import { formatNumber, formatNumberRange } from "@bcl32/data-utils/numbers";
import { Button } from "@bcl32/utils/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@bcl32/utils/Dialog";
import { Input } from "@bcl32/utils/Input";
import { useNumberAdapter } from "@bcl32/utils/NumberAdapter";
import { adapterOf } from "./adapterOf";
import { AddFilterTrigger, KIND_LABEL, Sparkline, TopValues, formatRange, kindOrder } from "./addFilterParts";
import { ApplyFilters } from "./ApplyFilters";
import { makeInstanceKey } from "./BuildFilterCatalog";
import { CreateFilter } from "./CreateFilter";
import { FilterElement } from "./FilterElement";
import { FilterProvider } from "./FilterProvider";
import { chipLabel } from "./filterText";
import { GetActiveFilters } from "./GetActiveFilters";
import { predicateFor, type Row } from "./predicates";
import { columnNumbers, quickPicksFor, type QuickPick } from "./quickPicks";
import { RangeHistogram } from "./RangeHistogram";
import type {
  DatasetStats,
  FilterCatalogEntry,
  FilterInitialValue,
  FilterOptionIcon,
  FilterOptionSize,
  FilterValue,
  Filters,
  NumberRange,
} from "./types";

/**
 * How a page organises the dialog's list: by topic, in the page's own words,
 * instead of by kind of filter.
 */
export interface AddFilterGroups {
  /** The list's sections, top to bottom, each with its fields in order. A field in none goes under "Other". */
  sections: { title: string; fields: string[] }[];
  /**
   * Fields few people filter on (hashes, identifiers, byte sizes): kept behind
   * a fold at the foot of the list and off the opening board. Search still
   * finds them.
   */
  tucked?: string[];
}

export interface AddFilterDialogProps {
  catalog: FilterCatalogEntry[];
  /** The page's filters: a new one takes its key from them, and the count is taken under them. */
  filters: Filters;
  /** Stats over the full dataset (useEntityFilters' `datasetStats`): what a filter is built from. */
  datasetStats: DatasetStats;
  /**
   * The unfiltered rows. With them the dialog says how many rows a value
   * would leave and offers one-click values taken from the data; without
   * them it is the list and the control alone.
   */
  dataset?: unknown[] | null;
  /** Put the filter on the page with the value (and rule) set in the dialog. */
  onAdd: (field: string, value: FilterInitialValue, options: { rule?: string }) => void;
  label?: string;
  /** Optional controlled open state, as AddFilterPicker's. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Trigger size; see AddFilterPicker. */
  size?: "default" | "large";
  /** Fields to offer first on the opening board: the table's visible columns, in order. */
  preferredFields?: string[];
  /** Per-field toggle size and option marks, as the page's own cards draw them. */
  optionSizes?: Record<string, FilterOptionSize>;
  optionIcons?: Record<string, FilterOptionIcon>;
  /** Sections by topic and the fields to tuck away. Without it the list is grouped by kind. */
  groups?: AddFilterGroups;
}

/** The filter being set up: not on the page until Add. */
interface Draft {
  field: string;
  /** The key it will take on the page ("weight_g", or "weight_g#2" beside an existing one). */
  key: string;
  filter: FilterValue;
  /** One-click values for it; they depend on the column, not on the value set so far. */
  picks: QuickPick[];
  /** A number column's values among the rows the page shows: the large histogram's bars. */
  numbers?: number[];
}

/** A number column needs this many values before its distribution is worth drawing large. */
const HISTOGRAM_MIN_VALUES = 8;

/** Attributes on the opening board, and values offered under each. */
const BOARD_TILES = 6;
const BOARD_PICKS = 4;
/** The share of the page's rows a tile's values must reach between them. */
const BOARD_MIN_REACH = 0.3;

/** Options displays that already show every value as a button; the others hide them in a list. */
const SHOWS_ITS_OPTIONS = new Set(["toggle-buttons", "chip-toggle", "swatch-grid"]);

/**
 * "+ Add filter" as a dialog: every addable attribute in an organised,
 * searchable list on the left, and on the right the chosen one's real control
 * (the same component the page draws) over a filter that is not on the page
 * yet. Set a value, see how many rows it would leave, and Add puts the filter
 * on the page already set. AddFilterPicker is the small dropdown this
 * replaces where a page opts in (useDataTableFilterBar's `addFilterUi`).
 */
export function AddFilterDialog({
  catalog,
  filters,
  datasetStats,
  dataset,
  onAdd,
  label = "Add filter",
  open: openProp,
  onOpenChange,
  size = "default",
  preferredFields,
  optionSizes,
  optionIcons,
  groups,
}: AddFilterDialogProps): JSX.Element {
  const adapterFor = useNumberAdapter();
  const [selfOpen, setSelfOpen] = React.useState(false);
  const open = openProp ?? selfOpen;
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setSelfOpen(next);
    onOpenChange?.(next);
  };

  const [query, setQuery] = React.useState("");
  const [showUnavailable, setShowUnavailable] = React.useState(false);
  const [showTucked, setShowTucked] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  /** What the last "Add and keep open" put on the page. */
  const [notice, setNotice] = React.useState<string | null>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const controlRef = React.useRef<HTMLDivElement>(null);

  // A dialog opens clean: a half-set filter left behind by Esc is thrown away.
  React.useEffect(() => {
    if (open) return;
    setQuery("");
    setShowUnavailable(false);
    setShowTucked(false);
    setDraft(null);
    setNotice(null);
  }, [open]);

  // The rows the page shows now. Counts are taken among these, so a value
  // reads as what it would do to the page as it stands. Worked out only while
  // the dialog is open.
  const pageRows = React.useMemo<Row[] | null>(
    () => (open && Array.isArray(dataset) ? ApplyFilters(dataset, GetActiveFilters(filters)) : null),
    [open, dataset, filters],
  );
  const totalRows = Array.isArray(dataset) ? dataset.length : 0;

  // How a quick range prints: the column's own number format, short, unit once.
  const numberFormat = React.useCallback(
    (entry: FilterCatalogEntry) => {
      const opts = { adapter: adapterOf(adapterFor, entry.attr), compact: true, unit: true };
      return {
        formatNumber: (value: number) => formatNumber(value, entry.attr, opts),
        formatRange: (min: number, max: number) => formatNumberRange(min, max, entry.attr, opts),
      };
    },
    [adapterFor],
  );

  // The list. With `groups` it is the page's topics, each in the page's
  // order; without, the dropdown's order: by kind, and within a kind unused,
  // then on the page. Tucked fields and ones with nothing to filter on sit in
  // folds beneath.
  const listing = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = catalog.filter(
      (entry) => !q || entry.title.toLowerCase().includes(q) || entry.field.toLowerCase().includes(q),
    );
    const byTitle = (a: FilterCatalogEntry, b: FilterCatalogEntry) => a.title.localeCompare(b.title);
    const tuckedFields = new Set(groups?.tucked ?? []);
    const usable = matches.filter((e) => !e.disabled && !tuckedFields.has(e.field));

    const sections: { title: string; rows: FilterCatalogEntry[] }[] = [];
    if (groups) {
      const placed = new Set<string>();
      for (const section of groups.sections) {
        const rows: FilterCatalogEntry[] = [];
        for (const field of section.fields) {
          const row = usable.find((e) => e.field === field);
          if (!row || placed.has(field)) continue;
          placed.add(field);
          rows.push(row);
        }
        if (rows.length > 0) sections.push({ title: section.title, rows });
      }
      const rest = usable.filter((e) => !placed.has(e.field)).sort(byTitle);
      if (rest.length > 0) sections.push({ title: "Other", rows: rest });
    } else {
      const rank = (e: FilterCatalogEntry) => (e.usedCount > 0 ? 1 : 0);
      const ordered = [...usable].sort(
        (a, b) => kindOrder(a.type) - kindOrder(b.type) || rank(a) - rank(b) || byTitle(a, b),
      );
      for (const row of ordered) {
        const title = KIND_LABEL[row.type] ?? row.type;
        const last = sections[sections.length - 1];
        if (last?.title === title) last.rows.push(row);
        else sections.push({ title, rows: [row] });
      }
    }
    return {
      sections,
      tucked: matches.filter((e) => !e.disabled && tuckedFields.has(e.field)).sort(byTitle),
      unavailable: matches.filter((e) => e.disabled).sort(byTitle),
      searching: q !== "",
    };
  }, [catalog, query, groups]);
  const { sections, tucked, unavailable } = listing;
  // A search opens the fold: what it found there should not need a second click.
  const revealTucked = tucked.length > 0 && (showTucked || listing.searching);
  // What the arrow keys walk: the rows on screen, top to bottom.
  const available = React.useMemo(
    () => [...sections.flatMap((section) => section.rows), ...(revealTucked ? tucked : [])],
    [sections, tucked, revealTucked],
  );
  const revealUnavailable = showUnavailable || (available.length === 0 && unavailable.length > 0);

  // The opening board: a few unused attributes with values worth one click,
  // the table's own columns first.
  const board = React.useMemo(() => {
    if (!open || !pageRows) return [];
    const preferred = new Map((preferredFields ?? []).map((field, index) => [field, index]));
    const tuckedFields = new Set(groups?.tucked ?? []);
    const candidates = catalog
      .filter((entry) => !entry.disabled && entry.usedCount === 0 && !tuckedFields.has(entry.field))
      .map((entry, index) => ({ entry, rank: preferred.get(entry.field) ?? preferred.size + index }))
      .sort((a, b) => a.rank - b.rank);
    const tiles: { entry: FilterCatalogEntry; picks: QuickPick[] }[] = [];
    let numeric = 0;
    for (const { entry } of candidates) {
      // Any number column splits into ranges, so they would fill the board;
      // half of it is kept for columns with named values.
      if (entry.type === "number" && numeric >= BOARD_TILES / 2) continue;
      const built = CreateFilter(entry.attr, datasetStats);
      if (!built) continue;
      const picks = quickPicksFor(built, entry.field, pageRows, { max: BOARD_PICKS, ...numberFormat(entry) });
      // One value is no choice, and values that between them reach only a few
      // rows (the three part names that happen to repeat) are not common ones.
      if (picks.length < 2) continue;
      const reach = picks.reduce((sum, pick) => sum + pick.count, 0);
      if (reach < pageRows.length * BOARD_MIN_REACH) continue;
      tiles.push({ entry, picks });
      if (entry.type === "number") numeric++;
      if (tiles.length >= BOARD_TILES) break;
    }
    return tiles;
  }, [open, pageRows, catalog, datasetStats, preferredFields, numberFormat, groups]);

  function select(entry: FilterCatalogEntry, pick?: QuickPick) {
    if (entry.disabled) return;
    const built = CreateFilter(entry.attr, datasetStats);
    if (!built) return;
    setDraft({
      field: entry.field,
      key: makeInstanceKey(entry.field, filters),
      filter: pick ? { ...built, ...pick.apply(built) } : built,
      picks: pageRows ? quickPicksFor(built, entry.field, pageRows, numberFormat(entry)) : [],
      numbers: pageRows && built.type === "number" ? columnNumbers(pageRows, entry.field) : undefined,
    });
    setNotice(null);
  }

  // What the control writes to. Stable, so the provider's context is too.
  const changeDraft = React.useCallback((name: string, key: string, value: unknown) => {
    setDraft((prev) => (prev && prev.key === name ? { ...prev, filter: { ...prev.filter, [key]: value } } : prev));
  }, []);

  // A number column with enough values gets its distribution drawn large, as
  // the way to choose the range. The card beneath then keeps its slider and
  // boxes and drops its own small strip: it draws one only from `histogram`.
  const domain = draft?.filter.type === "number" ? (draft.filter.filter_empty as NumberRange | undefined) : undefined;
  const largeHistogram =
    !!draft?.numbers &&
    draft.numbers.length >= HISTOGRAM_MIN_VALUES &&
    typeof domain?.min === "number" &&
    typeof domain?.max === "number" &&
    domain.max > domain.min;
  const draftFilters = React.useMemo<Filters>(() => {
    if (!draft) return {};
    return { [draft.key]: largeHistogram ? { ...draft.filter, histogram: undefined } : draft.filter };
  }, [draft, largeHistogram]);

  const entry = draft ? catalog.find((e) => e.field === draft.field) : undefined;
  const active = draft ? !!predicateFor(draft.filter)?.isActive(draft.filter) : false;
  const leaves = React.useMemo(
    () => (draft && active && pageRows ? ApplyFilters(pageRows, { [draft.key]: draft.filter }).length : null),
    [draft, active, pageRows],
  );

  // Keep the chosen row in view while the arrow keys walk the list.
  React.useEffect(() => {
    if (!draft) return;
    const row = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-field]") ?? []).find(
      (el) => el.dataset.field === draft.field,
    );
    row?.scrollIntoView?.({ block: "nearest" });
  }, [draft?.field]);

  function add(keepOpen: boolean) {
    if (!draft) return;
    onAdd(draft.field, draft.filter.value as FilterInitialValue, { rule: draft.filter.rule });
    if (!keepOpen) {
      setOpen(false);
      return;
    }
    setNotice(`Added ${active ? chipLabel(draft.key, draft.filter, adapterFor) : (entry?.title ?? draft.field)}.`);
    setDraft(null);
    searchRef.current?.focus();
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (available.length === 0) return;
      e.preventDefault();
      const at = available.findIndex((a) => a.field === draft?.field);
      const next = e.key === "ArrowDown" ? Math.min(at + 1, available.length - 1) : Math.max(at - 1, 0);
      select(available[next]);
      return;
    }
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      add(false);
      return;
    }
    const chosen = draft && available.some((a) => a.field === draft.field);
    if (!chosen) {
      if (available.length > 0) select(available[0]);
      return;
    }
    // Into the control: its first text box, or failing that its first button
    // (a histogram bar comes before the boxes in a number card).
    const control = controlRef.current;
    (
      control?.querySelector<HTMLElement>("input:not([disabled])") ??
      control?.querySelector<HTMLElement>("button:not([disabled]), [tabindex]:not([tabindex='-1'])")
    )?.focus();
  }

  function renderRow(row: FilterCatalogEntry) {
    const chosen = draft?.field === row.field;
    return (
        <button
          key={row.field}
          type="button"
          data-field={row.field}
          disabled={row.disabled}
          aria-pressed={chosen}
          onClick={() => select(row)}
          title={row.disabled ? row.reason : undefined}
          className={`flex w-full flex-col gap-0.5 rounded-md px-2.5 py-1.5 text-left transition-colors ${
            chosen
              ? "bg-primary/10 ring-1 ring-inset ring-primary/40"
              : row.disabled
                ? "cursor-not-allowed text-muted-foreground/50"
                : "hover:bg-accent hover:text-accent-foreground"
          }`}
        >
          <span className="flex w-full items-center gap-2">
            <span className="truncate text-sm font-medium">{row.title}</span>
            {row.usedCount > 0 && (
              <span className="shrink-0 rounded bg-primary/15 px-1 py-0.5 text-[10px] font-semibold text-primary">
                {row.usedCount > 1 ? `on page ×${row.usedCount}` : "on page"}
              </span>
            )}
            <span className="ml-auto shrink-0 text-xs tabular-nums text-muted-foreground">
              {row.disabled ? (row.reason ?? "unavailable") : formatRange(row, adapterFor)}
            </span>
          </span>
          {!row.disabled && row.histogram && <Sparkline values={row.histogram} />}
          {!row.disabled && row.topValues && row.topValues.length > 0 && (
            <span className="flex min-w-0">
              <TopValues values={row.topValues} />
            </span>
          )}
        </button>
    );
  }

  function renderFold(count: string, shown: boolean, toggle: () => void, hint: string) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-expanded={shown}
        className="mt-1 flex w-full items-center gap-1 border-t px-2.5 pb-0.5 pt-2 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
        title={hint}
      >
        {shown ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        {count}
      </button>
    );
  }

  function renderPick(pick: QuickPick, on: boolean, onClick: () => void) {
    return (
      <button
        key={pick.id}
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors ${
          on
            ? "border-primary bg-primary/10 text-primary"
            : "border-border hover:border-primary hover:text-primary"
        }`}
      >
        <span className="truncate font-medium">{pick.label}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">{pick.count}</span>
      </button>
    );
  }

  // In the detail pane, values the control already shows as buttons are not
  // offered a second time.
  const detailPicks =
    draft && !(draft.filter.type === "options" && SHOWS_ITS_OPTIONS.has(draft.filter.display ?? "combobox"))
      ? draft.picks
      : [];

  return (
    <>
      <AddFilterTrigger label={label} size={size} open={open} onClick={() => setOpen(true)} />

      <Dialog open={open} onOpenChange={setOpen}>
        {/* No `overflow-hidden` here: the swatch picker is `position: fixed`, which inside
            this transformed box means "relative to the dialog", and a clip would cut it off.
            Each pane scrolls on its own instead. */}
        <DialogContent
          className="flex h-[min(680px,88vh)] w-[min(1040px,94vw)] max-w-none flex-col gap-0 p-0"
          onEscapeKeyDown={(e) => {
            // Esc inside the control belongs to the control first (it closes a
            // value list, or drops half-typed text); focus goes back to the
            // search box, and Esc from there closes the dialog.
            if (!controlRef.current?.contains(document.activeElement)) return;
            e.preventDefault();
            searchRef.current?.focus();
          }}
        >
          <header className="flex shrink-0 items-baseline gap-3 border-b px-4 py-3 pr-12">
            <DialogTitle className="text-base">{label}</DialogTitle>
            <span className="text-xs text-muted-foreground">
              {catalog.filter((e) => !e.disabled).length} attributes
            </span>
            <DialogDescription className="sr-only">
              Choose an attribute, set its value, then add it to the page.
            </DialogDescription>
          </header>

          <div className="flex min-h-0 flex-1">
            {/* The list. On a narrow screen it and the detail take turns. */}
            <aside
              className={`w-full shrink-0 flex-col border-r md:flex md:w-80 ${draft ? "hidden" : "flex"}`}
            >
              <div className="flex shrink-0 items-center gap-1.5 border-b px-3 py-2">
                <Search size={14} className="shrink-0 text-muted-foreground" />
                <Input
                  ref={searchRef}
                  variant="background"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKey}
                  placeholder="Search attributes..."
                  aria-label="Search attributes"
                  className="h-8 flex-1 text-sm"
                />
              </div>
              <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1.5">
                {available.length === 0 && tucked.length === 0 && unavailable.length === 0 && (
                  <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                    {catalog.length === 0 ? "No attributes available" : "No matches"}
                  </p>
                )}
                {sections.map((section) => (
                  <div key={section.title} role="group" aria-label={section.title}>
                    <p className="px-2.5 pb-0.5 pt-2.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {section.title}
                    </p>
                    {section.rows.map(renderRow)}
                  </div>
                ))}
                {tucked.length > 0 && (
                  <>
                    {renderFold(
                      `${tucked.length} rarely used`,
                      revealTucked,
                      () => setShowTucked((v) => !v),
                      "Identifiers, hashes and sizes: seldom worth a filter, here when one is",
                    )}
                    {revealTucked && tucked.map(renderRow)}
                  </>
                )}
                {unavailable.length > 0 && (
                  <>
                    {renderFold(
                      `${unavailable.length} unavailable`,
                      revealUnavailable,
                      () => setShowUnavailable((v) => !v),
                      "Attributes with no values in the current data",
                    )}
                    {revealUnavailable && unavailable.map(renderRow)}
                  </>
                )}
              </div>
              <p className="shrink-0 border-t px-3 py-1.5 text-[11px] text-muted-foreground">
                ↑ ↓ move · Enter edit · Ctrl+Enter add · Esc close
              </p>
            </aside>

            <section className={`min-w-0 flex-1 flex-col md:flex ${draft ? "flex" : "hidden"}`}>
              {draft && entry ? (
                <>
                  <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                    <div className="flex items-baseline gap-2">
                      <button
                        type="button"
                        onClick={() => setDraft(null)}
                        className="self-center rounded p-1 text-muted-foreground hover:bg-accent md:hidden"
                        aria-label="Back to the list"
                      >
                        <ArrowLeft size={16} />
                      </button>
                      <h3 className="text-lg font-semibold">{entry.title}</h3>
                      <span className="text-xs text-muted-foreground">
                        {KIND_LABEL[entry.type] ?? entry.type} · {formatRange(entry, adapterFor)}
                      </span>
                    </div>
                    {entry.usedCount > 0 && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Already on the page. Adding puts a second {entry.title} filter beside it.
                      </p>
                    )}

                    {/* `key` so a different attribute starts its control fresh. Esc and Enter
                        treat everything in here as "the control". */}
                    <div ref={controlRef} key={draft.key} className="mt-4">
                      {largeHistogram && domain && draft.numbers && (
                        <div className="mb-3 max-w-2xl">
                          <RangeHistogram
                            values={draft.numbers}
                            domain={domain}
                            value={draft.filter.value as NumberRange}
                            onChange={(range) => changeDraft(draft.key, "value", range)}
                            attr={entry.attr}
                            label={entry.title}
                          />
                        </div>
                      )}
                      {/* The page's own card, a size up: this is the control Add puts on the page.
                          The swatch grid stays at its own size, because its picker opens inside
                          this box and would be enlarged past the screen with it. */}
                      <div
                        className="max-w-md rounded-md border bg-card p-3"
                        style={draft.filter.display === "swatch-grid" ? undefined : { zoom: 1.2 }}
                      >
                        <FilterProvider filters={draftFilters} changeFilters={changeDraft} commitDelay={0}>
                          <FilterElement
                            filter_data={{ ...draftFilters[draft.key], name: draft.key }}
                            optionSize={optionSizes?.[draft.field] ?? draft.filter.optionSize}
                            optionIcon={optionIcons?.[draft.field]}
                          />
                        </FilterProvider>
                      </div>
                    </div>

                    {detailPicks.length > 0 && (
                      <div className="mt-5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {draft.filter.type === "number" ? "Quick ranges" : "Common values"}
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {detailPicks.map((pick) =>
                            renderPick(pick, pick.isOn(draft.filter), () => {
                              const patch = pick.apply(draft.filter);
                              setDraft((prev) => (prev ? { ...prev, filter: { ...prev.filter, ...patch } } : prev));
                            }),
                          )}
                        </div>
                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          Counts are among the {pageRows?.length ?? 0} rows the page shows now.
                        </p>
                      </div>
                    )}
                  </div>

                  <footer className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t px-5 py-3">
                    <p className="text-sm" aria-live="polite">
                      {leaves !== null ? (
                        <>
                          This would leave <strong className="tabular-nums">{leaves}</strong> of {totalRows} rows
                          {pageRows && pageRows.length !== totalRows ? ` (${pageRows.length} now)` : ""}.
                        </>
                      ) : (
                        <span className="text-muted-foreground">
                          No value set yet. Adding now puts the empty filter on the page.
                        </span>
                      )}
                    </p>
                    <span className="ml-auto flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => add(true)}>
                        Add and keep open
                      </Button>
                      <Button size="sm" onClick={() => add(false)}>
                        Add to page
                      </Button>
                    </span>
                  </footer>
                </>
              ) : (
                <>
                  <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                    {board.length > 0 ? (
                      <>
                        <h3 className="text-lg font-semibold">Start from a common choice</h3>
                        <p className="mt-1 max-w-prose text-xs text-muted-foreground">
                          One click sets that value and opens the attribute, where you can refine it. Or pick any
                          attribute on the left. Counts are among the {pageRows?.length ?? 0} rows the page shows now.
                        </p>
                        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
                          {board.map((tile) => (
                            <div key={tile.entry.field} className="rounded-md border p-3">
                              <button
                                type="button"
                                onClick={() => select(tile.entry)}
                                className="flex w-full items-center text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-primary"
                              >
                                <span className="truncate">{tile.entry.title}</span>
                                <span className="ml-auto shrink-0 pl-2 font-normal normal-case tracking-normal">
                                  open →
                                </span>
                              </button>
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {tile.picks.map((pick) => renderPick(pick, false, () => select(tile.entry, pick)))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Pick an attribute on the left to set up its filter here.
                      </p>
                    )}
                  </div>
                  <footer className="flex shrink-0 items-center gap-3 border-t px-5 py-3">
                    <p className="text-sm text-muted-foreground" aria-live="polite">
                      {notice ?? "Nothing chosen yet."}
                    </p>
                    <Button variant="outline" size="sm" className="ml-auto" onClick={() => setOpen(false)}>
                      Close
                    </Button>
                  </footer>
                </>
              )}
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
