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

FilterTable: both tab panels stay mounted to keep table state.
