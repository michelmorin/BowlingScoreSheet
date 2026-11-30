---
name: screenshot
description: "Screenshot the app with a seeded Score Sheet in headless Chrome. Use to check a UI or CSS change by eye, reproduce a layout bug from a user's screenshot, or run and see the app."
---

One command builds the site, seeds a Score Sheet through the app's own auto-save, and writes a PNG per viewport width:

```sh
npm run screenshot -- --balls '[[0,1,2,3],[4],[2]]' --widths 390,1000 --out <scratchpad>/shots
```

- `--balls` is the Balls bowled in order, each a list of pin indices knocked down, the same shape the tests use. Bowl as many as it takes to put the marks you are checking on screen.
- The PNGs are cropped to the Games area at 3× scale. Add `--page` for the whole page; `--variant ten-pin` for ten-pin. `npm run screenshot -- --help` lists every option.

Read each PNG and check the change at every width, both the narrowest Frame (wide viewport, one row of ten) and a phone. A mark touching or crossing its box's edge is a failure, even when it is still readable.
