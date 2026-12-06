// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AddFilterGroups } from "./AddFilterDialog";
import { useDataTableFilterBar } from "./DataTableFilterBar";
import { useEntityFilters, type UseEntityFiltersReturn } from "./useEntityFilters";
import type { ModelData } from "./types";

// The Add filter dialog, driven through the two hooks a page uses: open a
// topic's tab (or search), set a value on the real control or with a quick
// pick, and Add puts the filter on the page already set. Values set on several
// attributes are collected and added together. Nothing here advances a timer:
// the dialog's controls write at once, which is what keeps a value typed just
// before Add from being lost.

vi.mock("@bcl32/hooks/useOptionsEnrichment", () => ({
  useOptionsEnrichment: (modelData: unknown) => ({ enrichedModelData: modelData, getLookup: () => [] }),
}));

beforeAll(() => {
  // Radix Slider measures itself; jsdom has no ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  // See useEntityFilters.test.tsx: Node 18 has no Object.groupBy.
  const ObjectWithGroupBy = Object as unknown as { groupBy?: unknown };
  ObjectWithGroupBy.groupBy ??= (items: Iterable<unknown>, key: (item: unknown, i: number) => PropertyKey) => {
    const out: Record<PropertyKey, unknown[]> = {};
    let i = 0;
    for (const item of items) (out[key(item, i++)] ??= []).push(item);
    return out;
  };
});

afterEach(cleanup);

const model = {
  model_attributes: [
    { name: "weight", title: "Weight", type: "number", filter: true, filter_type: "number", filter_empty: { min: "", max: "" } },
    { name: "material", title: "Material", type: "string", filter: true, filter_type: "string", filter_empty: "", filter_rule: "contains" },
  ],
} as unknown as ModelData;

const weights = [1, 2, 3, 4, 6, 8, 12, 18, 30, 45, 80, 200];
const rows = weights.map((weight, i) => ({
  weight,
  material: i < 7 ? "PLA" : i < 11 ? "PETG" : "ABS",
  finish: i % 2 ? "matte" : "silk",
  mesh_hash: i % 2 ? "aa11" : "bb22",
  layers: 5,
}));

// A page with more columns: one in no topic, one tucked away, and one (every
// row the same) with nothing to filter on.
const widerModel = {
  model_attributes: [
    ...model.model_attributes,
    { name: "finish", title: "Finish", type: "string", filter: true, filter_type: "string", filter_empty: "", filter_rule: "contains" },
    { name: "mesh_hash", title: "Mesh hash", type: "string", filter: true, filter_type: "string", filter_empty: "", filter_rule: "contains" },
    { name: "layers", title: "Layers", type: "number", filter: true, filter_type: "number", filter_empty: { min: "", max: "" } },
  ],
} as unknown as ModelData;

const groups: AddFilterGroups = {
  sections: [
    { title: "Material", fields: ["material", "not_a_column"] },
    { title: "Print", fields: ["weight", "layers"] },
  ],
  tucked: ["mesh_hash"],
};

let entity: UseEntityFiltersReturn;

function Page({ withStats = true, grouped = false, keep }: { withStats?: boolean; grouped?: boolean; keep?: string }) {
  entity = useEntityFilters(rows, grouped ? widerModel : model, { dynamicFilters: true });
  const bar = useDataTableFilterBar({
    filters: entity.filters,
    changeFilters: entity.changeFilters,
    activeFilters: entity.activeFilters,
    filteredCount: entity.filteredCount,
    totalCount: entity.totalCount,
    addFilter: entity.addFilter,
    removeFilter: entity.removeFilter,
    filterCatalog: entity.filterCatalog,
    addFilterUi: "dialog",
    datasetStats: withStats ? entity.datasetStats : undefined,
    dataset: rows,
    filterGroups: grouped ? groups : undefined,
    commonFiltersStorageKey: keep,
  });
  return (
    <div>
      {bar.addPicker}
      {bar.panel}
    </div>
  );
}

function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Add filter" }));
  return screen.getByRole("dialog");
}

const panel = (dialog: HTMLElement) => within(dialog).getByRole("tabpanel");

const tab = (dialog: HTMLElement, id: string) => dialog.querySelector(`[role="tab"][data-tab="${id}"]`) as HTMLElement;
const tabTitles = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("tab")
    .map((el) => el.textContent);
