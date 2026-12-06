import { describe, expect, it } from "vitest";

import { BuildFilterSearchIndex, SearchFilterIndex } from "./FilterSearch";
import type { DatasetStats, ModelAttribute } from "./types";

// What a typed name finds. A text column's distinct values are the search's
// suggestions, so a name left out of the index cannot be found by typing it:
// 262 of 567 part names were, under a bound of 300 values a column.

const attrs = [
  { name: "name", title: "Name", type: "string", filter: true, filter_type: "string", filter_empty: "" },
  { name: "notes", title: "Notes", type: "textarea", filter: true, filter_type: "string", filter_empty: "" },
  { name: "material", title: "Material", type: "string", filter: true, filter_type: "string", filter_empty: "" },
] as unknown as ModelAttribute[];

/** Stats as CalculateFeatureStats writes them: a text column's values, one group each; none for a textarea. */
function statsFor(names: string[], materials = ["PLA", "PETG"]): DatasetStats {
  const count = (values: string[]) => [
    { name: "count", type: "count", value: values.map((name) => ({ name, length: 1 })) },
  ];
  return { name: count(names), notes: [], material: count(materials) } as unknown as DatasetStats;
}

const search = (stats: DatasetStats, query: string) =>
  SearchFilterIndex(BuildFilterSearchIndex(attrs, stats), query, { filters: {}, canAdd: true }).map((s) => s.label);

describe("filter search over a text column", () => {
  it("finds every name of a column with hundreds of them", () => {
    const names = Array.from({ length: 567 }, (_, i) => `Part ${String(i).padStart(3, "0")}`);
    const index = BuildFilterSearchIndex(attrs, statsFor(names));
    const entry = index.find((e) => e.field === "name");

    expect(entry?.values.length).toBe(567);
    expect(entry?.partial).toBe(false);
    // The first and the last listed, alike.
    expect(search(statsFor(names), "part 000")).toEqual(["Name: Part 000"]);
    expect(search(statsFor(names), "part 566")).toEqual(["Name: Part 566"]);
    // A whole list knows when nothing matches: no plain search is offered on it.
    expect(search(statsFor(names), "bracket")).toEqual(['Notes contains "bracket"']);
  });

  it("reaches a name too long to list through a plain search, offered only when the text is in one", () => {
    const long = "A divider whose name runs well past the sixty characters a suggestion can show";
    const stats = statsFor(["6 Space Divider", "3 Space Divider", long]);
    const entry = BuildFilterSearchIndex(attrs, stats).find((e) => e.field === "name");
    expect(entry?.values.map((v) => v.label)).toEqual(["6 Space Divider", "3 Space Divider"]);
    expect(entry?.unlisted?.length).toBe(1);

    expect(search(stats, "divider whose")).toEqual(['Name contains "divider whose"']);
    // Text that is in no unlisted name gets the listed names and nothing else.
    expect(search(stats, "space div")).toEqual(["Name: 3 Space Divider", "Name: 6 Space Divider"]);
    // Text in both: the listed name first, the plain search beneath it.
    expect(search(stats, "divider")).toEqual([
      "Name: 3 Space Divider",
      "Name: 6 Space Divider",
      'Name contains "divider"',
    ]);
  });

  it("applies the plain search as typed", () => {
    const stats = statsFor(["6 Space Divider", `Bracket ${"x".repeat(61)}`]);
    const [suggestion] = SearchFilterIndex(BuildFilterSearchIndex(attrs, stats), "  Bracket  ", {
      filters: {},
      canAdd: true,
    });
    expect(suggestion.action).toEqual({ type: "string-value", field: "name", value: "Bracket" });
  });

  it("always offers the plain search on a column with more values than the index holds", () => {
    const names = Array.from({ length: 5001 }, (_, i) => `Part ${i}`);
    const stats = statsFor(names);
    const entry = BuildFilterSearchIndex(attrs, stats).find((e) => e.field === "name");
    expect(entry?.values.length).toBe(5000);
    expect(entry?.partial).toBe(true);

    // The one name that did not fit is still a search away.
    expect(search(stats, "part 5000")).toEqual(['Name contains "part 5000"']);
  });

  it("falls back to a column with no value list only when nothing else matched", () => {
    const stats = statsFor(["6 Space Divider"]);
    expect(search(stats, "pla")).toEqual(["Material: PLA"]);
    expect(search(stats, "glued")).toEqual(['Notes contains "glued"']);
    // One letter is not a search.
    expect(search(stats, "z")).toEqual([]);
  });
});
