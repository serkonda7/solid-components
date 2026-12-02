# Agent instructions

- `docs.md`: consumer API guide, shipped in the npm package. Update it with every
  public API or behavior change.
- `CONTRIBUTING.md`: workflow, invariants, and checks. Read it before editing `src/`.

## Tabler icons

- Only named imports from the package root: `import { IconX } from '@tabler/icons-solidjs'`.
  No namespace imports or deep paths.
- Every Vite/Vitest config serving icon code needs `tablerIcons()` (`src/vite.ts`)
  before `solid()`, or Vite loads all ~6000 icon modules. The plugin errors instead
  of falling back, so keep imports plain and named.
