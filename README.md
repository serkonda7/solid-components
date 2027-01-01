# @serkonda7/solid-components
[![CI][ci-badge]][ci-status]
[![npm version][npm-badge]][npm-link]
[![npm updated and downloads][npm-date-dl-badge]][npm-link]

Reusable components for [SolidJS](https://www.solidjs.com/).

**[Live examples](https://serkonda7.github.io/solid-components/)**


## 📦 Installation
```sh
bun install @serkonda7/solid-components solid-js
```


## 🚀 Usage
```tsx
import { DataTable } from '@serkonda7/solid-components'
import '@serkonda7/solid-components/styles.css'

<DataTable
  rows={items}
  getRowId={(item) => item.id}
  columns={[{ key: 'name', label: 'Name', getValue: (item) => item.name }]}
/>
```

If your app imports `@tabler/icons-solidjs` itself, add the bundled Vite plugin
before `solid()`. Without it, dev mode loads all ~6000 icon modules:

```ts
import { tablerIcons } from '@serkonda7/solid-components/vite'

export default defineConfig({ plugins: [tablerIcons(), solid()] })
```

These components are available:
- `DataTable` - generic table with optional sorting, actions, loading and empty states, column customizer, resizable columns, sticky header and actions, and server-side pagination.
- `FilterTable` - `DataTable` with filtering: quick search, a grouped filter form, and removable filter pills.
- `createFilters` with `FilterDialog`, `FilterForm`, `FilterSearch`, `FilterPills` and `SavedFilterPicker` - the same filtering around any list, without a table.
- `Combobox` - searchable, accessible dropdown with keyboard navigation, option icons and previews, detail columns, and an optional "Add …" entry.
- `MultiCombobox` - searchable multi-select with removable chips and optional drag reordering.
- `DropdownMenu` - button that opens a menu of actions, with keyboard navigation, icons, headings and separators.
- `ColorInput` - hex color input with a native color picker swatch.
- `Modal` - controlled modal dialog with focus trapping and restore, a close button, Escape and backdrop-click closing.
- `NavSidebar` and `NavSidebarToggle` - grouped navigation with collapsible sections and an icon rail.
- `Pill` - compact label with optional click and remove actions.
- `SegmentedControl` - single choice among a few options as joined buttons, on native radio inputs.
- `SearchBar` - search input with clear button and a global Ctrl/Cmd+K focus shortcut.

For the full API, see [docs.md](docs.md). To contribute, see [CONTRIBUTING.md](CONTRIBUTING.md).


## 📜 License
This repo is licensed under the [MIT License](LICENSE.txt).


[ci-badge]: https://github.com/serkonda7/solid-components/actions/workflows/ci.yml/badge.svg
[ci-status]: https://github.com/serkonda7/solid-components/actions/workflows/ci.yml
[npm-badge]: https://nodei.co/npm/@serkonda7/solid-components.png?style=shields&data=v&color=blue
[npm-date-dl-badge]: https://nodei.co/npm/@serkonda7/solid-components.png?style=shields&data=u,d&color=blue
[npm-link]: https://www.npmjs.com/package/@serkonda7/solid-components
