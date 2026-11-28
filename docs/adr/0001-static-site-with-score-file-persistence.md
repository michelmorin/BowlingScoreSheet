# Static site; localStorage at runtime, Score File for durable storage

The app is a static site (GitHub Pages or an S3 bucket) with no backend or database. The in-progress Score Sheet auto-saves to `localStorage` while in use, and durable saving is by exporting a Score File (versioned JSON) and importing it later, which replaces the current Score Sheet after a confirm. This keeps hosting trivial and lets scores move between devices without accounts, at the cost of manual export and no cross-device sync.
