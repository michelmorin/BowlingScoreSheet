// Each Variant's presentation in the UI (issue #21): its rules live in
// scoring/, so the UI keeps only what it shows for them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VARIANTS } from '../src/scoring/index.js';
import { VARIANT_VIEWS } from '../src/ui/variants.js';

const isText = (value) => typeof value === 'string' && value.trim() !== '';

test('every Variant has a UI presentation, and every presentation a Variant', () => {
  assert.deepEqual(Object.keys(VARIANT_VIEWS).sort(), Object.keys(VARIANTS).sort());
});

test('every Variant is shown with a name, a pin image and one label per pin', () => {
  for (const [variant, view] of Object.entries(VARIANT_VIEWS)) {
    assert.ok(isText(view.name), `${variant} name`);
    assert.ok(isText(view.image), `${variant} image`);
    assert.ok(view.width > 0 && view.height > 0, `${variant} image size`);
    assert.equal(view.pinNames.length, VARIANTS[variant].pinValues.length, `${variant} pin labels`);
    assert.ok(view.pinNames.every(isText), `${variant} pin labels`);
  }
});
