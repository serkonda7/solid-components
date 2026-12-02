# Contributing

- New component: export from `src/index.ts`, style in `src/styles.css`, demo in
  `examples/pages/` (register in `examples/App.tsx`), document in `docs.md`.
- Never edit `dist/`. No new runtime deps.
- CSS vars need fallbacks; don't set `color-scheme`.
- Checks: the gates in `.github/workflows/ci.yml`. Tests need Chromium
  (`bunx playwright install chromium`).

## Gotchas

DataTable:
- Unwrap reactive props with `read()`.
- TanStack state derives from props; no TanStack type is public.
- Column sizing is local state (widths may be CSS lengths); `onColumnWidthsChange`
  fires only after a drag ends.
- `fitColumn` measures offscreen clones; clear `extraWidth` first.
- Keep the fixed-width `.data-table-sort-indicator` so headers don't resize.
- Compare saved layouts only via `normalizeLayout`.
- Customizer panel and layout menu share the `popup` signal and its document
  listeners.

FilterTable:
- `match`/`getSearchText` run in memoized row models: signals read there don't
  re-filter.
- `q` is reserved for the quick search.
- Both tab panels stay mounted to keep table state.

Combobox:
- Options and chip buttons `preventDefault` on `mousedown` so blur doesn't close the
  list; sortable chips must not, or native drag won't start.
- `dragend` only resets; reorder on `drop` (Chrome reports `dropEffect: none`).

SegmentedControl: after `onChange`, reset every `checked` from `value`.

ColorInput: keep the typed draft until blur; don't write back normalized values.
