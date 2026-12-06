import { describe, expect, it } from "vitest";

import { niceNumber, quickPicksFor } from "./quickPicks";
import type { FilterValue } from "./types";

// One-click values for the Add filter dialog: what a column offers, how many
// rows each would leave, and what choosing one writes into the filter.

describe("niceNumber", () => {
  it("moves a value to the nearest 1, 2, 2.5, 5 or 10 of its magnitude", () => {
    expect([4.2, 17, 62, 0.23, 880, 3].map(niceNumber)).toEqual([5, 20, 50, 0.25, 1000, 2.5]);
  });

  it("keeps zero and the sign", () => {
    expect(niceNumber(0)).toBe(0);
    expect(niceNumber(-17)).toBe(-20);
  });
});

const weights = [1, 2, 3, 4, 6, 8, 12, 18, 30, 45, 80, 200];
const weightRows = weights.map((weight) => ({ weight }));
const weightFilter = (value = { min: 1, max: 200 }): FilterValue => ({
  type: "number",
  value,
  filter_empty: { min: 1, max: 200 },
  field: "weight",
});

describe("number quick ranges", () => {
  it("splits the column at its quartiles, moved to round numbers", () => {
    const picks = quickPicksFor(weightFilter(), "weight", weightRows, { formatNumber: (n) => `${n} g` });
    expect(picks.map((p) => [p.label, p.count])).toEqual([
      ["up to 2.5 g", 2],
      ["2.5 g to 10 g", 4],
      ["10 g to 25 g", 2],
      ["25 g and over", 4],
    ]);
  });

  it("prints a middle range through formatRange when given one", () => {
    const picks = quickPicksFor(weightFilter(), "weight", weightRows, {
      formatNumber: (n) => `${n} g`,
      formatRange: (min, max) => `${min} – ${max} g`,
    });
    expect(picks[1].label).toBe("2.5 – 10 g");
  });

  it("writes the range, and choosing it again goes back to the full span", () => {
    const [, second] = quickPicksFor(weightFilter(), "weight", weightRows);
    const idle = weightFilter();
    expect(second.isOn(idle)).toBe(false);
    expect(second.apply(idle)).toEqual({ value: { min: 2.5, max: 10 } });

    const set = weightFilter({ min: 2.5, max: 10 });
    expect(second.isOn(set)).toBe(true);
    expect(second.apply(set)).toEqual({ value: { min: 1, max: 200 } });
  });

  it("offers nothing for a handful of values or a single-valued column", () => {
    expect(quickPicksFor(weightFilter(), "weight", weightRows.slice(0, 5))).toEqual([]);
    const flat: FilterValue = { type: "number", value: { min: 3, max: 3 }, filter_empty: { min: 3, max: 3 } };
    expect(quickPicksFor(flat, "weight", weights.map(() => ({ weight: 3 })))).toEqual([]);
  });

  it("keeps whole-number columns on whole numbers", () => {
    const counts = [1, 1, 2, 3, 3, 3, 4, 6, 7, 9, 12, 20].map((n) => ({ n }));
    const filter: FilterValue = {
      type: "number",
      value: { min: 1, max: 20 },
      filter_empty: { min: 1, max: 20 },
      attr: { name: "n", type: "number", integer: true } as FilterValue["attr"],
    };
    const edges = quickPicksFor(filter, "n", counts).map((p) => p.id);
    expect(edges.join(" ")).not.toContain(".");
  });
});

describe("text common values", () => {
  const rows = [
    ...Array.from({ length: 5 }, () => ({ material: "PLA" })),
    { material: "pla" },
    ...Array.from({ length: 3 }, () => ({ material: "PETG" })),
    { material: "ABS" },
    { material: null },
  ];
  const filter: FilterValue = { type: "string", value: "", filter_empty: "", rule: "contains" };

  it("offers the values that repeat, most common first, as exact matches", () => {
    const picks = quickPicksFor(filter, "material", rows);
    // "ABS" appears once: not a common value. PLA counts "pla" too, as the filter would.
    expect(picks.map((p) => [p.label, p.count])).toEqual([
      ["PLA", 6],
      ["PETG", 3],
    ]);
    expect(picks[0].apply(filter)).toEqual({ value: "PLA", rule: "equals" });
  });

  it("is on only for an exact match, and choosing it again clears the box", () => {
    const [pla] = quickPicksFor(filter, "material", rows);
    expect(pla.isOn({ ...filter, value: "PLA" })).toBe(false); // still "contains"
    const set = { ...filter, value: "PLA", rule: "equals" };
    expect(pla.isOn(set)).toBe(true);
    expect(pla.apply(set)).toEqual({ value: "" });
  });

  it("offers nothing when no value repeats", () => {
    const names = ["a", "b", "c", "d"].map((name) => ({ name }));
    expect(quickPicksFor(filter, "name", names)).toEqual([]);
  });
});

describe("options common values", () => {
  const options = [
    { value: "1", label: "Gift" },
    { value: "2", label: "Box" },
    { value: "3", label: "Eco" },
  ];
  const rows = [
    { tags: [{ value: 1 }, { value: 2 }] },
    { tags: [{ value: 1 }] },
    { tags: [{ value: 1 }, { value: 1 }] },
    { tags: [{ value: 9 }] },
    { tags: [] },
  ];
  const filter: FilterValue = {
    type: "options",
    value: [],
    filter_empty: [],
    options,
    cell_shape: "object-array",
  };

  it("counts rows per value and labels them from the option list", () => {
    // Value 9 has no option, so the control could not select it either.
    expect(quickPicksFor(filter, "tags", rows).map((p) => [p.label, p.count])).toEqual([
      ["Gift", 3],
      ["Box", 1],
    ]);
  });

  it("adds to a multi selection and replaces a single one", () => {
    const [gift, box] = quickPicksFor(filter, "tags", rows);
    expect(box.apply({ ...filter, value: ["1"] })).toEqual({ value: ["1", "2"] });
    expect(gift.apply({ ...filter, value: ["1", "2"] })).toEqual({ value: ["2"] });
    expect(box.apply({ ...filter, value: ["1"], selection: "single" })).toEqual({ value: ["2"] });
  });

  it("leaves swatch presets to their own grid", () => {
    const swatches = { ...filter, colour_presets: {} as FilterValue["colour_presets"] };
    expect(quickPicksFor(swatches, "tags", rows)).toEqual([]);
  });
});

describe("other kinds", () => {
  it("have no quick picks", () => {
    const flag: FilterValue = { type: "boolean", value: null, filter_empty: null };
    expect(quickPicksFor(flag, "archived", [{ archived: true }, { archived: true }])).toEqual([]);
  });
});
