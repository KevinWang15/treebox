# Changelog

## Unreleased

## 0.6.0 - 2026-12-23

- Restore the `0.5.0` default of painting single-child layers beneath their
  parent veil when unconfigured.
- Add `style.previewSingleChild` (default `true`). Passing `false` skips
  same-bounds single-child veils and peeks directly through to the first
  subdividing layer (and omits intermediate single-child fading veils during
  multi-level zoom transitions).

## 0.5.1 - 2026-12-23

- Avoid stacking same-bounds single-child labels and veils behind their parent
  at rest, on hover, and during multi-level zoom transitions; peek directly
  through single-child chains to the first subdividing layer instead.
- Keep `parts` painted when `repaint()` redraws a leaf reached via `zoomTo()`.

## 0.5.0 - 2026-12-01

- Add `wheelZoom` constructor option (default `true`). Passing `wheelZoom: false`
  omits the non-passive canvas `wheel` listener so scrolling over a zoomed
  treemap scrolls the page instead of zooming out or retracing zoom history.

## 0.4.0 - 2026-11-13

- Add `parts` to an item: a list of `{ weight, color }` that splits its block
  along its longer side, each part as long as its share of the weight, to show
  what the block is made of. Parts are drawn on the level in front; zooming in
  fades a block's parts into its children's.

## 0.3.0 - 2026-10-21

- Add `zoomTo(item, { animate })` for zooming straight to any item, or back to
  the top with `null`, so a treemap can follow navigation outside it. It
  animates through every level in between, and its zoom event's direction is
  `"to"`.

## 0.2.0 - 2026-10-20

- Add a `style` option and `setStyle()` for gaps, corner radius, label font,
  size range, color, outline, alignment and padding, and hover appearance.
  The defaults keep the previous look.
- Breaking: the `BOX_MARGIN` field is replaced by `style.gap`. The default gap
  of 2 matches the old margin of 1 on each side.
- Add an `open` event, fired by Ctrl/Cmd-click or Shift+Enter on a block,
  for opening a detail view without zooming.

## 0.1.5 - 2026-08-26

- Queue a stationary click made during a zoom transition and replay it against
  the next level after the animation settles.

## 0.1.4 - 2026-08-26

- Allow consecutive stationary clicks to keep zooming after each transition
  settles.
- Cull offscreen nodes, cache label layout, and avoid resetting unchanged
  canvas backing stores during repaints.
- Cache canvas geometry per animation frame and use a spatial hit-test index
  for large sibling layers.
- Reduce large-layer layout work with one stable sort, normalized prefix sums,
  and range partitioning; add repeatable performance benchmarks.

## 0.1.3 - 2026-08-26

- Harden pointer, touch, wheel, and keyboard navigation, including rapid and
  interrupted zoom transitions.
- Improve accessibility, responsive layout, high-DPI rendering, and label
  readability in the interactive demo.
- Validate hierarchy data, colors, event handlers, and zoom viewports before
  mutating or rendering state.
- Export the TreeBox constructor directly for CommonJS and browser-global
  consumers while preserving the legacy `.default` alias, and trim the
  published package payload.
- Replace the legacy Create React App toolchain with Vite and Vitest, update the
  demo to React 19, standardize reproducible installs on npm, and resolve all
  dependency audit findings.
