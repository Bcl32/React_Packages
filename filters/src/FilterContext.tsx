import * as React from "react";
import type { FilterContextValue, FilterVariant } from "./types";

/**
 * The context every filter control reads. Internal to the package: apps mount
 * it with FilterProvider and read it with useFilterContext.
 */
export const FilterContext = React.createContext<FilterContextValue | null>(null);

/** The provider's variant; "compact" outside a provider or when none was given. */
export function useFilterVariant(): FilterVariant {
  return React.useContext(FilterContext)?.variant ?? "compact";
}

export type { FilterContextValue, Filters, FilterValue } from "./types";