const selectedTab = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole("tab")
    .find((el) => el.getAttribute("aria-selected") === "true")?.textContent;

/** The controls on the page showing, by field. */
const cards = (dialog: HTMLElement) =>
  Array.from(dialog.querySelectorAll("[data-card]")).map((card) => (card as HTMLElement).dataset.card);
const card = (dialog: HTMLElement, field: string) => dialog.querySelector(`[data-card="${field}"]`) as HTMLElement;

const search = (dialog: HTMLElement, text: string) =>
  fireEvent.change(within(dialog).getByLabelText("Search attributes"), { target: { value: text } });

/** Open one attribute on its own: find it by search, then its card's title. */
function chooseAttribute(dialog: HTMLElement, field: string) {
  search(dialog, field);
  fireEvent.click(card(dialog, field).querySelector('button[title="Open on its own"]') as HTMLElement);
}

/** A one-click value on the page showing; its name is the label then the count ("PETG 4"). */
const pick = (dialog: HTMLElement, label: RegExp) => within(panel(dialog)).getByRole("button", { name: label });

/** The filters collected in the footer, as their chips read. */
const collected = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole("listitem")
    .map((item) => item.textContent);

const leaves = (dialog: HTMLElement) => within(dialog).getByText(/would leave/).textContent;

