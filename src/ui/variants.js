// How the UI presents each Variant: its name, its pin labels, and the pin
// image drawn on its deck with that image's width and height. The Variant's
// rules (pin values, Balls per Frame, ...) are in scoring/.
//
// Images are referenced with new URL(..., import.meta.url), which Vite
// bundles like an import and Node can still load, so tests can check this
// table.

export const VARIANT_VIEWS = {
  'five-pin': {
    name: 'Five-pin',
    pinNames: ['Left 2', 'Left 3', 'Head pin', 'Right 3', 'Right 2'],
    image: new URL('../assets/five-pin.gif', import.meta.url).href,
    width: 155,
    height: 335,
  },
  'ten-pin': {
    name: 'Ten-pin',
    pinNames: Array.from({ length: 10 }, (_, index) => (index === 0 ? 'Head pin' : `Pin ${index + 1}`)),
    image: new URL('../assets/ten-pin.png', import.meta.url).href,
    width: 512,
    height: 1733,
  },
};
