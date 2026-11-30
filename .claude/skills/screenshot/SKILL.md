---
name: screenshot
description: "Screenshot the app with a seeded Score Sheet in headless Chrome. Use to check a UI or CSS change by eye, reproduce a layout bug from a user's screenshot, or run and see the app."
---

`npm run screenshot -- --balls JSON --widths 390,1000 --out <scratchpad>/shots` builds the site, seeds a Score Sheet through the app's own auto-save, and writes a PNG per width. `npm run screenshot -- --help` lists every option.

Bowl enough Balls to put the marks you are checking on screen: to reproduce a user's screenshot, bowl the same Frames.

Read each PNG at every width, both the narrowest Frame (wide viewport, one row of ten) and a phone. A mark touching or crossing its box's edge is a failure, even when it is still readable.
