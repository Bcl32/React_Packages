import * as React from "react";
import { FilterContext } from "./FilterContext";
import type { Filters, FilterCatalogEntry, FilterInitialValue, FilterVariant } from "./types";

interface FilterProviderProps {
  filters: Filters;
  changeFilters: (name: string, key: string, value: unknown) => void;
  // Optional: supply these to enable user-added filter instances. Components
  // fall back to read-only behaviour when they're absent, so existing
  // consumers keep working unchanged.
  addFilter?: (field: string, initial?: FilterInitialValue) => string | null;
  removeFilter?: (name: string) => void;
  filterCatalog?: FilterCatalogEntry[];
  /** "compact" (default) or "mobile"; see FilterVariant. */
  variant?: FilterVariant;
  /** Debounce of the number and text controls in ms (default 500); see FilterContextValue. */
  commitDelay?: number;
  children: React.ReactNode;
}

export function FilterProvider({
  filters,
  changeFilters,
  addFilter,
  removeFilter,
  filterCatalog,
  variant = "compact",
  commitDelay,
  children,
}: FilterProviderProps) {
  const contextValue = React.useMemo(
    () => ({
      filters,
      change_filters: changeFilters,
      add_filter: addFilter,
      remove_filter: removeFilter,
      filter_catalog: filterCatalog,
      variant,
      commitDelay,
    }),
    [filters, changeFilters, addFilter, removeFilter, filterCatalog, variant, commitDelay]
  );

  return (
    <FilterContext.Provider value={contextValue}>
      {children}
    </FilterContext.Provider>
  );
}
