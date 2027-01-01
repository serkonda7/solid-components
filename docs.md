# solid-components docs

Consumer guide; covers behavior the types don't show. Prop types: the `*Props`
exports in `dist/index.d.ts`. Examples: `examples/pages/` in the repo.

All components: `class` is added to the root element; `*Label` props replace
default English texts (defaults in parentheses).

## DataTable

The caller handles fetching and navigation. Props typed as `T | Accessor<T>`
accept either a value or a getter. Cells use `getCell(row, column)`, falling back
to `column.getValue(row)` and then `null`. A column key alone leaves the cell blank.

Browsers with scroll-state container queries show a shadow on each side with more
columns to scroll into view; with `stickyActions`, at the pinned column's edge. Set `--scroll-edge-shadow` to customize the color
(default `light-dark(#0003, #0009)`, shared with SegmentedControl).

```tsx
<DataTable
  rows={items}
  getRowId={(item) => item.id}
  columns={[{ key: 'name', label: 'Name', sortable: true }]}
  defaultSort={{ key: 'name', direction: 'asc' }}
  getCell={(item, column) => column.key === 'name' ? item.name : null}
/>
```

- Columns: `ariaLabel` (customizer and resize handle name), `class` (on `th` and
  `td`), `width`/`minWidth`/`maxWidth` (px number or CSS length).
- Column `header()` replaces `label` in the header cell (e.g. an icon or `title`);
  `label` still names the column in the customizer and to assistive technology.
- Header groups: adjacent visible columns with the same `headerGroup` key share a
  cell (`.data-table-header-group`) in a row above theirs (`.data-table-header-group-row`),
  showing `headerGroupLabel(key)` (default: the key). Columns without a key get an
  empty cell (`.data-table-header-group-empty`). With `stickyHeader`, only the
  column header row sticks.
- Footer: a `<tfoot>` row shows when any visible column has `footer()`.
- `rowActions(row)` adds a trailing actions column (`actionsLabel`: `Actions`).
- `toolbar` renders before the "Columns" button.
- Empty state: `emptyContent` (`No results.`) when not loading and `empty`
  (default: `rows` is empty).
- No row selection: render checkboxes in `getCell`, keep ids yourself.

### Sorting
`sortable: true` headers cycle `asc` → `desc` → unsorted.
The whole sortable header cell activates sorting except for the resize handle.

- Uncontrolled: sorts `rows` from `defaultSort`, by `column.sortValue(row)`, else
  `row[key]`. Numbers and `Date`s compare natively, the rest via `localeCompare`
  (`numeric: true`); `null`/`undefined` first.
- Controlled (`sortKey` or `sortDirection` set): you sort `rows`, and handle
  `onSort(key)` (you cycle) or `onSortChange(sort | undefined)`.
- `onSortClear` fires on reaching unsorted. Callbacks fire in both modes.

### Column customizer
`showColumnCustomizer` adds a "Columns" dialog: checkboxes, reorder by drag or
Alt+ArrowUp/Down, and the actions "Show all" (`aria-disabled` while every column is
shown), "Fit widths" (with `resizableColumns`) and "Reset". `Reset` restores default
visibility and order and clears widths.

- Per column: `toggleable: false` (always shown), `defaultVisible: false`.
- Visibility: `defaultVisibleColumns`, or `visibleColumns` + `onVisibleColumnsChange`.
- Order: `defaultColumnOrder`, or `columnOrder` + `onColumnOrderChange`.
- Unknown keys are ignored; missing columns are appended.
- `storageKey` persists uncontrolled visibility in `localStorage` under that exact
  key (add an app prefix, e.g. `'myapp:columns:customers'`); `Reset` removes it.
- Texts: `columnCustomizerLabel`, `columnCustomizerTitle`,
  `columnCustomizerShowAllLabel`, `columnCustomizerResetLabel`,
  `columnCustomizerFitLabel`.

### Saved layouts
`savedLayouts` (`{ name, layout }[]`, even `[]`) + `onSavedLayoutsChange` add an
arrow beside "Columns" (needs `showColumnCustomizer`). Its menu lists the layouts as
`menuitemradio` (the one equal to the current layout checked), then "Save layout…"
(a name form). Opening it closes the column panel and vice versa.

- `DataTableLayout`: `{ visibleColumns, columnOrder, columnWidths? }`: visible
  toggleable keys, all keys in order, rounded pixel widths of visible columns (`{}`
  while automatic). Excludes sorting.
- Picking a layout applies it through the usual setters (`on*Change` fire,
  `storageKey` saves); columns without a width are fitted.
