// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { BooleanFilter } from "./BooleanFilter";
import { DebouncedNumberFilter } from "./DebouncedNumberFilter";
import { DebouncedTextFilter } from "./DebouncedTextFilter";
import { FilterProvider } from "./FilterProvider";
import { OptionsFilter } from "./OptionsFilter";
import type { FilterOption, Filters, FilterVariant } from "./types";

// The mobile variant: touch-sized, simpler controls, chosen on the provider.
// The compact default must stay exactly as it was for existing consumers.

beforeAll(() => {
  // Radix Slider measures itself; jsdom has no ResizeObserver.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(cleanup);

const OPTIONS: FilterOption[] = [
  { value: "homeracker", label: "HomeRacker", count: 24 },
  { value: "opengrid", label: "openGrid", count: 28 },
  { value: "active", label: "active" },
];

function filtersWith(value: string[] = []): Filters {
  return {
    search: { type: "string", value: "", filter_empty: "", rule: "contains", title: "Search" },
    system: { type: "options", value, filter_empty: [], rule: "any", options: OPTIONS },
    ready: { type: "boolean", value: null, filter_empty: null, title: "Ready" },
    weight: { type: "number", value: { min: 10, max: 500 }, filter_empty: { min: 10, max: 500 }, title: "Weight" },
  };
}

function renderIn(child: React.ReactNode, variant?: FilterVariant, value: string[] = [], change = vi.fn()) {
  render(
    <FilterProvider filters={filtersWith(value)} changeFilters={change} variant={variant}>
      {child}
    </FilterProvider>,
  );
  return change;
}

const toggles = (selection: "single" | "multi" = "single") => (
  <OptionsFilter name="system" title="System" options={OPTIONS} display="toggle-buttons" selection={selection} />
);

describe("mobile variant", () => {
  it("draws 44px option toggles led by a pressed All item", () => {
    renderIn(toggles(), "mobile");
    const all = screen.getByRole("radio", { name: "All" });
    expect(all.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: /HomeRacker/ }).className).toContain("h-11");
  });

  it("clears the selection from All, single and multi", () => {
    const single = renderIn(toggles("single"), "mobile", ["opengrid"]);
    fireEvent.click(screen.getByRole("radio", { name: "All" }));
    expect(single).toHaveBeenCalledWith("system", "value", []);
    cleanup();
    const multi = renderIn(toggles("multi"), "mobile", ["opengrid"]);
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(multi).toHaveBeenCalledWith("system", "value", []);
  });

  it("drops All when a real option is picked", () => {
    const change = renderIn(toggles("multi"), "mobile", []);
    fireEvent.click(screen.getByRole("button", { name: /HomeRacker/ }));
    expect(change).toHaveBeenCalledWith("system", "value", ["homeracker"]);
  });

  it("hides the rule pill and uses a 16px search box", () => {
    renderIn(<DebouncedTextFilter name="search" title="Search" />, "mobile");
    expect(screen.queryByRole("button", { name: "Contains" })).toBeNull();
    const box = screen.getByRole("textbox", { name: "Search" });
    expect(box.className).toContain("text-base");
    expect(box.className).not.toContain("text-xs");
  });

  it("sizes the yes/no toggles and number boxes for touch", () => {
    renderIn(
      <>
        <BooleanFilter name="ready" title="Ready" />
        <DebouncedNumberFilter name="weight" title="Weight" />
      </>,
      "mobile",
    );
    expect(screen.getByRole("radio", { name: "Yes" }).className).toContain("h-11");
    expect(screen.getByRole("textbox", { name: /Weight minimum/ }).className).toContain("h-11");
    expect(screen.queryByRole("button", { name: /Raise Weight/ })).toBeNull();
  });
});

describe("compact default (unchanged)", () => {
  it("keeps 24px toggles, no All item, and the rule pill", () => {
    renderIn(
      <>
        {toggles()}
        <DebouncedTextFilter name="search" title="Search" />
      </>,
    );
    expect(screen.queryByRole("radio", { name: "All" })).toBeNull();
    expect(screen.getByRole("radio", { name: /HomeRacker/ }).className).toContain("h-6");
    expect(screen.getByRole("button", { name: "Contains" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Search" }).className).toContain("text-xs");
  });
});

describe("toggle labels", () => {
  it("leaves mixed-case names as written and capitalises plain lower case", () => {
    renderIn(toggles());
    expect(screen.getByRole("radio", { name: /openGrid/ })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /OpenGrid/ })).toBeNull();
    expect(screen.getByRole("radio", { name: /^Active/ })).toBeTruthy();
  });
});
