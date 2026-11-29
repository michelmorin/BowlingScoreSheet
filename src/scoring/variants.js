// Each Variant, defined once; scoring, state, storage and the UI read it
// from here (through scoring/index.js outside scoring/).
// `pinValues` lists each pin's value by position: five-pin left to right,
// ten-pin pins 1–10. `mostBallsPerFrame` is the most Balls any Frame can
// take: a tenth Frame of Strikes.
export const VARIANTS = {
  'five-pin': { pinValues: [2, 3, 5, 3, 2], ballsPerFrame: 3, framesPerGame: 10, mostBallsPerFrame: 3 },
  'ten-pin': { pinValues: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], ballsPerFrame: 2, framesPerGame: 10, mostBallsPerFrame: 3 },
};

// The Variant a new Score Sheet starts with.
export const DEFAULT_VARIANT = 'five-pin';

export const sum = (values) => values.reduce((a, b) => a + b, 0);

// What all of a Variant's pins are worth together: 15 in five-pin, 10 in ten-pin.
export const allPins = (variant) => sum(VARIANTS[variant].pinValues);
