# ORISO-Admin#1756 — Kalender and internal group chats on the canonical policy card: Storybook evidence

Evidence layer: `local-dev` (Storybook dev server, headless Chromium, MSW). Not deployed, not hosted Storybook, not app runtime.
Taken with `node scripts/shootStories.mjs <shots.json> <outDir> http://localhost:6006 <before|after>`: "before" on `dev` at `c798f439`, "after" on the branch.
Every shot is at 1280 px and 390 px wide, light and dark (`<prefix>-<name>-<width>-<scheme>.png`).

| Name                      | Story                                                                  | Before | After |
| ------------------------- | ---------------------------------------------------------------------- | ------ | ----- |
| `calendar-traeger`        | `organisms-permissions-calendarcard--default`                          | yes    | yes   |
| `calendar-platform`       | `organisms-permissions-calendarcard--platform-requirement`             | yes    | yes   |
| `groupchat-platform`      | `organisms-permissions-recipientscopecontrol--platform-default`        | yes    | yes   |
| `groupchat-tile-traeger`  | `organisms-permissions-recipientscopetile--traeger-locked-by-platform` | yes    | yes   |
| `groupchat-tile-platform` | `organisms-permissions-recipientscopetile--platform-tile`              | —      | yes   |

Before: radio buttons, a separate "Anpassbar | Vorgabe" toggle and a "Speichern" button per setting.
After (Frank, 9 Dec): the same logic as the other settings. The lock is the requirement (closed = Vorgabe, open = Anpassbar) and switches only that; how far the choice reaches is a row of pills; on/off stays the round button (username switch, the tile's "Aktiviert"). Saved at once.