- The `layout` prop applies a layout whenever a new value arrives (not strict
  control). `FilterTable` uses it for saved filters.
- Saving replaces a same-named entry in place; persisting and deleting are up to you.
- Keyboard: ArrowDown/Up on the arrow opens on the checked (else first/last) item;
  arrows wrap, Home/End jump, Escape closes, Tab closes. Focus returns to the arrow.
- Texts: `savedLayoutsLabel`, `saveLayoutLabel`, `layoutNameLabel`, `cancelLabel`.

### Column widths
`resizableColumns` adds handles: drag, ArrowLeft/Right, double-click/Enter to fit.
With `showColumnCustomizer`, its panel also gets a "Fit widths" button that fits every
visible column to its content, plus up to 12px each if the container has room.

- `onColumnWidthsChange` reports pixel widths once at the end of a resize drag,
  after each keyboard resize or autofit, and when a layout is applied. Reset
  reports `{}`. Restoring `columnWidths` directly does not trigger the callback.
- `columnWidths` restores and may arrive after mount; each value replaces the
  widths, `{}` means automatic. Not strict control. Unset columns fit their content.
- Restored widths ignore `minWidth`/`maxWidth`.

### Display and loading
- `columnLines`: vertical lines between columns (`--data-table-column-line`).
- `stickyHeader`: scrolls inside a viewport capped at `--data-table-max-height` (`80dvh`).
- `stickyActions`: pins the actions column right.
- Sticky cells are opaque: set `--data-table-bg` and `--data-table-header-bg` to
  your surface; keep `--data-table-row-hover-bg` opaque with `stickyActions`.
- `loading` without rows shows `skeletonRows` (5) skeletons; with rows, a status
  below them. `loadingContent` replaces both.

### Row groups
`groupBy(row)` splits rows into collapsible groups, each a `<tbody>` with a
heading row (`.data-table-group-row`, `--data-table-group-bg`).

- `groupLabel(key, rows)`: heading content (default: the key).
- `groupOrder`: key order; unlisted groups follow in row order, empty ones hide.
- `defaultGroupOpen(key, rows)`: initial state (default open); toggles persist per
  key while mounted.
- Sorting applies within groups.

### Pagination
Server-side only: `rows` is the current page.

```tsx
<DataTable
  rows={pageRows}
  columns={columns}
  getRowId={(item) => item.id}
  sortKey={() => sort()?.key}
  sortDirection={() => sort()?.direction ?? 'asc'}
  onSortChange={(next) => { setSort(next); setPaging({ ...paging(), page: 1 }) }}
  pagination={() => ({ ...paging(), rowCount: total(), pageSizeOptions: [25, 50, 100] })}
  onPaginationChange={setPaging}
  loading={loading}
/>
```

- `page` is 1-based; `rowCount` is the total.
- `onPaginationChange({ page, pageSize })` only reports; update `pagination`. A
  page size change reports page 1.
- Use controlled sorting. Resetting the page after sort/filter changes is up to you.
- With `FilterTable`, set `manualFiltering`.
- No `pageSizeOptions` hides the select. Texts: `paginationLabels` (`navigation`,
  `previous`, `next`, `pageSize`, `range(first, last, rowCount)`).

## FilterTable

`FilterTable` accepts `DataTable` props except `toolbar`, which it supplies itself.
`class` applies to the outer wrapper. The Results and Filters panels stay mounted
when you switch tabs, preserving the table's sort and column state.
Applying or resetting the form returns focus to the Results tab and brings it into view.
At 640px and below, the tabs share a row with the icon-only column customizer
when space allows. Longer labels can wrap onto another row. At 360px and below,
the Filters tab drops its icon.

```tsx
const filters: FilterTableFilter<Device>[] = [
  { key: 'name', label: 'Name', type: 'text' },
  { key: 'site', label: 'Site', type: 'select', group: 'Location', options: siteOptions },
  { key: 'active', label: 'Active', type: 'boolean', getValue: (d) => d.status === 'active' },
  { key: 'ports', label: 'Ports', type: 'number-range' },
  { key: 'seen', label: 'Last seen', type: 'date-range' },
]

<FilterTable rows={devices} columns={columns} filters={filters} getRowId={(d) => d.id} />
```

### Filters
Values come from `getValue(row)`, else `row[key]`; `match(row, value)` replaces the
built-in matching. Signals read in `match`, `getValue` and `getSearchText` re-filter.
Form edits apply on "Search"/Enter; "Reset" keeps the quick search.

