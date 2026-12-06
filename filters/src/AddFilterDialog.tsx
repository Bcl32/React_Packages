import * as React from "react";
import { ArrowLeft, Search, Star, X } from "lucide-react";

import { formatNumber, formatNumberRange } from "@bcl32/data-utils/numbers";
import { Button } from "@bcl32/utils/Button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@bcl32/utils/Dialog";
import { Input } from "@bcl32/utils/Input";
import { useNumberAdapter } from "@bcl32/utils/NumberAdapter";
import { adapterOf } from "./adapterOf";
import { AddFilterTrigger, KIND_LABEL, formatRange, kindOrder } from "./addFilterParts";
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
 * How a page organises the dialog: by topic, in the page's own words, instead
 * of by kind of filter.
 */
export interface AddFilterGroups {
  /** The dialog's tabs, left to right, each with its fields in order. A field in none goes under "Other". */
  sections: { title: string; fields: string[] }[];
  /**
   * Fields few people filter on (hashes, identifiers, byte sizes): kept on a
   * last "Rarely used" tab and off the opening board. Search still finds them.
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
   * them it is the tabs and the controls alone.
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
  /** Tabs by topic and the fields to tuck away. Without it the tabs are the kinds of filter. */
  groups?: AddFilterGroups;
  /**
   * Where the reader's own choice of what the Common tab holds is kept
   * (localStorage). Without it the choice lasts until the page is left.
   */
  commonFiltersStorageKey?: string;
}

/** A filter being set up: not on the page until Add. One per attribute while the dialog is open. */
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

/** One tab's page: a topic's attributes, and the ones with nothing to filter on. */
interface Topic {
  id: string;
  title: string;
  rows: FilterCatalogEntry[];
  missing: FilterCatalogEntry[];
}

/** The first tab, when there is one: one-click values for a few attributes. */
const COMMON = "common";
/** The last tab: the page's tucked fields. */
const TUCKED = "tucked";

/** One-click values under each control on a topic's page. */
const GALLERY_PICKS = 4;

/** A number column needs this many values before its distribution is worth drawing large. */
const HISTOGRAM_MIN_VALUES = 8;

/** Attributes on the opening board, and values offered under each. */
const BOARD_TILES = 6;
const BOARD_PICKS = 4;
/** The share of the page's rows a tile's values must reach between them. */
const BOARD_MIN_REACH = 0.3;

/** Options displays that already show every value as a button; the others hide them in a list. */
const SHOWS_ITS_OPTIONS = new Set(["toggle-buttons", "chip-toggle", "swatch-grid"]);

/** The reader's own Common tab, as stored: a list of fields, or nothing (the suggested ones). */
function readCommon(key: string | undefined): string[] | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return Array.isArray(stored) ? stored.filter((field): field is string => typeof field === "string") : null;
  } catch {
    return null;
  }
}

