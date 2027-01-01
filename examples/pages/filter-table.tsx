import { createSignal } from 'solid-js'
import {
	type DataTableSavedLayout,
	FilterTable,
	type FilterTableSavedFilter,
	type FilterTableValues,
} from '../../src'
import {
	deviceCell,
	deviceColumns,
	deviceFilters,
	devices,
	exampleSavedFilters,
	exampleSavedLayouts,
} from '../devices'

const SAVED_FILTERS_KEY = 'solid-components-example-saved-filters'
const SAVED_LAYOUTS_KEY = 'solid-components-example-saved-layouts'
const COLUMN_ORDER_KEY = 'solid-components-example-column-order'
const COLUMN_WIDTHS_KEY = 'solid-components-example-column-widths'

/** The stored JSON value, or `fallback` while nothing is stored. */
function readStored<T>(key: string, fallback: T): T {
	const stored = localStorage.getItem(key)
	return stored === null ? fallback : JSON.parse(stored)
}

/** A signal backed by localStorage: every set is written through. */
function createStored<T>(key: string, fallback: T) {
	const [value, setValue] = createSignal<T>(readStored(key, fallback))
	const save = (next: T): void => {
		localStorage.setItem(key, JSON.stringify(next))
		setValue(() => next)
	}
	return [value, save] as const
}

export function FilterTableExample() {
	const [filterValues, setFilterValues] = createSignal<FilterTableValues>({})
	const [savedFilters, saveFilters] = createStored<FilterTableSavedFilter[]>(
		SAVED_FILTERS_KEY,
		exampleSavedFilters,
	)
	const [savedLayouts, saveLayouts] = createStored<DataTableSavedLayout[]>(
		SAVED_LAYOUTS_KEY,
		exampleSavedLayouts,
	)
	const [columnOrder, saveColumnOrder] = createStored<string[]>(COLUMN_ORDER_KEY, [])
	const [columnWidths, saveColumnWidths] = createStored<Record<string, number>>(
		COLUMN_WIDTHS_KEY,
		{},
	)

	return (
		<>
			<h1>FilterTable example</h1>
			<p>
				Search the device inventory, apply grouped filters and remove individual filter
				pills.
			</p>
			<details class="demo-details">
				<summary>Saved filters and layouts</summary>
				<p>
					The preset filters "Arista inventory" and "Monitored in Europe" also apply a
					saved layout. Edit or delete saved filters in the Filters tab. The demo stores
					saved filters, layouts, column order and widths in localStorage.
					<span class="desktop-hint">
						{' '}
						Press <kbd>/</kbd> anywhere to focus the quick search.
					</span>
				</p>
			</details>

			<section class="table-card filter-table-demo">
				<FilterTable
					rows={devices}
					columns={deviceColumns}
					filters={deviceFilters}
					getRowId={(device) => device.id}
					getCell={deviceCell}
					filterValues={filterValues}
					onFilterValuesChange={setFilterValues}
					savedFilters={savedFilters}
					onSavedFiltersChange={saveFilters}
					savedLayouts={savedLayouts}
					onSavedLayoutsChange={saveLayouts}
					columnOrder={columnOrder}
					onColumnOrderChange={saveColumnOrder}
					columnWidths={columnWidths}
					onColumnWidthsChange={saveColumnWidths}
					defaultSort={{ key: 'name', direction: 'asc' }}
					showColumnCustomizer
					resizableColumns
					emptyContent={<p class="table-message">No devices match the filters.</p>}
				/>
			</section>
			<p>
				Filter values: <code>{JSON.stringify(filterValues())}</code>
			</p>
		</>
	)
}
