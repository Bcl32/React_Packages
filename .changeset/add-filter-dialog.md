---
"@bcl32/filters": minor
---

Add `AddFilterDialog`: "+ Add filter" as a dialog that lists the attributes beside the chosen one's real control, so a filter lands on the page already set. A page opts in with `useDataTableFilterBar({ addFilterUi: "dialog", datasetStats, dataset, filterGroups })`; the dropdown stays the default. `FilterProvider` gains `commitDelay`, and `addFilter` a `rule` option.
