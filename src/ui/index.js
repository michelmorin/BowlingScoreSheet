// UI: renders the Score Sheet and turns taps into state changes.
// The only layer that touches the DOM. Build nodes with
// createElement/textContent, never innerHTML (ADR-0002). Rebuilt in #3.

export function mount(root) {
  const heading = document.createElement('h1');
  heading.textContent = 'Bowling Score Sheet';
  root.replaceChildren(heading);
}