- `text`: case-insensitive substring.
- `select`: a `MultiCombobox`; matches any picked value; row values may be arrays;
  `options` default to distinct row values.
  `multiple: false` allows a single choice: a `Combobox` without is/is-not picker,
  whose value is a string.
- `text` takes an `inputMode` for on-screen keyboards, e.g. `'decimal'`.
- `boolean`: against `Boolean(value)`.
- `number-range` / `date-range`: string `min..max`, either bound optional (`10..`,
  `..20`), inclusive. `parseFilterTableRange(value)` → `{ min, max }`.
  `formatValue(bound)` formats bounds in pills.
- Dates: `YYYY-MM-DD`, compared by local day; rows may hold a `Date`, timestamp, or
  date string; rows without one never match. Bounds may be relative (`today`, `-7d`,
  `+2w`, `-3m`, `+1y`; months clamp), resolved by `resolveFilterTableDate(bound, now?)`.
  `presets` (`{ label, value }[]`, default `FILTER_TABLE_DATE_PRESETS`, `[]` hides)
  offer quick picks; pills show the preset label.
- Exclusion: `select` values prefixed `!` exclude. A row matches with any included
  value (or none given) and no excluded one. The form's is/is-not picker prefixes
  all values (`exclude: false` hides it). `parseFilterTableSelect(values)` →
  `{ include, exclude }`.
- `empty: true` adds a "None" choice to `select`/`boolean`: `FILTER_TABLE_EMPTY`
  matches rows without a value (`null`, `undefined`, blank, `[]`), `!` + it rows
  with one. All types honor it via `filterValues`; custom `match` gets it as is.
- `validate(value, values)` returns an error or `undefined`. Applying and saving the
  form check every filter: errors show below their fields and block both. `value` is
  `undefined` while inactive; `values` are all of the form's, to check filters together.
  Errors wait for the first attempt, then follow the edits. Pills, the quick search,
  `filterValues` and picking a saved filter in the Results tab are not checked.
- `disabled(values)` disables the field; it is then neither validated, applied nor saved.
- `clearKeys`: keys of filters cleared together with this one, e.g. a radius with its place.
- `formatPill(value, values)` returns the whole text of an applied item's pill; `null`
  shows none. A filter without a pill isn't counted.

### Quick search
- Matches rows whose `getSearchText(row)` (default: column values) contains every
  word, case-insensitive. `quickSearch={false}` hides it.
- `quickSearchDebounce` ms (300 with `manualFiltering`, else 0); Enter applies now.
- `/` focuses it unless typing elsewhere or a dialog is open; Escape in the empty
  input leaves. `quickSearchShortcut` changes the key (`false` disables);
  `quickSearchShortcutLabel` sets the hint, hidden on `(pointer: coarse)`.
- Tab in it jumps to the first focusable element in the rows, skipping the
  toolbar and header controls (Shift+Tab reaches them); with `manualFiltering`
  it waits for the rows of a search still loading.
- `onSearchCommit(text)`: return `true` to handle the text yourself (e.g. open a
  record by its number); it stays in the box and isn't applied as `q`. Enter calls
  it again.

### State
- `FilterTableValues`: `{ [filterKey]: string | string[], q }`, the quick search
  under `q` (reserved: a filter keyed `q` throws), inactive filters omitted (maps
  onto URL params). `defaultFilterValues`, or `filterValues`;
  `onFilterValuesChange` always fires.
- `filterStorageKey` persists applied filters (not the quick search) in
  `localStorage` under that exact key, restored on mount instead of
  `defaultFilterValues`. Also works controlled: restored values are emitted once
  via `onFilterValuesChange` before effects run. `restoreFilters={false}` skips
  restoring (e.g. deep links).
- `manualFiltering` passes `rows` through for server-side filtering. Derived
  `select` options then accumulate over loaded rows; pass `options` for the full list.
- Results badge: `totalCount`, else `pagination.rowCount`, else rows shown.

### Saved filters
- `savedFilters` (`{ name, values, layout? }[]`, even `[]`) + `onSavedFiltersChange`.
  Saving replaces a same-named entry in place; persisting is up to you. Return a
  promise to save asynchronously; saving and confirming a deletion are disabled while it is
  pending. Returning `false`, or a promise that resolves to it or rejects, keeps the
  name form open; report the error yourself.
- `normalizeSaved(values)` is applied to stored values before they are compared,
  loaded or applied, e.g. to migrate old keys.
- Results tab: a picker applies a saved filter. Changing the applied values keeps it
  selected, marked `changedLabel` (a dot up to 640px wide); picking it again restores it.
