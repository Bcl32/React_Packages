---
"@bcl32/hooks": minor
"@bcl32/forms": minor
"@bcl32/datatable": minor
---

hooks: `useDatabaseMutation` takes `options.onAnswer`, which may write the server's answer into cached reads and return their urls so they are left stale instead of re-read; `putRowInCachedLists` does that for list reads. forms: `EditModelForm` uses it when `ModelData.update_answers_list_row` is true, so a row edit no longer downloads the whole list again. datatable: board lanes and sections draw 60 cards and a "show more" button (`LANE_PAGE`), and card motion stops above 60 rows (`CARD_MOTION_MAX_ROWS`).