describe("Add filter dialog", () => {
  it("opens on a board of common choices, where one click adds the filter and closes", () => {
    render(<Page />);
    const dialog = openDialog();
    expect(selectedTab(dialog)).toBe("Common");

    fireEvent.click(pick(dialog, /^PETG 4$/));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(entity.filters.material).toMatchObject({ value: "PETG", rule: "equals", dynamic: true });
    expect(entity.filteredCount).toBe(4);
  });

  it("collects board values with Shift, after which a plain click joins them", () => {
    render(<Page />);
    const dialog = openDialog();

    fireEvent.click(pick(dialog, /^PLA 7$/), { shiftKey: true });
    // Still open, nothing on the page yet, the value held in the footer.
    expect(entity.filters.material).toBeUndefined();
    expect(collected(dialog)).toEqual(['Material equals "PLA"']);
    expect(leaves(dialog)).toBe("This would leave 7 of 12 rows.");
    expect(pick(dialog, /^PLA 7$/).getAttribute("aria-pressed")).toBe("true");

    // Weights 1, 2 among the PLA rows.
    fireEvent.click(pick(dialog, /^up to 2\.5 2$/));
    expect(collected(dialog)).toEqual(['Material equals "PLA"', "Weight: 1 – 2.5"]);
    expect(leaves(dialog)).toBe("Together these would leave 2 of 12 rows.");

    fireEvent.click(within(dialog).getByRole("button", { name: "Add 2 filters" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(entity.filters.material).toMatchObject({ value: "PLA", rule: "equals" });
    expect(entity.filters.weight).toMatchObject({ value: { min: 1, max: 2.5 } });
    expect(entity.filteredCount).toBe(2);
  });

  it("puts a quick range on the page as a set filter", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "weight");
    expect(within(dialog).getByText(/No value set yet/)).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Add empty filter" })).toBeTruthy();

    fireEvent.click(pick(dialog, /^2\.5 – 10 4$/));
    expect(within(dialog).getByText(/This would leave/).textContent).toBe("This would leave 4 of 12 rows.");

    fireEvent.click(within(dialog).getByRole("button", { name: "Add to page" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(entity.filters.weight).toMatchObject({ value: { min: 2.5, max: 10 }, dynamic: true });
    expect(entity.filteredCount).toBe(4);
  });

  it("keeps a value typed just before Add", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "material");

    fireEvent.change(dialog.querySelector("#filter_material") as HTMLInputElement, { target: { value: "pet" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to page" }));

    expect(entity.filters.material).toMatchObject({ value: "pet", rule: "contains" });
    expect(entity.filteredCount).toBe(4);
  });

  it("carries the rule a common value sets", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "material");

    fireEvent.click(pick(dialog, /^PLA 7$/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to page" }));

    expect(entity.filters.material).toMatchObject({ value: "PLA", rule: "equals" });
    expect(entity.filteredCount).toBe(7);
  });

  it("keeps a value when another attribute is chosen, and counts them together", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "material");
    fireEvent.click(pick(dialog, /^PLA 7$/));

    // On to weight: the material value stays, counted on its tab and held in the footer.
    chooseAttribute(dialog, "weight");
    expect(collected(dialog)).toEqual(['Material equals "PLA"']);
    expect(tab(dialog, "topic:Text").textContent).toBe("Text1");
    expect(tab(dialog, "topic:Numeric").textContent).toBe("Numeric");

    const max = dialog.querySelector("#weight-max") as HTMLInputElement;
    fireEvent.focus(max);
    fireEvent.change(max, { target: { value: "4" } });
    fireEvent.blur(max);
    // PLA weighs 1, 2, 3, 4, 6, 8, 12.
    expect(leaves(dialog)).toBe("Together these would leave 4 of 12 rows.");

    // Dropping one takes it out of the count and clears its control.
    fireEvent.click(within(dialog).getByRole("button", { name: "Drop Weight" }));
    expect(collected(dialog)).toEqual(['Material equals "PLA"']);
    expect((dialog.querySelector("#weight-max") as HTMLInputElement).value).toBe("200");
    expect(leaves(dialog)).toBe("This would leave 7 of 12 rows.");

    // A collected chip opens its attribute, value intact.
    fireEvent.click(within(dialog).getByRole("button", { name: 'Material equals "PLA"' }));
    expect((dialog.querySelector("#filter_material") as HTMLInputElement).value).toBe("PLA");
  });

  it("counts among the rows the page already shows", () => {
    render(<Page />);
    let dialog = openDialog();
    fireEvent.click(pick(dialog, /^PLA 7$/));
    expect(entity.filteredCount).toBe(7);

    dialog = openDialog();
    chooseAttribute(dialog, "weight");
    const max = dialog.querySelector("#weight-max") as HTMLInputElement;
    fireEvent.focus(max);
    fireEvent.change(max, { target: { value: "4" } });
    fireEvent.blur(max);
    expect(leaves(dialog)).toBe("This would leave 4 of 12 rows (7 now).");
  });

  it("adds the open attribute empty when nothing is set, as the dropdown does", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "weight");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add empty filter" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(entity.filters.weight).toMatchObject({ value: { min: 1, max: 200 }, dynamic: true });
    expect(entity.filteredCount).toBe(12);
  });

  it("throws the draft away when closed without adding", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "weight");
    fireEvent.click(pick(dialog, /^2\.5 – 10 4$/));
    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(entity.filters.weight).toBeUndefined();
    expect(entity.filteredCount).toBe(12);
  });

  it("falls back to the dropdown without the dataset stats", () => {
    render(<Page withStats={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Add filter" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    // The dropdown adds the attribute empty, as before.
    fireEvent.click(screen.getByRole("button", { name: /Weight/ }));
    expect(entity.filters.weight).toMatchObject({ value: { min: 1, max: 200 } });
  });

  it("draws a number column's distribution large, in place of the card's own strip", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "weight");

    expect(dialog.querySelector("[data-range-histogram]")).not.toBeNull();
    // The card keeps its boxes and slider; the small strip's bars are gone.
    expect(dialog.querySelector("#weight-min")).not.toBeNull();
    expect(within(dialog).queryByRole("button", { name: /^Filter to / })).toBeNull();

    // An edge moved on the histogram is the value Add puts on the page.
    fireEvent.keyDown(within(dialog).getByRole("slider", { name: "Weight range end" }), { key: "ArrowLeft" });
    const max = entityDraftMax(dialog);
    expect(max).toBeLessThan(200);
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to page" }));
    expect(entity.filters.weight.value).toEqual({ min: 1, max });
  });
});

/** The max box of the dialog's weight control, as a number. */
function entityDraftMax(dialog: HTMLElement): number {
  return Number((dialog.querySelector("#weight-max") as HTMLInputElement).value);
}

