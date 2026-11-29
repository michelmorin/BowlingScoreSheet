# Static site; localStorage at runtime, Score File for durable storage

The app is a static site (GitHub Pages or an S3 bucket) with no backend or database. Score Sheets auto-save to `localStorage` while in use, and durable saving is by exporting a Score File (versioned JSON) and importing it later. This keeps hosting trivial and lets scores move between devices without accounts, at the cost of manual export and no cross-device sync.

`localStorage` keeps the Saved Score Sheets: one per date that has scores, whether bowled here or imported, plus the one open when the app was left. At startup that last one opens again; with none, today's saved Score Sheet opens, else a new one for today. Changing the date shows that date's saved Score Sheet, or a new empty one for the same Player and Variant; clearing the date shows today's. This is a convenience on one device, not durable storage: clearing site data loses it, so the Score File stays the way to keep scores.

A Score File (version 2) holds one or more Score Sheets, one per date, each with its own Variant. Version 1 files, which hold a single Score Sheet, still import; older releases cannot read version 2.

- **Export**: when more than one date has scores, asks whether the file holds only the Score Sheet on screen or every date's. Otherwise it holds the one date that has scores, or the Score Sheet on screen when no date has.
- **Import**: replaces every saved Score Sheet, on every date, with the file's, so the browser then holds exactly the file's Score Sheets that have scores. It warns first whenever any date has scores, since what is replaced is gone unless it was exported. It then shows the date on screen if the file holds it, else the file's last date.
- **Reset**: when other dates have scores, asks whether to clear only this date's Score Sheet or every date's; otherwise confirms clearing this one. Either way a new Score Sheet starts on the same date, with the same Variant and no Player name.

Import replaces rather than merges so that a Score File is the whole record: importing the file exported from another device leaves this one showing the same scores, with no stale dates left behind.

These rules live in `src/sheets/`, tested against an in-memory storage; the UI only asks the Player and shows the result.
