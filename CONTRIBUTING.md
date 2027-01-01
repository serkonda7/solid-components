# Contributing

- New component: export from `src/index.ts`, style in `src/styles.css`, demo in
  `examples/pages/` (register in `examples/App.tsx`), document in `docs.md`.
- Never edit `dist/`. No new runtime deps.
- CSS vars need fallbacks; don't set `color-scheme`.
- Run `bun install --frozen-lockfile` and `bunx playwright install chromium` to set up.
- Run `bun run lint:ci`, `bun run typecheck`, `bun run test`, and `bun run build`
  to match CI. Run `bun run test src/combobox.test.tsx` to focus on one file.

## Gotchas

DataTable:
- Unwrap reactive props with `read()`.
- TanStack state derives from props; no TanStack type is public.
- Column sizing is local state. Column definitions accept CSS lengths.
  Report pixel widths through `onColumnWidthsChange` when a resize drag ends,
  on keyboard resize or autofit, and when applying a layout. Reset emits `{}`.

FilterTable: both tab panels stay mounted to keep table state.

Filters: `createFilters` (`src/filters/state.ts`) holds all state; the components
and `FilterTable` only render it. Their CSS must not depend on a `.filter-table`
ancestor.