describe("Add filter dialog, a tab per topic", () => {
  it("has the page's topics as tabs in its order, the rest under Other, tucked fields last", () => {
    render(<Page grouped />);
    const dialog = openDialog();

    expect(tabTitles(dialog)).toEqual(["Common", "Material", "Print", "Other", "Rarely used"]);
    // Tucked: off the board, and on no page until its own tab is opened.
    expect(within(dialog).queryByText("Mesh hash")).toBeNull();

    fireEvent.click(tab(dialog, "topic:Material"));
    expect(selectedTab(dialog)).toBe("Material");
    expect(cards(dialog)).toEqual(["material"]);
    fireEvent.click(tab(dialog, "topic:Other"));
    expect(cards(dialog)).toEqual(["finish"]);
    fireEvent.click(tab(dialog, "tucked"));
    expect(cards(dialog)).toEqual(["mesh_hash"]);
  });

  it("names a topic's attributes that have nothing to filter on, under its controls", () => {
    render(<Page grouped />);
    const dialog = openDialog();

    fireEvent.click(tab(dialog, "topic:Print"));
    expect(cards(dialog)).toEqual(["weight"]);
    expect(dialog.querySelector("[data-missing]")?.textContent).toBe(
      "Nothing to filter on in the current data: Layers (no data).",
    );
  });

  it("moves along the tabs with the arrow keys", () => {
    render(<Page grouped />);
    const dialog = openDialog();
    const strip = within(dialog).getByRole("tablist");

    fireEvent.keyDown(strip, { key: "ArrowRight" });
    expect(selectedTab(dialog)).toBe("Material");
    expect(document.activeElement).toBe(tab(dialog, "topic:Material"));
    fireEvent.keyDown(strip, { key: "End" });
    expect(selectedTab(dialog)).toBe("Rarely used");
    fireEvent.keyDown(strip, { key: "ArrowRight" });
    expect(selectedTab(dialog)).toBe("Common");
  });

  it("shows a search's matches from every tab, and Enter goes into the first", () => {
    render(<Page grouped />);
    const dialog = openDialog();

    search(dialog, "hash");
    expect(cards(dialog)).toEqual(["mesh_hash"]);
    expect(selectedTab(dialog)).toBeUndefined();
    fireEvent.keyDown(within(dialog).getByLabelText("Search attributes"), { key: "Enter" });
    expect(document.activeElement).toBe(dialog.querySelector("#filter_mesh_hash"));

    // Matches come in tab order, whatever topic they belong to.
    search(dialog, "i");
    expect(cards(dialog)).toEqual(["material", "weight", "finish"]);
    search(dialog, "nothing like this");
    expect(within(dialog).getByText("No matches")).toBeTruthy();

    // A tab ends the search.
    fireEvent.click(tab(dialog, "topic:Other"));
    expect((within(dialog).getByLabelText("Search attributes") as HTMLInputElement).value).toBe("");
    expect(cards(dialog)).toEqual(["finish"]);
  });

  it("collects what is set on one tab's page while another is opened", () => {
    render(<Page grouped />);
    const dialog = openDialog();

    // The real control, in its card; its value is collected like any other.
    fireEvent.click(tab(dialog, "topic:Material"));
    fireEvent.change(card(dialog, "material").querySelector("#filter_material") as HTMLInputElement, {
      target: { value: "pet" },
    });
    expect(collected(dialog)).toEqual(['Material contains "pet"']);
    expect(tab(dialog, "topic:Material").textContent).toBe("Material1");

    // Another tab: the first value is still held, and both are added together.
    fireEvent.click(tab(dialog, "topic:Print"));
    fireEvent.click(within(card(dialog, "weight")).getByRole("button", { name: /and over/ }));
    expect(collected(dialog).length).toBe(2);

    // Back on the first tab the control still shows what was typed.
    fireEvent.click(tab(dialog, "topic:Material"));
    expect((dialog.querySelector("#filter_material") as HTMLInputElement).value).toBe("pet");

    // A collected chip opens its attribute under the tab it belongs to.
    fireEvent.click(within(dialog).getByRole("button", { name: /^Weight: / }));
    expect(within(dialog).getByRole("heading", { name: "Weight" })).toBeTruthy();
    expect(selectedTab(dialog)).toBe("Print1");
    expect(within(dialog).getByRole("button", { name: "Back to Print" })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "Add 2 filters" }));
    expect(entity.filters.material).toMatchObject({ value: "pet", rule: "contains" });
    expect(entity.filters.weight.value).toMatchObject({ max: 200 });
    expect(Object.keys(entity.filters).sort()).toEqual(["material", "weight"]);
  });

  it("opens an attribute on its own from its card's title, value intact, and goes back to its tab", () => {
    render(<Page grouped />);
    const dialog = openDialog();
    fireEvent.click(tab(dialog, "topic:Print"));
    fireEvent.click(within(card(dialog, "weight")).getByRole("button", { name: /and over/ }));
    const min = (card(dialog, "weight").querySelector("#weight-min") as HTMLInputElement).value;

    fireEvent.click(within(card(dialog, "weight")).getByRole("button", { name: "Weight" }));
    expect(within(dialog).getByRole("heading", { name: "Weight" })).toBeTruthy();
    expect(dialog.querySelector("[data-range-histogram]")).not.toBeNull();
    expect((dialog.querySelector("#weight-min") as HTMLInputElement).value).toBe(min);
    expect(selectedTab(dialog)).toBe("Print1");

    fireEvent.click(within(dialog).getByRole("button", { name: "Back to Print" }));
    expect(cards(dialog)).toEqual(["weight"]);
    expect((card(dialog, "weight").querySelector("#weight-min") as HTMLInputElement).value).toBe(min);
  });
});