/**
 * "+ Add filter" as a dialog: a tab per topic, and on each tab's page the real
 * controls (the same components the page draws) for every attribute of that
 * topic, over filters that are not on the page yet.
 *
 * It opens on "Common", a board of values where one click adds a filter. The
 * board starts as a few suggested attributes and becomes the reader's own the
 * first time they star an attribute onto it or take one off. A topic's tab
 * shows all of its controls side by side; a control's title opens
 * that attribute on its own, large, with a histogram to drag across for a
 * number column. Typing in the search box shows the matching attributes from
 * every tab. Every value set, anywhere, is collected in the footer with the
 * number of rows they would leave between them, and Add puts them all on the
 * page.
 *
 * AddFilterPicker is the small dropdown this replaces where a page opts in
 * (useDataTableFilterBar's `addFilterUi`).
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
  commonFiltersStorageKey,
}: AddFilterDialogProps): JSX.Element {
  const adapterFor = useNumberAdapter();
  const uid = React.useId();
  const [selfOpen, setSelfOpen] = React.useState(false);
  const open = openProp ?? selfOpen;
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setSelfOpen(next);
    onOpenChange?.(next);
  };

  const [query, setQuery] = React.useState("");
  /** The tab chosen; none yet means the first. */
  const [tab, setTab] = React.useState<string | null>(null);
  /** The attribute opened on its own, over whatever tab or search it was opened from. */
  const [openField, setOpenField] = React.useState<string | null>(null);
  /** Every filter touched since the dialog opened, by field. One with a value set is "collected". */
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  /** The fields the reader chose for the Common tab, in their order; none chosen means the suggested ones. */
  const [common, setCommon] = React.useState<string[] | null>(() => readCommon(commonFiltersStorageKey));
  const searchRef = React.useRef<HTMLInputElement>(null);
  const tabsRef = React.useRef<HTMLDivElement>(null);
  const controlRef = React.useRef<HTMLDivElement>(null);

  // A dialog opens clean: half-set filters left behind by Esc are thrown away.
  React.useEffect(() => {
    if (open) return;
    setQuery("");
    setTab(null);
    setOpenField(null);
    setDrafts({});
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

  // The topics, one tab each. With `groups` they are the page's, each in the
  // page's order; without, the dropdown's order: by kind, and within a kind
  // unused, then on the page. Tucked fields make a last tab. An attribute
  // with nothing to filter on is named at the foot of its topic's page.
  const topics = React.useMemo<Topic[]>(() => {
    const byTitle = (a: FilterCatalogEntry, b: FilterCatalogEntry) => a.title.localeCompare(b.title);
    const tuckedFields = new Set(groups?.tucked ?? []);
    const main = catalog.filter((e) => !tuckedFields.has(e.field));
    const out: Topic[] = [];
    const put = (title: string, entry: FilterCatalogEntry) => {
      let topic = out.find((t) => t.title === title);
      if (!topic) out.push((topic = { id: `topic:${title}`, title, rows: [], missing: [] }));
      (entry.disabled ? topic.missing : topic.rows).push(entry);
    };
    if (groups) {
      const placed = new Set<string>();
      for (const section of groups.sections) {
        for (const field of section.fields) {
          const entry = main.find((e) => e.field === field);
          if (!entry || placed.has(field)) continue;
          placed.add(field);
          put(section.title, entry);
        }
      }
      for (const entry of main.filter((e) => !placed.has(e.field)).sort(byTitle)) put("Other", entry);
    } else {
      const rank = (e: FilterCatalogEntry) => (e.usedCount > 0 ? 1 : 0);
      const ordered = [...main].sort(
        (a, b) => kindOrder(a.type) - kindOrder(b.type) || rank(a) - rank(b) || byTitle(a, b),
      );
      for (const entry of ordered) put(KIND_LABEL[entry.type] ?? entry.type, entry);
    }
    const tucked = catalog.filter((e) => tuckedFields.has(e.field)).sort(byTitle);
    if (tucked.length > 0) {
      out.push({
        id: TUCKED,
        title: "Rarely used",
        rows: tucked.filter((e) => !e.disabled),
        missing: tucked.filter((e) => e.disabled),
      });
    }
    return out;
  }, [catalog, groups]);

  // What a search shows in place of a tab's page: the matches from every tab, in tab order.
  const wanted = query.trim().toLowerCase();
  const results = React.useMemo<Topic | null>(() => {
    if (!wanted) return null;
    const hit = (e: FilterCatalogEntry) =>
      e.title.toLowerCase().includes(wanted) || e.field.toLowerCase().includes(wanted);
    return {
      id: "search",
      title: "Matches",
      rows: topics.flatMap((t) => t.rows.filter(hit)),
      missing: topics.flatMap((t) => t.missing.filter(hit)),
    };
  }, [wanted, topics]);

  // The suggested board: a few unused attributes with values worth one click,
  // the table's own columns first.
  const suggested = React.useMemo(() => {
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

  // The board shown: the reader's own fields when they have chosen, exactly
  // as chosen (one already on the page stays, one with few values stays),
  // else the suggested ones.
  const board = React.useMemo(() => {
    if (!common) return suggested;
    if (!open || !pageRows) return [];
    const tiles: { entry: FilterCatalogEntry; picks: QuickPick[] }[] = [];
    for (const field of common) {
      const entry = catalog.find((e) => e.field === field);
      const built = entry && !entry.disabled ? CreateFilter(entry.attr, datasetStats) : null;
      if (!entry || !built) continue;
      tiles.push({
        entry,
        picks: quickPicksFor(built, entry.field, pageRows, { max: BOARD_PICKS, ...numberFormat(entry) }),
      });
    }
    return tiles;
  }, [common, suggested, open, pageRows, catalog, datasetStats, numberFormat]);
  // The board can be kept only where it can be drawn: with the rows to count values in.
  const canKeep = pageRows !== null;
  const onCommon = (field: string) => (common ?? suggested.map((tile) => tile.entry.field)).includes(field);

  function saveCommon(next: string[] | null) {
    setCommon(next);
    if (!commonFiltersStorageKey || typeof window === "undefined") return;
    try {
      if (next) window.localStorage.setItem(commonFiltersStorageKey, JSON.stringify(next));
      else window.localStorage.removeItem(commonFiltersStorageKey);
    } catch {
      // Storage full or refused: the choice still holds until the page is left.
    }
  }
  /** Put an attribute on the Common tab, or take it off. The first change makes the suggested ones the reader's own. */
  function toggleCommon(field: string) {
    const base = common ?? suggested.map((tile) => tile.entry.field);
    saveCommon(base.includes(field) ? base.filter((f) => f !== field) : [...base, field]);
  }

  const tabs = React.useMemo(
    // Kept even when the reader has emptied it, so the way back to the suggested ones stays in reach.
    () => [...(board.length > 0 || (common && canKeep) ? [{ id: COMMON, title: "Common" }] : []), ...topics],
    [board, common, canKeep, topics],
  );
  const current = tabs.find((t) => t.id === tab)?.id ?? tabs[0]?.id;
  const currentTitle = tabs.find((t) => t.id === current)?.title ?? "";

  const entryOf = (field: string) => catalog.find((e) => e.field === field);

  // A fresh, empty filter for each attribute, with what the views draw beside
  // it: built the first time a page shows the attribute's control and kept
  // while the dialog is open. Only a filter that has been written to goes
  // into `drafts`.
  const blanks = React.useMemo(
    () => new Map<string, Draft | null>(),
    // A new cache whenever what a blank is built from changes, and each time the dialog opens.
    [open, pageRows, filters, datasetStats, numberFormat],
  );
  const blanksRef = React.useRef(blanks);
  blanksRef.current = blanks;
  const blankOf = React.useCallback(
    (entry: FilterCatalogEntry): Draft | null => {
      if (entry.disabled) return null;
      const kept = blanks.get(entry.field);
      if (kept !== undefined) return kept;
      const built = CreateFilter(entry.attr, datasetStats);
      const blank: Draft | null = built && {
        field: entry.field,
        key: makeInstanceKey(entry.field, filters),
        filter: built,
        picks: pageRows ? quickPicksFor(built, entry.field, pageRows, numberFormat(entry)) : [],
        numbers: pageRows && built.type === "number" ? columnNumbers(pageRows, entry.field) : undefined,
      };
      blanks.set(entry.field, blank);
      return blank;
    },
    [blanks, datasetStats, filters, pageRows, numberFormat],
  );
  /** An attribute's filter as it stands: what was set on it, else empty. */
  const draftOf = (entry: FilterCatalogEntry): Draft | null => drafts[entry.field] ?? blankOf(entry);

  const withPick = (draft: Draft, pick: QuickPick): Draft => ({
    ...draft,
    filter: { ...draft.filter, ...pick.apply(draft.filter) },
  });

  /** Set a one-click value on an attribute's filter (again takes it off). */
  function applyPick(entry: FilterCatalogEntry, pick: QuickPick) {
    const base = blankOf(entry);
    if (!base) return;
    setDrafts((prev) => ({ ...prev, [entry.field]: withPick(prev[entry.field] ?? base, pick) }));
  }

  function chooseTab(id: string) {
    setTab(id);
    setQuery("");
    setOpenField(null);
  }

  /** Show one attribute's control on its own, keeping whatever was already set on it. */
  function openAttribute(entry: FilterCatalogEntry) {
    if (blankOf(entry)) setOpenField(entry.field);
  }

  /** The same from the footer, which is not on any tab: under the attribute's own tab, so "back" leads to its topic. */
  function openUnderItsTab(entry: FilterCatalogEntry) {
    const home = topics.find((t) => t.rows.some((row) => row.field === entry.field));
    if (home) chooseTab(home.id);
    openAttribute(entry);
  }

  /** Back to an empty filter: out of the footer, and its control cleared. */
  function clearDraft(field: string) {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  // What the controls write to, by the key the filter will take on the page.
  // Stable, so the providers' context is too.
  const changeDraft = React.useCallback((name: string, key: string, value: unknown) => {
    setDrafts((prev) => {
      const draft =
        Object.values(prev).find((d) => d.key === name) ??
        Array.from(blanksRef.current.values()).find((d) => d?.key === name);
      return draft ? { ...prev, [draft.field]: { ...draft, filter: { ...draft.filter, [key]: value } } } : prev;
    });
  }, []);

  // The filters with a value set, in the order they were first touched: what Add puts on the page.
  const collected = React.useMemo(
    () => Object.values(drafts).filter((d) => !!predicateFor(d.filter)?.isActive(d.filter)),
    [drafts],
  );
  const leaves = React.useMemo(
    () =>
      collected.length > 0 && pageRows
        ? ApplyFilters(pageRows, Object.fromEntries(collected.map((d) => [d.key, d.filter]))).length
        : null,
    [collected, pageRows],
  );

  // One attribute on its own.
  const entry = openField ? entryOf(openField) : undefined;
  const draft = (entry && draftOf(entry)) || undefined;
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

  // A page of controls: the search's matches, else the chosen tab's topic.
  const page = draft ? undefined : (results ?? topics.find((t) => t.id === current));
  const pageFilters = React.useMemo<Filters>(() => {
    const out: Filters = {};
    for (const row of page?.rows ?? []) {
      const d = drafts[row.field] ?? blankOf(row);
      if (d) out[d.key] = d.filter;
    }
    return out;
  }, [page, drafts, blankOf]);

  // Keep the chosen tab in view where the strip scrolls sideways.
  React.useEffect(() => {
    if (!open || current === undefined) return;
    tabsRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.scrollIntoView?.({
      block: "nearest",
      inline: "nearest",
    });
  }, [open, current]);

  /** Put filters on the page and close. */
  function commit(list: Draft[]) {
    for (const d of list) onAdd(d.field, d.filter.value as FilterInitialValue, { rule: d.filter.rule });
    setOpen(false);
  }
  /** Everything collected; or, with nothing set, the open attribute's filter empty (as the dropdown adds it). */
  function add() {
    if (collected.length > 0) commit(collected);
    else if (draft) commit([draft]);
  }

  /**
   * A value on the opening board. With nothing collected, one click is the
   * whole job: the filter goes on the page and the dialog closes. Once
   * something is collected, or with Shift held, the value joins the
   * collection instead, so several can be added together.
   */
  function boardPick(tile: FilterCatalogEntry, pick: QuickPick, collect: boolean) {
    if (collected.length > 0 || collect) {
      applyPick(tile, pick);
      return;
    }
    const base = blankOf(tile);
    if (base) commit([withPick(base, pick)]);
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      add();
      return;
    }
    // Into the first control shown: its first text box, or failing that its first button.
    const control = controlRef.current;
    (
      control?.querySelector<HTMLElement>("input:not([disabled])") ??
      control?.querySelector<HTMLElement>("button:not([disabled]), [tabindex]:not([tabindex='-1'])")
    )?.focus();
  }

  // The tab strip's own keys: the arrows move along it, choosing as they go.
  function onTabKey(e: React.KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex((t) => t.id === current);
    let next: number;
    if (e.key === "ArrowRight") next = (at + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (at - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;
    e.preventDefault();
    chooseTab(tabs[next].id);
    tabsRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  }

  /** The star beside an attribute's title: whether it is on the Common tab. */
  function renderStar(row: FilterCatalogEntry) {
    if (!canKeep) return null;
    const on = onCommon(row.field);
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => toggleCommon(row.field)}
        aria-label={on ? `Take ${row.title} off Common` : `Put ${row.title} on Common`}
        title={on ? "On the Common tab: click to take it off" : "Put on the Common tab"}
        className={`shrink-0 self-center rounded p-0.5 transition-colors hover:bg-accent ${
          on ? "text-primary" : "text-muted-foreground/60 hover:text-foreground"
        }`}
      >
        <Star size={13} fill={on ? "currentColor" : "none"} />
      </button>
    );
  }

  function renderPick(pick: QuickPick, on: boolean, onClick: (e: React.MouseEvent) => void) {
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

  /** Values a control already shows as buttons are not offered a second time. */
  const picksBeside = (d: Draft): QuickPick[] =>
    d.filter.type === "options" && SHOWS_ITS_OPTIONS.has(d.filter.display ?? "combobox") ? [] : d.picks;

  const tabDomId = (id: string) => `${uid}-tab-${tabs.findIndex((t) => t.id === id)}`;
  const panelId = `${uid}-panel`;
  const rowsNow = pageRows && pageRows.length !== totalRows ? ` (${pageRows.length} now)` : "";
  // Where "back" from a single attribute leads.
  const backTitle = results ? "matches" : currentTitle;

  return (
    <>
      <AddFilterTrigger label={label} size={size} open={open} onClick={() => setOpen(true)} />

      <Dialog open={open} onOpenChange={setOpen}>
        {/* No `overflow-hidden` here: the swatch picker is `position: fixed`, which inside
            this transformed box means "relative to the dialog", and a clip would cut it off.
            The page under the tabs scrolls on its own instead. */}
        <DialogContent
          className="flex h-[min(720px,90vh)] w-[min(1080px,94vw)] max-w-none flex-col gap-0 p-0"
          onEscapeKeyDown={(e) => {
            // Esc inside a control belongs to the control first (it closes a
            // value list, or drops half-typed text); focus goes back to the
            // search box, and Esc from there closes the dialog.
            if (!controlRef.current?.contains(document.activeElement)) return;
            e.preventDefault();
            searchRef.current?.focus();
          }}
        >
          <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-2 pt-3 pr-12">
            <DialogTitle className="text-base">{label}</DialogTitle>
            <span className="text-xs text-muted-foreground">
              {catalog.filter((e) => !e.disabled).length} attributes
            </span>
            <DialogDescription className="sr-only">
              Choose a topic, set values on its attributes, then add them to the page.
            </DialogDescription>
            <div className="ml-auto flex w-full items-center gap-1.5 sm:w-64">
              <Search size={14} className="shrink-0 text-muted-foreground" />
              <Input
                ref={searchRef}
                variant="background"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpenField(null);
                }}
                onKeyDown={onSearchKey}
                placeholder="Search attributes..."
                aria-label="Search attributes"
                title="Enter goes into the first control · Ctrl+Enter adds · Esc closes"
                className="h-8 flex-1 text-sm"
              />
            </div>
          </header>

          {/* A tab per topic. On a narrow screen the strip scrolls sideways. */}
          <div
            ref={tabsRef}
            role="tablist"
            aria-label="Topics"
            onKeyDown={onTabKey}
            className="flex shrink-0 gap-0.5 overflow-x-auto border-b px-3"
          >
            {tabs.map((t) => {
              const selected = !results && t.id === current;
              const rows = "rows" in t ? (t as Topic).rows : [];
              const set = collected.filter((d) => rows.some((row) => row.field === d.field)).length;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={tabDomId(t.id)}
                  data-tab={t.id}
                  aria-selected={selected}
                  aria-controls={panelId}
                  tabIndex={t.id === current ? 0 : -1}
                  onClick={() => chooseTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2 text-sm font-medium transition-colors ${
                    selected
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.title}
                  {set > 0 && (
                    <span
                      title={`${set} set`}
                      className="rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground"
                    >
                      {set}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div
            id={panelId}
            role="tabpanel"
            aria-labelledby={results || current === undefined ? undefined : tabDomId(current)}
            aria-label={results ? "Matching attributes" : undefined}
            className="min-h-0 flex-1 overflow-y-auto px-5 py-4"
          >
            {draft && entry ? (
              <>
                <button
                  type="button"
                  onClick={() => setOpenField(null)}
                  className="-ml-1.5 inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <ArrowLeft size={14} />
                  Back to {backTitle}
                </button>
                <div className="mt-1 flex items-baseline gap-2">
                  <h3 className="text-lg font-semibold">{entry.title}</h3>
                  {renderStar(entry)}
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

                {picksBeside(draft).length > 0 && (
                  <div className="mt-5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {draft.filter.type === "number" ? "Quick ranges" : "Common values"}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {picksBeside(draft).map((pick) =>
                        renderPick(pick, pick.isOn(draft.filter), () => applyPick(entry, pick)),
                      )}
                    </div>
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      Counts are among the {pageRows?.length ?? 0} rows the page shows now.
                    </p>
                  </div>
                )}
              </>
            ) : page ? (
              <>
                {results && (
                  <h3 className="mb-3 text-sm font-semibold">
                    {page.rows.length === 0 && page.missing.length === 0
                      ? "No matches"
                      : `${page.rows.length} ${page.rows.length === 1 ? "match" : "matches"}`}
                  </h3>
                )}
                {page.rows.length > 0 && (
                  <div ref={controlRef} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <FilterProvider filters={pageFilters} changeFilters={changeDraft} commitDelay={0}>
                      {page.rows.map((row) => {
                        const d = draftOf(row);
                        if (!d) return null;
                        const set = collected.some((c) => c.field === row.field);
                        const picks = picksBeside(d).slice(0, GALLERY_PICKS);
                        return (
                          <div
                            key={row.field}
                            data-card={row.field}
                            className={`min-w-0 rounded-md border p-3 transition-colors ${
                              set ? "border-primary/50 bg-primary/5" : "bg-card"
                            }`}
                          >
                            <div className="mb-2 flex items-baseline gap-2">
                              {/* The title opens the attribute on its own, large. */}
                              <button
                                type="button"
                                onClick={() => openAttribute(row)}
                                title="Open on its own"
                                className="truncate text-sm font-semibold hover:text-primary hover:underline"
                              >
                                {row.title}
                              </button>
                              {renderStar(row)}
                              {row.usedCount > 0 && (
                                <span className="shrink-0 rounded bg-primary/15 px-1 py-0.5 text-[10px] font-semibold text-primary">
                                  {row.usedCount > 1 ? `on page ×${row.usedCount}` : "on page"}
                                </span>
                              )}
                              <span className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground">
                                {formatRange(row, adapterFor)}
                              </span>
                            </div>
                            <FilterElement
                              filter_data={{ ...d.filter, name: d.key }}
                              optionSize={optionSizes?.[row.field] ?? d.filter.optionSize}
                              optionIcon={optionIcons?.[row.field]}
                            />
                            {picks.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5">
                                {picks.map((pick) => renderPick(pick, pick.isOn(d.filter), () => applyPick(row, pick)))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </FilterProvider>
                  </div>
                )}
                {page.missing.length > 0 && (
                  <p className="mt-4 text-xs text-muted-foreground" data-missing>
                    Nothing to filter on in the current data:{" "}
                    {page.missing.map((row) => `${row.title} (${row.reason ?? "unavailable"})`).join(", ")}.
                  </p>
                )}
              </>
            ) : current === COMMON ? (
              <>
                <p className="max-w-prose text-xs text-muted-foreground">
                  {board.length === 0
                    ? "Nothing is kept here."
                    : collected.length > 0
                      ? "A click adds that value to the ones collected below."
                      : "One click adds that filter to the page. Shift-click to collect several and add them together."}{" "}
                  The star beside a filter on any tab keeps it here; × takes it off.
                  {board.length > 0 && <> Counts are among the {pageRows?.length ?? 0} rows the page shows now.</>}
                  {common && (
                    <>
                      {" "}
                      <button type="button" onClick={() => saveCommon(null)} className="font-medium text-primary hover:underline">
                        Back to the suggested ones
                      </button>
                    </>
                  )}
                </p>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {board.map((tile) => (
                    <div key={tile.entry.field} data-tile={tile.entry.field} className="rounded-md border p-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openAttribute(tile.entry)}
                          className="flex min-w-0 flex-1 items-center text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-primary"
                        >
                          <span className="truncate">{tile.entry.title}</span>
                          {tile.entry.usedCount > 0 && (
                            <span className="ml-1.5 shrink-0 rounded bg-primary/15 px-1 py-0.5 text-[10px] normal-case tracking-normal text-primary">
                              on page
                            </span>
                          )}
                          <span className="ml-auto shrink-0 pl-2 font-normal normal-case tracking-normal">open →</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleCommon(tile.entry.field)}
                          aria-label={`Take ${tile.entry.title} off Common`}
                          title="Take off the Common tab"
                          className="shrink-0 rounded p-0.5 text-muted-foreground/60 transition-colors hover:bg-accent hover:text-foreground"
                        >
                          <X size={13} />
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {tile.picks.length === 0 && (
                          <span className="text-xs text-muted-foreground">No values common enough to offer; open it to set one.</span>
                        )}
                        {tile.picks.map((pick) => {
                          const d = drafts[tile.entry.field];
                          return renderPick(pick, !!d && pick.isOn(d.filter), (e) =>
                            boardPick(tile.entry, pick, e.shiftKey),
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No attributes available</p>
            )}
          </div>

          {/* What Add would put on the page, whatever is showing. */}
          <footer className="shrink-0 border-t px-5 py-3">
            {collected.length > 0 && (
              <ul className="mb-2 flex max-h-16 flex-wrap gap-1.5 overflow-y-auto" aria-label="Filters to add">
                {collected.map((d) => {
                  const row = entryOf(d.field);
                  return (
                    <li
                      key={d.field}
                      className="inline-flex max-w-full items-center rounded-md border border-primary/40 bg-primary/10 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => row && openUnderItsTab(row)}
                        title="Open to adjust"
                        className="truncate py-1 pl-2 pr-1 text-left hover:underline"
                      >
                        {chipLabel(d.key, d.filter, adapterFor)}
                      </button>
                      <button
                        type="button"
                        onClick={() => clearDraft(d.field)}
                        aria-label={`Drop ${row?.title ?? d.field}`}
                        className="rounded-r-md px-1 py-1 text-muted-foreground hover:bg-primary/20 hover:text-foreground"
                      >
                        <X size={12} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-sm" aria-live="polite">
                {collected.length > 0 ? (
                  leaves !== null ? (
                    <>
                      {collected.length > 1 ? "Together these" : "This"} would leave{" "}
                      <strong className="tabular-nums">{leaves}</strong> of {totalRows} rows{rowsNow}.
                    </>
                  ) : (
                    `${collected.length} ${collected.length === 1 ? "filter" : "filters"} ready to add.`
                  )
                ) : (
                  <span className="text-muted-foreground">
                    {draft ? "No value set yet. Adding now puts the empty filter on the page." : "Nothing chosen yet."}
                  </span>
                )}
              </p>
              <span className="ml-auto flex gap-2">
                {collected.length > 0 ? (
                  <Button size="sm" onClick={add}>
                    {collected.length > 1 ? `Add ${collected.length} filters` : "Add to page"}
                  </Button>
                ) : draft ? (
                  <Button variant="outline" size="sm" onClick={add}>
                    Add empty filter
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
                    Close
                  </Button>
                )}
              </span>
            </div>
          </footer>
        </DialogContent>
      </Dialog>
    </>
  );
}