- Filters tab: a picker loads a saved filter into the form without applying it (the
  applied one is preselected). The save button next to it ("Save changes", disabled
  until something changed) stores the form's values in the loaded filter and keeps its
  layout; "Save as new" below the form asks for a name. A hint shows when the
  name is taken: saving then replaces that filter, e.g. to change its layout.
- Up to 640px wide, the form's reset button shows only its icon. So does the "Columns"
  button, which moves up beside the tabs while the Results tab is open.
- The trash button deletes the loaded filter and keeps its values in the form. Each
  entry of the picker's list has one too (or the Delete key), which deletes it without
  loading it. Both ask first, so don't confirm again in `onSavedFiltersChange`.
- `savedFilterNameMaxLength` limits the length of typed names.
- The quick search is saved along with the filters, or alone. Clearing or resetting the filters
  also clears the search if the applied saved filter has one.
- With `savedLayouts`, saving also picks a layout by name, applied with the filter
  (unknown names ignored).

### Texts
Pass `labels` (`FilterLabels`, all optional, English defaults, reactive):
`quickSearch`, `quickSearchShortcut`, `results`, `filters`, `apply` (`Search`), `reset`,
`clearAll`, `any`, `yes`, `no`, `from`, `to`, `savedFilters`, `save`, `saveChanges`,
`saveNew`, `changed`, `saveName`, `replaceSavedFilterHint`, `saveLayoutChoice`,
`noLayout`, `cancel`, `clearSavedFilter`, `deleteSavedFilter`,
`deleteSavedFilterQuestion(name)`, `delete`, `remove`, `is`, `isNot`, `condition`,
`none`, `custom` (`Custom range`), `removeFilter`, `appliedFilters`,
`showResults(count)`, `close`.

The flat props (`quickSearchLabel`, `resultsLabel`, … `deleteLabel`, plus
`replaceSavedFilterHint` and `deleteSavedFilterQuestion`) are deprecated; they still
win over `labels`.

Unset fields stay blank unless the filter has a `placeholder`; `any` (`Any`) only
names the clearing entry of boolean and single-choice lists.

## Filters without a table

The state and parts behind `FilterTable`, for lists, cards or maps. Filters, values,
texts and saved filters work as above.

```tsx
const state = createFilters<Place>({ filters, rows: places, mode: 'live' })

<FilterSearch state={state} />
<SavedFilterPicker state={state} />
<FilterDialog state={state} resultCount={() => state.filteredRows().length} />
<FilterPills state={state} />
<For each={state.filteredRows()}>{(place) => <PlaceCard place={place} />}</For>
```