describe("Add filter dialog, the reader's own Common tab", () => {
  const KEY = "test:common-filters";
  afterEach(() => window.localStorage.clear());

  const tiles = (dialog: HTMLElement) =>
    Array.from(dialog.querySelectorAll("[data-tile]")).map((tile) => (tile as HTMLElement).dataset.tile);
  const stored = () => JSON.parse(window.localStorage.getItem(KEY) ?? "null");

  it("takes a suggested attribute off, and remembers it the next time the page is opened", () => {
    render(<Page grouped keep={KEY} />);
    let dialog = openDialog();
    expect(tiles(dialog)).toEqual(["weight", "material", "finish"]);
    expect(stored()).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Take Finish off Common" }));
    expect(tiles(dialog)).toEqual(["weight", "material"]);
    expect(stored()).toEqual(["weight", "material"]);

    cleanup();
    render(<Page grouped keep={KEY} />);
    dialog = openDialog();
    expect(tiles(dialog)).toEqual(["weight", "material"]);
  });

  it("puts an attribute on Common from the star beside its control, where one click then adds it", () => {
    render(<Page grouped keep={KEY} />);
    const dialog = openDialog();

    fireEvent.click(tab(dialog, "tucked"));
    const star = within(card(dialog, "mesh_hash")).getByRole("button", { name: "Put Mesh hash on Common" });
    expect(star.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(star);
    expect(
      within(card(dialog, "mesh_hash")).getByRole("button", { name: "Take Mesh hash off Common" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(stored()).toEqual(["weight", "material", "finish", "mesh_hash"]);

    fireEvent.click(tab(dialog, "common"));
    expect(tiles(dialog)).toEqual(["weight", "material", "finish", "mesh_hash"]);
    fireEvent.click(within(dialog.querySelector('[data-tile="mesh_hash"]') as HTMLElement).getByRole("button", { name: /^aa11 6$/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(entity.filters.mesh_hash).toMatchObject({ value: "aa11", rule: "equals" });
  });

  it("keeps a chosen attribute on Common while it is on the page, unlike a suggested one", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["material", "not_a_column"]));
    render(<Page grouped keep={KEY} />);
    let dialog = openDialog();
    expect(tiles(dialog)).toEqual(["material"]);
    fireEvent.click(pick(dialog, /^PLA 7$/));

    dialog = openDialog();
    expect(tiles(dialog)).toEqual(["material"]);
    expect(within(dialog.querySelector('[data-tile="material"]') as HTMLElement).getByText("on page")).toBeTruthy();
  });

  it("keeps the tab when it is emptied, with the way back to the suggested ones", () => {
    render(<Page grouped keep={KEY} />);
    const dialog = openDialog();
    for (const title of ["Weight", "Material", "Finish"]) {
      fireEvent.click(within(dialog).getByRole("button", { name: `Take ${title} off Common` }));
    }
    expect(tiles(dialog)).toEqual([]);
    expect(stored()).toEqual([]);
    expect(selectedTab(dialog)).toBe("Common");
    expect(within(dialog).getByText(/Nothing is kept here/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "Back to the suggested ones" }));
    expect(tiles(dialog)).toEqual(["weight", "material", "finish"]);
    expect(stored()).toBeNull();
  });

  it("holds the choice without a storage key until the page is left", () => {
    render(<Page grouped />);
    let dialog = openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Take Finish off Common" }));
    fireEvent.keyDown(dialog, { key: "Escape" });

    dialog = openDialog();
    expect(tiles(dialog)).toEqual(["weight", "material"]);
  });
});
