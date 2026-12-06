// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { AddFilterGroups } from "./AddFilterDialog";
import { useDataTableFilterBar } from "./DataTableFilterBar";
import { useEntityFilters, type UseEntityFiltersReturn } from "./useEntityFilters";
import type { ModelData } from "./types";

// The Add filter dialog, driven through the two hooks a page uses: choose an
// attribute, set its value on the real control or with a quick pick, and Add
// puts the filter on the page already set. Nothing here advances a timer: the
// dialog's controls write at once, which is what keeps a value typed just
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
}));

// A page with more columns, two of them not in any topic and one tucked away.
const widerModel = {
  model_attributes: [
    ...model.model_attributes,
    { name: "finish", title: "Finish", type: "string", filter: true, filter_type: "string", filter_empty: "", filter_rule: "contains" },
    { name: "mesh_hash", title: "Mesh hash", type: "string", filter: true, filter_type: "string", filter_empty: "", filter_rule: "contains" },
  ],
} as unknown as ModelData;

const groups: AddFilterGroups = {
  sections: [
    { title: "Material", fields: ["material", "not_a_column"] },
    { title: "Print", fields: ["weight"] },
  ],
  tucked: ["mesh_hash"],
};

let entity: UseEntityFiltersReturn;

function Page({ withStats = true, grouped = false }: { withStats?: boolean; grouped?: boolean }) {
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

const chooseAttribute = (dialog: HTMLElement, field: string) =>
  fireEvent.click(dialog.querySelector(`[data-field="${field}"]`) as HTMLElement);

/** A one-click value in the right-hand pane; its name is the label then the count ("PETG 4"). */
const pick = (dialog: HTMLElement, label: RegExp) =>
  within(dialog.querySelector("section") as HTMLElement).getByRole("button", { name: label });

describe("Add filter dialog", () => {
  it("opens on a board of common choices, and one click there sets the value", () => {
    render(<Page />);
    const dialog = openDialog();
    expect(within(dialog).getByText("Start from a common choice")).toBeTruthy();

    fireEvent.click(pick(dialog, /^PETG 4$/));

    // The attribute is open with that value on its real control.
    expect((dialog.querySelector("#filter_material") as HTMLInputElement).value).toBe("PETG");
    expect(within(dialog).getByText(/This would leave/).textContent).toBe("This would leave 4 of 12 rows.");
  });

  it("puts a quick range on the page as a set filter", () => {
    render(<Page />);
    const dialog = openDialog();
    chooseAttribute(dialog, "weight");
    expect(within(dialog).getByText(/No value set yet/)).toBeTruthy();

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

  it("counts among the rows the page already shows, and can stay open for another", () => {
    render(<Page />);
    let dialog = openDialog();
    chooseAttribute(dialog, "material");
    fireEvent.click(pick(dialog, /^PLA 7$/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Add and keep open" }));

    // Still open, back on the board, saying what was added.
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText('Added Material equals "PLA".')).toBeTruthy();

    // A weight limit is now counted among the 7 PLA rows (1, 2, 3, 4, 6, 8, 12).
    chooseAttribute(dialog, "weight");
    const max = dialog.querySelector("#weight-max") as HTMLInputElement;
    fireEvent.focus(max);
    fireEvent.change(max, { target: { value: "4" } });
    fireEvent.blur(max);
    expect(within(dialog).getByText(/This would leave/).textContent).toBe("This would leave 4 of 12 rows (7 now).");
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

describe("Add filter dialog, grouped by topic", () => {
  const sectionsOf = (dialog: HTMLElement) =>
    Array.from(dialog.querySelectorAll('aside [role="group"]')).map((section) => [
      section.getAttribute("aria-label"),
      Array.from(section.querySelectorAll("[data-field]")).map((row) => (row as HTMLElement).dataset.field),
    ]);

  it("lists the page's topics in its order, the rest under Other, and tucks fields away", () => {
    render(<Page grouped />);
    const dialog = openDialog();

    expect(sectionsOf(dialog)).toEqual([
      ["Material", ["material"]],
      ["Print", ["weight"]],
      ["Other", ["finish"]],
    ]);
    // Tucked: not in the list and not on the board, until its fold is opened.
    expect(dialog.querySelector('[data-field="mesh_hash"]')).toBeNull();
    expect(within(dialog).queryByText("Mesh hash")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "1 rarely used" }));
    chooseAttribute(dialog, "mesh_hash");
    expect(within(dialog).getByRole("heading", { name: "Mesh hash" })).toBeTruthy();
  });

  it("finds a tucked field by search, and the arrow keys reach it", () => {
    render(<Page grouped />);
    const dialog = openDialog();
    const search = within(dialog).getByLabelText("Search attributes");

    fireEvent.change(search, { target: { value: "hash" } });
    expect(sectionsOf(dialog)).toEqual([]);
    expect(dialog.querySelector('[data-field="mesh_hash"]')).not.toBeNull();

    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(within(dialog).getByRole("heading", { name: "Mesh hash" })).toBeTruthy();
  });

  it("walks the list in the order it is drawn", () => {
    render(<Page grouped />);
    const dialog = openDialog();
    const search = within(dialog).getByLabelText("Search attributes");
    const chosen = () => (dialog.querySelector('[data-field][aria-pressed="true"]') as HTMLElement)?.dataset.field;

    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(chosen()).toBe("material");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    expect(chosen()).toBe("weight");
    fireEvent.keyDown(search, { key: "ArrowDown" });
    fireEvent.keyDown(search, { key: "ArrowDown" }); // the fold is shut: finish is the last row
    expect(chosen()).toBe("finish");
  });
});