### `createFilters(options)`
Call it inside a component or root. Options are read like props, so getters keep them
reactive (don't spread them). `FilterTable`'s props under these names:
`filters`, `rows`, `manualFiltering`, `getSearchText` (default: all row values),
`labels`, `savedFilters`, `onSavedFiltersChange`, `normalizeSaved`,
`savedFilterNameMaxLength`, `onSearchCommit`.
Renamed:

| option | `FilterTable` prop |
| --- | --- |
| `values`, `defaultValues`, `onValuesChange` | `filterValues`, `defaultFilterValues`, `onFilterValuesChange` |
| `storageKey`, `restore` | `filterStorageKey`, `restoreFilters` |
| `searchDebounce` | `quickSearchDebounce` |

Also `onSavedFilterApplied(savedFilter)`, e.g. to apply its `layout`, and `mode`:

- `submit` (default): the form applies on its button or Enter.
- `live`: edits apply at once, text and range inputs on change or Enter. An invalid
  field keeps its applied value and shows its error. Loading a saved filter in the
  form applies it. The form has no apply button.

The returned `FilterState` has `values`, `setValues`, `setValue`, `filteredRows`,
`count`, `pills`, `search` and `saved`, to build your own parts.

### Components
All take `state`.

- `FilterSearch`: the quick search. `shortcut` (`/`, `false` disables), `ref`,
  `onInput(text)`, `onTab(event)`.
- `SavedFilterPicker`: applies and clears saved filters; renders nothing without any.
- `FilterPills`: removable pills and "Clear all"; renders nothing without any.
- `FilterForm`: the grouped form with saving, loading and deleting saved filters.
  `layouts` (names offered when saving), `onApply`, `onReset`,
  `onSavedFilterDeleted` (move the focus; default: the apply button, in `live` mode
  the reset button). Not called after deleting from the picker's list while other
  filters are left: the picker keeps the focus.
  At 640px and below, the actions stick to the bottom while the fields scroll,
  including in `FilterDialog`, except in `live` mode, where its own footer stays in view. Set `--filter-table-actions-bg` to an opaque color
  to override the footer background (defaults to `--filter-table-bg`, then `--surface`; in the dialog to `--modal-bg`).
- `FilterDialog`: a button with the applied count, opening `FilterForm` in a `Modal`.
  Opening focuses the first field.
  - `submit`: applying or "Reset" closes it.
  - `live`: a footer button closes it, reading `showResults(count)` with
    `resultCount` (number or accessor), else `close`;
    it stays open while a field is invalid. Escape applies what was typed.
  - `layouts`, `class` (the button), `iconOnlyOnNarrow` (hides its label up to
    640px; the accessible name stays). `--filter-table-dialog-width` (`44rem`).

## Combobox

Searchable single-select. Renders only the control: use `<label for={id}>` or
`ariaLabel`.

```tsx
<Combobox
  id="site"
  value={siteId()}            // '' = nothing / the empty entry
  onChange={setSiteId}        // omit for read-only
  options={sites().map((s) => ({ value: s.id, label: s.name, detail: s.region, icon: IconMapPin }))}
  emptyLabel="None"           // optional leading '' entry
  onOpen={refetchSites}       // every open
  onAdd={(query) => navigate(`/sites/add?name=${encodeURIComponent(query)}`)}
  addLabel="Add Site"
/>
```

- Typing searches labels and detail cells for a case-insensitive substring.
  Arrow keys wrap through the list. Enter picks the highlight. Tab picks it
  and moves focus, skipping the add action. Escape closes the list and keeps
  an enclosing dialog open.
- Option values can be numbers or strings. Pass the selected value as a string.
  `onChange` receives a string, and omitting it makes the control read-only.
- `onReselect()` is called instead of `onChange` when the selected option is picked again.
- Alt+ArrowDown opens and Alt+ArrowUp closes the list. Home/End jump to the
  first/last entry while the search is empty, else they move the caret.
- Option `disabled: true` lists it without letting it be picked; arrow keys skip it.
- `name` submits the value with forms (`MultiCombobox`: one entry per value).
- `invalid` sets `aria-invalid` and the `--combobox-invalid` border; validating and
  showing the error text (linked by `describedBy`) are up to you.
- `autofocus` focuses the input on mount. `describedBy` sets `aria-describedby`.
- The open list and the preview are popovers in the top layer: no ancestor's
  `overflow` clips them. The list follows the input on scroll. It opens above
  when less than 200 px is available below and there is more room above.
  The list is as wide as the input; with `detail` it grows to fit its columns, up to
  the viewport's edges, where cells get an ellipsis. To size it yourself, use
  `--combobox-anchor-width` (the input's width); `%` sizes refer to the viewport.
- `detail` accepts one `ComboboxDetail` or a readonly array of them. Each cell
  can be a string or `{ text, icon? }`. Array entries align in columns across
  options. Use `''` to leave a cell empty.
- `onAdd` pins an add entry last; gets the trimmed search text.
- `onDeleteOption(value)` adds a delete button to every option but the empty entry
  (single-select only), with the tooltip `deleteOptionLabel(label)` (`Delete <label>`).
  Delete does the same for the highlighted option while the caret is at the end of the
  search text. The list closes; confirming and removing the option are up to you.
- Option `icon`: any `Component<{ size?: number }>`. `preview`: a `Component` shown
  beside the list while highlighted, `aria-hidden`: on the right, else on the left,
  else below or above where it fits the viewport. `previewAtCursor` shows it at
  the mouse instead.
- Also `required`, `disabled`. The value is mirrored in the input's `data-value`.
- Texts: `placeholder` (defaults to `emptyLabel`; `''` blanks the input but keeps
  the empty entry), `searchLabel` (`Search`), `noMatchesLabel`
  (`No matching objects`), `addLabel` (`Add`).
- `freeText`: any text is the value, the options are suggestions. Typing calls
  `onChange(text)`; the list filters by the typed text and hides when nothing
  matches unless the add action is available. Typing clears the highlight, so
  Enter and Tab keep the text until you highlight a suggestion.
  Picking a suggestion passes its value as a string. `emptyLabel` is ignored.

### Searching on a server

`onSearch(query)` hands the search to you: put the matches into `options`, which are then
shown unfiltered. Works the same in `MultiCombobox`.

```tsx
const [query, setQuery] = createSignal('')
const books = useQuery(() => ({
  queryKey: ['books', query()],
  queryFn: () => searchBooks(query()),
  enabled: query() !== '',
}))

<Combobox
  value={bookId()}
  onChange={setBookId}
  onSearch={setQuery}
  minSearchLength={2}
  options={(books.data ?? []).map((b) => ({ value: b.id, label: b.title }))}
  loading={books.isFetching}
  error={books.isError ? 'Search failed' : undefined}
  selectedOptions={[{ value: book.id, label: book.title }]}
/>
```

- It gets the trimmed text `searchDebounce` ms (200) after the last key, and `''` at once
  when the text is cleared or too short, after a pick in `MultiCombobox`, and when the list
  closes. It is not called for the initial `''`.
- Ignore answers to older texts, e.g. by having the text in the query key as above.
- Until the pause is over and while `loading`, the options are hidden and Enter and Tab pick
  nothing, so nobody picks a result of the previous text.
- `minSearchLength` (0): shorter texts show `minSearchLabel` (`Type at least <n> characters`).
- `loading` shows `loadingLabel` (`Searching…`) and `error` its text in place of the
  options. Both also work without `onSearch`.
- `selectedOptions` label a stored value that `options` lack. Options picked from a result
  are remembered while mounted.
- With `freeText`, these texts don't open the list on their own.

### MultiCombobox

`MultiCombobox` shares `ComboboxBaseProps` with `Combobox`. It takes
`values: string[]` in selection order and an optional `onChange(values)`.
Omit the callback for read-only chips. The single-select props `value`,
`emptyLabel` and `freeText` are unavailable.

Picks become removable chips and leave the list, which stays
open. Backspace in the empty search removes the last chip. Tab adds the highlighted
option only if it was typed or arrowed to since the last pick, then closes the list.

- On coarse pointers, chip remove buttons have a minimum target size of 2rem × 2rem.
- `sortable`: chips can be dragged to reorder.
- `chipStart(value, index)`: content at the start of each chip.
- Chips show the option's details muted after the label.
- `removeLabel(label)` (`Remove <label>`).

```tsx
<MultiCombobox
  id="tags"
  values={tagIds()}
  onChange={setTagIds}
  options={tags().map((t) => ({ value: t.id, label: t.name }))}
  placeholder="Any"
/>
```

## SearchBar

Controlled search input with a clear button and global Ctrl/Cmd+K focus.

```tsx
<SearchBar value={query()} onInput={setQuery} ariaLabel="Search books" />
```

- Escape clears a filled input without closing an enclosing dialog; the clear button
  returns focus to the input.
- `shortcutKey` changes the key (`false` disables). `shortcutLabel` sets the hint,
  hidden on `(pointer: coarse)`.
- Texts: `ariaLabel` (`Search`), `placeholder` (`Search…`), `clearLabel` (`Clear search`).

## SegmentedControl

Controlled single choice shown as joined buttons, on native radios (arrow keys,
form submission via `name`, generated if omitted).

In the single row layout, browsers with scroll-state container queries show a shadow
where more options are offscreen. Set `--scroll-edge-shadow` to customize its
color (default `light-dark(#0003, #0009)`). The grid has no scroll shadows.

```tsx
<SegmentedControl
  ariaLabel="View"
  options={[
    { value: 'list', label: 'List', icon: IconList },
    { value: 'grid', label: 'Grid', icon: IconLayoutGrid, iconOnly: true },
  ]}
  value={view()}
  onChange={setView}
/>
```

- Options: `icon`, `iconOnly` (label becomes `aria-label` and `title`), `badge`
  (count or tag after the label, e.g. `badge: 12`; part of the accessible name;
  styled via `--segmented-control-badge-bg` / `-color`), `disabled`.
  Group: `ariaLabel` or `labelledBy`, `disabled`.
- A `value` matching no option selects none.
- Overflow scrolls horizontally. `layout="grid"` instead wraps equal columns of at
  least `--segmented-control-min-width` (`6rem`); truncated labels get a tooltip.

## Pill

Small rounded label for tags, statuses or applied filters. Static unless given
`onClick` (the content becomes a button) or `onRemove` (adds a trailing × button).

```tsx
<Pill icon={IconTag} onRemove={() => removeTag(tag)}>{tag}</Pill>
```

- `variant`: `accent` (default) or `neutral`. Also `icon`, `title`, `disabled`.
- The remove button's name is `removeLabel` (`Remove`) followed by the pill's text.
- On coarse pointers, the remove button has a minimum target size of 2rem × 2rem.
- Long content truncates with an ellipsis; set `title` for the full text.
- Wrap pills in a list (`<ul>`/`<li>`) yourself where they form one.

## ColorInput

Controlled hex input with a native color picker swatch.
The swatch has a `1.5rem` square target that expands to `2rem` on coarse pointers.

```tsx
<ColorInput value={color()} onInput={setColor} ariaLabel="Accent color" />
```

- `onInput` gets only valid colors, as lowercase `#rrggbb`. Typing accepts `#rgb` /
  `#rrggbb` (`#` optional); invalid text reverts on blur.
- No empty state (an invalid `value` shows black in the picker).
- `id` goes on the hex input, for `<label for>`; the `Color` default name is then dropped.
- `name` submits the value with forms as `#rrggbb` (`''` if `value` is invalid).
- `invalid` sets `aria-invalid` and the `--color-input-invalid` border.
- Also `disabled`, `describedBy`. Texts: `ariaLabel` (`Color`), `pickerLabel` (`Pick color`).

## DropdownMenu

Button that opens a menu of actions (row "⋯" menus, "Export ▾", "New").

```tsx
<DropdownMenu
  class="icon-btn"
  ariaLabel={`More actions for ${device.name}`}
  items={[
    { label: 'Clone', icon: IconCopy, onSelect: clone },
    'separator',
    canDelete() && { label: 'Delete', icon: IconTrash, danger: true, onSelect: remove },
  ]}
>
  <IconDots size={16} />
</DropdownMenu>
```

- `children` is the trigger's content. The trigger has no styles: `class` and other
  button attributes (`title`, `disabled`, `id`, `data-*`, `ref`) go to it;
  `aria-expanded` is there to style a caret. `onClick`/`onKeyDown` are not available.
- Entries: items, `{ heading }`, `'separator'`. Falsy entries are skipped, as are
  separators left at the start, the end or in a row.
- Without any item nothing renders, not even the trigger.
- Items: `icon`, `detail` (muted, at the end of the row), `danger`, `disabled`
  (arrow keys skip it), `class`.
- `onSelect` runs after the menu closed and focus returned to the trigger, so a
  `Modal` opened there returns focus to the trigger too.
- `align`: `end` (default) or `start` edge of the trigger. The menu opens above when it
  doesn't fit below and there is more room above, scrolls when too long, and follows
  the trigger on scroll. `menuClass` is added to the menu.
- A popover in the top layer: no ancestor's `overflow` clips it, and it opens above a
  `Modal`. Escape closes it and keeps an enclosing dialog open.
- Keyboard: ArrowDown/Up on the trigger opens on the first/last item; in the menu arrows
  wrap, Home/End jump, a letter goes to the next item starting with it, Tab closes and
  moves on.

## Modal

Controlled, on native `<dialog>`. Content mounts only while `open`.

```tsx
<Modal
  open={editing()}
  onClose={() => setEditing(false)}
  title="Edit device"
  footer={<button type="button" onClick={save}>Save</button>}
>
  <input aria-label="Name" autofocus />
</Modal>
```

- Focus goes to the first `autofocus` or focusable element, and returns on close.
- Escape, backdrop click, the close button, and `<form method="dialog">` call
  `onClose`; only `open` closes it. Opt out: `closeOnEscape={false}`,
  `closeOnBackdrop={false}`, `hideCloseButton`.
- `onBeforeClose` guards Escape, backdrop, and close button: return `false` or a
  promise (rejection keeps it open; requests while pending are ignored). It doesn't get the trigger; disable one
  reactively instead (`closeOnBackdrop={!dirty()}`).
- Unguarded: setting `open` false, `<form method="dialog">` (already closed), page
  unload (use `beforeunload`); repeated Android back may bypass a veto.
- Name it with `title` (renders an `<h2>`) or `ariaLabel`. Also `describedBy`,
  `closeLabel` (`Close`).
- `role="alertdialog"` suits confirmations that need an answer; point `describedBy`
  at the message.
- Locks page scroll.
- `placement="start"`/`"end"` makes it a full-height drawer on that edge
  (`--modal-drawer-width`, `21rem`); `id` lands on the `<dialog>`.
- `resizable` adds a corner grip to a centered modal (drags resize it around its
  center, within the viewport). Once resized it has the class `modal-resized`,
  e.g. to let a list fill the new height; the size resets on close.

## NavSidebar

Item actions have a minimum target of `1.5rem` square, or `2rem` on coarse pointers.

`<aside>` of grouped links. Doesn't route: `onNavigate(event, href)` gets item
and action clicks; call `event.preventDefault()` to route in-app. It also
gets clicks with Ctrl, Cmd, Shift or Alt: return early for those so links still open
in a new tab.

```tsx
<NavSidebar
  ariaLabel="Main navigation"
  collapsed={rail()}
  storageKey="app:nav-folded"
  onNavigate={(e, href) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(href)
  }}
  groups={[
    { items: [{ href: '/', label: 'Home', icon: IconHome, active: true }] },
    { label: 'Inventory', items: [{
      href: '/devices', label: 'Devices', icon: IconServer,
      actions: [{ label: 'Add device', icon: IconPlus, href: '/devices/add' }],
    }] },
  ]}
  footer={<small>v1.2.0</small>}
/>
<NavSidebarToggle collapsed={rail()} onCollapsedChange={setRail} />
```

- Items: `active` highlights and sets `aria-current="page"`; you decide which.
- `actions` stay visible on coarse pointers. Otherwise they appear on hover, focus
  or when active. An action without `href` is disabled.
  Unhandled action clicks navigate with `location.assign`.
- Headings fold their group: uncontrolled (saved under `storageKey`) or controlled
  via `foldedGroups`/`onFoldedGroupsChange`. The group `id` defaults to `label`. A group
  without `label` has no heading; groups without items are skipped.
- `collapsed` shows the icon rail: labels become tooltips and accessible names,
  headings dividers, actions are hidden, and every group shows. Keep the state
  yourself; `NavSidebarToggle` (`expandLabel`: `Expand sidebar`,
  `collapseLabel`: `Collapse sidebar`) flips it.
- `expandOnHover`: a mouse resting on the rail expands it over the content next
  to it (class `nav-sidebar-peek`); it still takes only the rail's width in a
  flex row. Shadow and stacking: `--nav-sidebar-peek-shadow`,
  `--nav-sidebar-peek-z-index` (`20`). For footer content that differs on the
  rail, render both and hide one under `.nav-sidebar-collapsed`.
- `header`/`footer` render above/below the scrolling nav. Height and position
  (e.g. sticky) are yours to set via `class`.
- Mobile: render it inside `<Modal placement="start">`. As a direct child it fills
  the drawer and drops its own border, padding and background.

## Vite plugin (`@serkonda7/solid-components/vite`)

`tablerIcons()` is only for apps importing `@tabler/icons-solidjs` themselves
(`dist/` bundles the components' icons). Add it before `solid()`; otherwise dev
loads all ~6000 icon modules.

- Rewrites named icon imports to per-icon imports, in dev and build.
- Namespace/default/dynamic imports, re-exports, and unknown names fail the build
  rather than load the barrel. Don't combine it with an alias or
  `vite-plugin-entry-shaking`.

## Styling (`styles.css`)

Theme via CSS vars. Fallbacks use `light-dark()` (`color-scheme` comes from your
app) and chain to `--primary`, `--border`, `--surface`, `--surface-hover`,
`--text-secondary`, `--danger` when set.

- `--data-table-*`: `border`, `bg`, `header-bg`, `row-hover-bg`, `skeleton-bg`,
  `max-height`, `column-line`, `group-bg`, `customizer-bg`, `customizer-hover-bg`,
  `panel-bg`
- `--filter-table-*` (also the parts used without a table): `border`, `bg`, `muted`,
  `accent`, `danger`, `pill-bg`, `label-width` (`9rem`), `label-gap` (`1rem`),
  `dialog-width` (`44rem`)
- `--combobox-*`: `border`, `bg`, `panel-bg`, `hover-bg`, `muted`, `accent`, `chip-bg`,
  `invalid`
- `--dropdown-menu-*`: `border`, `bg`, `hover-bg`, `muted`, `danger`
- `--search-bar-*`: `border`, `bg`, `muted`, `hover-bg`
- `--pill-*`: `bg`, `color`, `border` (override both variants)
- `--segmented-control-*`: `border`, `bg`, `selected-bg`, `muted`, `accent`, `min-width`,
  `badge-bg`, `badge-color`
- `--color-input-*`: `border`, `bg`, `invalid`
- `--modal-*`: `width` (`32rem`), `drawer-width` (`21rem`), `border`, `bg`,
  `backdrop`, `muted`, `hover-bg`
- `--nav-sidebar-*`: `width` (`13rem`), `collapsed-width` (`calc(2rem + 23px)`),
  `border`, `bg`, `muted`, `hover-bg`, `active-bg`, `peek-shadow`, `peek-z-index`
