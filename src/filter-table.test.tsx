import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import {
	type DataTableColumn,
	FILTER_TABLE_EMPTY,
	FilterTable,
	type FilterTableFilter,
	type FilterTableProps,
	type FilterTableSavedFilter,
	type FilterTableValues,
	parseFilterTableRange,
	parseFilterTableSelect,
	resolveFilterTableDate,
} from '.'
import './styles.css'

type Row = { id: number; name: string; category: string; stock: number }

const rows: Row[] = [
	{ id: 1, name: 'Lamp', category: 'Lighting', stock: 4 },
	{ id: 2, name: 'Planter', category: 'Decor', stock: 0 },
	{ id: 3, name: 'Speaker', category: 'Audio', stock: 2 },
	{ id: 4, name: 'Spotlight', category: 'Lighting', stock: 0 },
]

const columns: DataTableColumn<Row>[] = [
	{ key: 'name', label: 'Name', getValue: (row) => row.name },
	{ key: 'category', label: 'Category', getValue: (row) => row.category },
]

const filters: FilterTableFilter<Row>[] = [
	{ key: 'name', label: 'Name', type: 'text' },
	{ key: 'category', label: 'Category', type: 'select', group: 'Attributes' },
	{ key: 'in_stock', label: 'In stock', type: 'boolean', getValue: (row) => row.stock > 0 },
]

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.innerHTML = ''
})

function mount(onChange?: (values: Record<string, unknown>) => void): HTMLElement {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				onFilterValuesChange={onChange}
			/>
		),
		container,
	)
	return container
}

function names(container: HTMLElement): string[] {
	return [...container.querySelectorAll('tbody tr')].map(
		(tr) => tr.children[0]?.textContent ?? '',
	)
}

function tab(container: HTMLElement, label: string): HTMLButtonElement {
	const found = [...container.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((t) =>
		t.textContent?.startsWith(label),
	)
	if (!found) throw new Error(`No tab ${label}`)
	return found
}

function type(input: HTMLInputElement, text: string): void {
	input.value = text
	input.dispatchEvent(new InputEvent('input', { bubbles: true }))
}

function press(input: HTMLInputElement, key: string): void {
	input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

function input(container: HTMLElement, label: string): HTMLInputElement {
	const found = [...container.querySelectorAll('label')].find((l) => l.textContent === label)
	const control = found && container.querySelector<HTMLInputElement>(`[id="${found.htmlFor}"]`)
	if (!control) throw new Error(`No input for ${label}`)
	return control
}

test('quick search filters rows and updates the results badge', () => {
	const onChange = vi.fn()
	const container = mount(onChange)
	const search = container.querySelector<HTMLInputElement>('input[type="search"]')
	if (!search) throw new Error('No quick search')

	type(search, 'sp')
	expect(names(container)).toEqual(['Speaker', 'Spotlight'])
	expect(tab(container, 'Results').textContent).toBe('Results2')
	expect(onChange).toHaveBeenLastCalledWith({ q: 'sp' })
})

test('a filter keyed q throws', () => {
	const container = document.createElement('div')
	document.body.append(container)
	expect(() =>
		render(
			() => (
				<FilterTable
					rows={rows}
					columns={columns}
					filters={[{ key: 'q', label: 'Name', type: 'text' }]}
					getRowId={(row) => row.id}
				/>
			),
			container,
		),
	).toThrow('reserved')
})

test('filter form applies on submit and pills remove filters', () => {
	const container = mount()
	tab(container, 'Filters').click()
	expect(tab(container, 'Filters').getAttribute('aria-selected')).toBe('true')

	const category = input(container, 'Category')
	type(category, 'light')
	press(category, 'Enter')
	const stock = input(container, 'In stock')
	type(stock, 'yes')
	press(stock, 'Enter')
	// Nothing applies until the form is submitted.
	expect(names(container)).toHaveLength(4)

	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(tab(container, 'Results').getAttribute('aria-selected')).toBe('true')
	expect(names(container)).toEqual(['Lamp'])
	expect(tab(container, 'Filters').textContent).toBe('Filters2')

	const pills = [...container.querySelectorAll<HTMLButtonElement>('.filter-table-pill')]
	expect(pills.map((p) => p.textContent)).toEqual([
		'Category: Lighting',
		'In stock: Yes',
		'Clear all',
	])

	pills[1]?.click()
	expect(names(container)).toEqual(['Lamp', 'Spotlight'])

	container.querySelector<HTMLButtonElement>('.filter-table-pill-clear')?.click()
	expect(names(container)).toHaveLength(4)
	expect(container.querySelector('.filter-table-pills')).toBeNull()
})

test('Tab picks the typed filter choice and moves on', () => {
	const container = mount()
	tab(container, 'Filters').click()
	const category = input(container, 'Category')
	expect(category.placeholder).toBe('')
	expect(input(container, 'In stock').placeholder).toBe('')
	type(category, 'light')
	press(category, 'Tab')
	const stock = input(container, 'In stock')
	type(stock, 'yes')
	press(stock, 'Tab')

	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(names(container)).toEqual(['Lamp'])
})

function mountStored(props: Partial<FilterTableProps<Row>>): HTMLElement {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				{...props}
			/>
		),
		container,
	)
	return container
}

test('filterStorageKey restores and saves filters but not the quick search', () => {
	const key = 'test:filters:storage'
	localStorage.setItem(key, JSON.stringify({ category: ['Lighting'], gone: 'x', q: 'lamp' }))
	try {
		const container = mountStored({
			filterStorageKey: key,
			defaultFilterValues: { in_stock: 'true', q: 'sp' },
		})
		expect(names(container)).toEqual(['Spotlight'])

		container.querySelector<HTMLButtonElement>('.filter-table-pill')?.click()
		expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toEqual({})
		expect(names(container)).toEqual(['Speaker', 'Spotlight'])
	} finally {
		localStorage.removeItem(key)
	}
})

test('filterStorageKey emits restored filters once when controlled', () => {
	const key = 'test:filters:controlled'
	localStorage.setItem(key, JSON.stringify({ category: ['Decor'] }))
	try {
		const [values, setValues] = createSignal<FilterTableValues>({ q: 'pl' })
		const changes: FilterTableValues[] = []
		const container = mountStored({
			filterStorageKey: key,
			filterValues: values,
			onFilterValuesChange: (next) => {
				changes.push(next)
				setValues(next)
			},
		})
		expect(changes).toEqual([{ category: ['Decor'], q: 'pl' }])
		expect(names(container)).toEqual(['Planter'])
	} finally {
		localStorage.removeItem(key)
	}
})

test('restoreFilters={false} and corrupt entries skip the restore but keep saving', () => {
	const key = 'test:filters:skip'
	localStorage.setItem(key, JSON.stringify({ category: ['Decor'] }))
	try {
		const onChange = vi.fn()
		const container = mountStored({
			filterStorageKey: key,
			restoreFilters: false,
			filterValues: {},
			onFilterValuesChange: onChange,
		})
		expect(onChange).not.toHaveBeenCalled()
		expect(names(container)).toHaveLength(4)
		dispose?.()
		document.body.innerHTML = ''

		localStorage.setItem(key, '{not json')
		const corrupt = mountStored({ filterStorageKey: key })
		expect(names(corrupt)).toHaveLength(4)
		tab(corrupt, 'Filters').click()
		const category = input(corrupt, 'Category')
		type(category, 'audio')
		press(category, 'Enter')
		corrupt.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
		expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toEqual({ category: ['Audio'] })
	} finally {
		localStorage.removeItem(key)
	}
})

test('saved filters are applied, saved, and cleared', async () => {
	const onSavedChange = vi.fn()
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(() => {
		const [saved, setSaved] = createSignal<FilterTableSavedFilter[]>([
			{ name: 'Lighting', values: { category: ['Lighting'] } },
		])
		return (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				savedFilters={saved}
				onSavedFiltersChange={(next) => {
					onSavedChange(next)
					setSaved(next)
				}}
			/>
		)
	}, container)

	const picker = container.querySelector<HTMLInputElement>('input[aria-label="Saved filters"]')
	if (!picker) throw new Error('No saved filter picker')
	type(picker, 'light')
	press(picker, 'Enter')
	expect(names(container)).toEqual(['Lamp', 'Spotlight'])
	expect(picker.value).toBe('Lighting')

	const search = container.querySelector<HTMLInputElement>('input[type="search"]')
	if (!search) throw new Error('No quick search')
	type(search, 'spot')
	// The changed filter stays selected, and picking it again restores it.
	const saved = container.querySelector('.filter-table-saved')
	expect(picker.value).toBe('Lighting')
	expect(saved?.querySelector('.combobox-detail')?.textContent).toBe('changed')
	picker.click()
	press(picker, 'Tab')
	expect(search.value).toBe('spot')
	picker.click()
	press(picker, 'Enter')
	expect(search.value).toBe('')
	expect(names(container)).toEqual(['Lamp', 'Spotlight'])
	expect(saved?.querySelector('.combobox-detail')).toBeNull()
	type(search, 'spot')

	tab(container, 'Filters').click()
	container.querySelector<HTMLButtonElement>('.filter-table-form-save')?.click()
	const name = container.querySelector<HTMLInputElement>('input[aria-label="Filter name"]')
	if (!name) throw new Error('No name input')
	type(name, ' Spotlights ')
	container.querySelector<HTMLButtonElement>('.filter-table-save button[type="submit"]')?.click()
	expect(onSavedChange).toHaveBeenLastCalledWith([
		{ name: 'Lighting', values: { category: ['Lighting'] } },
		{ name: 'Spotlights', values: { category: ['Lighting'], q: 'spot' } },
	])
	expect(container.querySelector('.filter-table-save')).toBeNull()
	expect(picker.value).toBe('Spotlights')

	onSavedChange.mockClear()
	container
		.querySelector<HTMLButtonElement>('button[aria-label="Clear saved filter Spotlights"]')
		?.click()
	// Clearing also resets the quick search saved with the filter, not the saved filter.
	expect(onSavedChange).not.toHaveBeenCalled()
	expect(names(container)).toHaveLength(4)
	expect(search.value).toBe('')
	expect(picker.value).toBe('')

	// A search that is not part of the saved filter stays.
	type(picker, 'lighting')
	press(picker, 'Enter')
	type(search, 'lamp')
	expect(picker.value).toBe('Lighting')
	container
		.querySelector<HTMLButtonElement>('button[aria-label="Clear saved filter Lighting"]')
		?.click()
	expect(search.value).toBe('lamp')
	expect(names(container)).toEqual(['Lamp'])
	expect(picker.value).toBe('')
})

test('the filter form edits, copies, and deletes saved filters', () => {
	const onSavedChange = vi.fn()
	const onChange = vi.fn()
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(() => {
		const [saved, setSaved] = createSignal<FilterTableSavedFilter[]>([
			{ name: 'Lights', values: { category: ['Lighting'], q: 'l' }, layout: 'Slim' },
			{ name: 'Sound', values: { category: ['Audio'] } },
		])
		return (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				onFilterValuesChange={onChange}
				savedLayouts={[
					{ name: 'Slim', layout: { visibleColumns: ['name'], columnOrder: ['name'] } },
				]}
				savedFilters={saved}
				onSavedFiltersChange={(next) => {
					onSavedChange(next)
					setSaved(next)
				}}
			/>
		)
	}, container)
	const button = (selector: string) => {
		const found = container.querySelector<HTMLButtonElement>(selector)
		if (!found) throw new Error(`No ${selector}`)
		return found
	}
	const saveAs = (name: string, replaces: boolean) => {
		button('.filter-table-form-save').click()
		const field = container.querySelector<HTMLInputElement>('input[aria-label="Filter name"]')
		if (!field) throw new Error('No name input')
		expect(field.value).toBe('')
		type(field, name)
		expect(container.querySelector('.filter-table-save-hint')?.textContent !== '').toBe(
			replaces,
		)
		button('.filter-table-save button[type="submit"]').click()
		expect(container.querySelector('.filter-table-save')).toBeNull()
	}

	tab(container, 'Filters').click()
	expect(button('.filter-table-form-save').disabled).toBe(true)
	const picker = input(container, 'Saved filters')
	type(picker, 'lights')
	press(picker, 'Enter')
	// Loaded into the form, not applied.
	expect(onChange).not.toHaveBeenCalled()

	expect(button('button[aria-label="Save changes: Lights"]').disabled).toBe(true)
	type(input(container, 'Name'), 'lamp')
	expect(picker.value).toBe('Lights')
	expect(button('.filter-table-form-save').textContent).toBe('Save as new')
	button('.filter-table-form-save-changes').click()
	expect(button('.filter-table-form-save-changes').disabled).toBe(true)
	expect(document.activeElement).toBe(picker)
	expect(picker.getAttribute('aria-expanded')).toBe('false')
	const edited = {
		name: 'Lights',
		values: { category: ['Lighting'], q: 'l', name: 'lamp' },
		layout: 'Slim',
	}
	const sound = { name: 'Sound', values: { category: ['Audio'] } }
	expect(onSavedChange).toHaveBeenLastCalledWith([edited, sound])

	saveAs('Copy', false)
	expect(onSavedChange).toHaveBeenLastCalledWith([edited, sound, { ...edited, name: 'Copy' }])
	expect(picker.value).toBe('Copy')

	saveAs('Copy', true)
	onSavedChange.mockClear()
	button('button[aria-label="Delete saved filter Copy"]').click()
	const dialog = container.querySelector('dialog')
	expect(dialog?.textContent).toContain('Delete the saved filter “Copy”?')
	dialog?.querySelector<HTMLButtonElement>('button')?.click()
	expect(container.querySelector('dialog')).toBeNull()
	expect(onSavedChange).not.toHaveBeenCalled()
	button('button[aria-label="Delete saved filter Copy"]').click()
	button('dialog .filter-table-button-danger').click()
	expect(container.querySelector('dialog')).toBeNull()
	expect(document.activeElement).toBe(tab(container, 'Filters'))
	expect(onSavedChange).toHaveBeenLastCalledWith([edited, sound])
	expect(picker.value).toBe('')
	expect(input(container, 'Name').value).toBe('lamp')
	expect(container.querySelector('button[aria-label^="Delete saved filter"]')).toBeNull()

	// Submitting an unedited saved filter applies it with its layout.
	type(picker, 'lights')
	press(picker, 'Enter')
	expect(onChange).not.toHaveBeenCalled()
	button('.filter-table-form button[type="submit"]').click()
	expect(names(container)).toEqual(['Lamp'])
	expect(container.querySelectorAll('thead th')).toHaveLength(1)

	// The applied saved filter is preselected.
	tab(container, 'Filters').click()
	expect(picker.value).toBe('Lights')
})

test('saved filters with equal values are told apart by the picked name', () => {
	const values = { category: ['Lighting'] }
	const container = mountStored({
		savedFilters: [
			{ name: 'First', values },
			{ name: 'Second', values, layout: 'Slim' },
		],
		savedLayouts: [
			{ name: 'Slim', layout: { visibleColumns: ['name'], columnOrder: ['name'] } },
		],
	})
	const picker = container.querySelector<HTMLInputElement>('input[aria-label="Saved filters"]')
	if (!picker) throw new Error('No saved filter picker')
	type(picker, 'second')
	press(picker, 'Enter')
	expect(picker.value).toBe('Second')
	expect(container.querySelectorAll('thead th')).toHaveLength(1)
	tab(container, 'Filters').click()
	expect(input(container, 'Saved filters').value).toBe('Second')

	// Applying the edited form keeps the name; removing every filter drops it.
	type(input(container, 'Name'), 'lamp')
	container.querySelector<HTMLButtonElement>('.filter-table-form button[type="submit"]')?.click()
	expect(names(container)).toEqual(['Lamp'])
	expect(picker.value).toBe('Second')
	for (let i = 0; i < 2; i++)
		container.querySelector<HTMLButtonElement>('.filter-table-pill')?.click()
	expect(picker.value).toBe('')
	tab(container, 'Filters').click()
	type(input(container, 'Name'), 'lamp')
	container.querySelector<HTMLButtonElement>('.filter-table-form button[type="submit"]')?.click()
	expect(picker.value).toBe('')
})

test('saving is only offered in the filter form and closes with it', () => {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				defaultFilterValues={{ name: 'lamp' }}
				savedFilters={[]}
			/>
		),
		container,
	)
	const results = container.querySelector('[role="tabpanel"]')
	expect(results?.querySelector('.filter-table-pills')?.textContent).toBe('Name: lampClear all')
	tab(container, 'Filters').click()
	container.querySelector<HTMLButtonElement>('.filter-table-form-save')?.click()
	expect(container.querySelectorAll('.filter-table-save')).toHaveLength(1)
	tab(container, 'Results').click()
	expect(container.querySelector('.filter-table-save')).toBeNull()
})

test('saving is disabled without savedFilters', () => {
	const container = mount()
	tab(container, 'Filters').click()
	type(input(container, 'Name'), 'lamp')
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(container.querySelector('.filter-table-form-save')).toBeNull()
	expect(container.querySelector('input[aria-label="Saved filters"]')).toBeNull()
})

test('quick search requires every word, in any order and case', () => {
	const container = mount()
	const search = container.querySelector<HTMLInputElement>('input[type="search"]')
	if (!search) throw new Error('No quick search')

	type(search, 'lighting SP')
	expect(names(container)).toEqual(['Spotlight'])
	type(search, '  light   lamp ')
	expect(names(container)).toEqual(['Lamp'])
	type(search, 'lamp audio')
	expect(names(container)).toEqual([])
})

test('quick search spans the joined column values', () => {
	const container = mount()
	const search = container.querySelector<HTMLInputElement>('input[type="search"]')
	if (!search) throw new Error('No quick search')

	type(search, 'LAMP light')
	expect(names(container)).toEqual(['Lamp'])
})

test('filters apply to new rows and sort survives filtering', () => {
	const [items, setItems] = createSignal(rows)
	const sortable = columns.map((column) => ({ ...column, sortable: true }))
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={items}
				columns={sortable}
				filters={filters}
				getRowId={(row) => row.id}
				defaultFilterValues={{ category: ['Lighting'] }}
				defaultSort={{ key: 'name', direction: 'desc' }}
			/>
		),
		container,
	)
	expect(names(container)).toEqual(['Spotlight', 'Lamp'])

	setItems([...rows, { id: 5, name: 'Torch', category: 'Lighting', stock: 1 }])
	expect(names(container)).toEqual(['Torch', 'Spotlight', 'Lamp'])
	expect(tab(container, 'Results').textContent).toBe('Results3')
})

test('manual filtering passes rows through', () => {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				defaultFilterValues={{ name: 'lamp' }}
				manualFiltering
			/>
		),
		container,
	)
	expect(names(container)).toHaveLength(4)
})

test('custom match replaces the built-in matching', () => {
	const custom: FilterTableFilter<Row>[] = [
		{
			key: 'low',
			label: 'Low',
			type: 'text',
			match: (row, value) => row.stock < Number(value),
		},
	]
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={custom}
				getRowId={(row) => row.id}
				defaultFilterValues={{ low: '1' }}
			/>
		),
		container,
	)
	expect(names(container)).toEqual(['Planter', 'Spotlight'])
})

function search(container: HTMLElement): HTMLInputElement {
	const found = container.querySelector<HTMLInputElement>('input[type="search"]')
	if (!found) throw new Error('No quick search')
	return found
}

test('quick search debounces and keeps the typed text', () => {
	vi.useFakeTimers()
	try {
		const onChange = vi.fn()
		const container = document.createElement('div')
		document.body.append(container)
		dispose = render(
			() => (
				<FilterTable
					rows={rows}
					columns={columns}
					filters={filters}
					getRowId={(row) => row.id}
					quickSearchDebounce={200}
					onFilterValuesChange={onChange}
				/>
			),
			container,
		)
		const box = search(container)

		type(box, 'sp')
		vi.advanceTimersByTime(150)
		type(box, 'spo ')
		vi.advanceTimersByTime(150)
		expect(onChange).not.toHaveBeenCalled()
		expect(names(container)).toHaveLength(4)

		vi.advanceTimersByTime(50)
		expect(onChange).toHaveBeenCalledTimes(1)
		expect(onChange).toHaveBeenLastCalledWith({ q: 'spo' })
		expect(names(container)).toEqual(['Spotlight'])
		expect(box.value).toBe('spo ')

		type(box, 'lamp')
		press(box, 'Enter')
		expect(onChange).toHaveBeenLastCalledWith({ q: 'lamp' })
		vi.advanceTimersByTime(500)
		expect(onChange).toHaveBeenCalledTimes(2)
	} finally {
		vi.useRealTimers()
	}
})

test('manual filtering debounces by default and other changes keep a pending search', () => {
	vi.useFakeTimers()
	try {
		const onChange = vi.fn()
		const container = document.createElement('div')
		document.body.append(container)
		dispose = render(
			() => (
				<FilterTable
					rows={rows}
					columns={columns}
					filters={filters}
					getRowId={(row) => row.id}
					defaultFilterValues={{ name: 'a' }}
					onFilterValuesChange={onChange}
					manualFiltering
				/>
			),
			container,
		)
		type(search(container), 'lamp')
		expect(onChange).not.toHaveBeenCalled()

		container.querySelector<HTMLButtonElement>('.filter-table-pill')?.click()
		expect(onChange).toHaveBeenCalledTimes(1)
		expect(onChange).toHaveBeenLastCalledWith({ q: 'lamp' })
		expect(search(container).value).toBe('lamp')

		vi.advanceTimersByTime(500)
		expect(onChange).toHaveBeenCalledTimes(1)
	} finally {
		vi.useRealTimers()
	}
})

test('derived select options survive manually filtered rows', () => {
	const [items, setItems] = createSignal(rows)
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={items}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				manualFiltering
			/>
		),
		container,
	)
	setItems(rows.filter((row) => row.category === 'Audio'))

	tab(container, 'Filters').click()
	const category = input(container, 'Category')
	type(category, 'light')
	press(category, 'Enter')
	expect(container.querySelector('.combobox-chip')?.textContent).toBe('Lighting')
})

test('derived select options follow the rows without manual filtering', () => {
	const [items, setItems] = createSignal(rows)
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={items}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
			/>
		),
		container,
	)
	setItems(rows.filter((row) => row.category === 'Audio'))

	tab(container, 'Filters').click()
	const category = input(container, 'Category')
	type(category, 'light')
	press(category, 'Enter')
	expect(container.querySelector('.combobox-chip')).toBeNull()
})

test('results badge prefers totalCount, then pagination, then the shown rows', () => {
	const [total, setTotal] = createSignal<number | undefined>(120)
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				totalCount={total}
				pagination={{ page: 1, pageSize: 25, rowCount: 80 }}
				manualFiltering
			/>
		),
		container,
	)
	expect(tab(container, 'Results').textContent).toBe('Results120')

	setTotal(undefined)
	expect(tab(container, 'Results').textContent).toBe('Results80')
})

test('manual filtering without pagination shows totalCount', () => {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={filters}
				getRowId={(row) => row.id}
				totalCount={120}
				manualFiltering
			/>
		),
		container,
	)
	expect(tab(container, 'Results').textContent).toBe('Results120')
})

type Dated = Row & { added: string | Date | null }

const dated: Dated[] = [
	{ ...rows[0], added: '2026-01-10' } as Dated,
	{ ...rows[1], added: new Date(2026, 1, 15, 23, 30) } as Dated,
	{ ...rows[2], added: new Date(2026, 2, 20, 12).toISOString() } as Dated,
	{ ...rows[3], added: null } as Dated,
]

const rangeFilters: FilterTableFilter<Dated>[] = [
	{ key: 'stock', label: 'Stock', type: 'number-range' },
	{
		key: 'added',
		label: 'Added',
		type: 'date-range',
		formatValue: (value) => value.split('-').reverse().join('.'),
	},
]

function mountRanges(values: Record<string, string>, onChange?: (v: unknown) => void) {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={dated}
				columns={columns as DataTableColumn<Dated>[]}
				filters={rangeFilters}
				getRowId={(row) => row.id}
				defaultFilterValues={values}
				onFilterValuesChange={onChange}
			/>
		),
		container,
	)
	return container
}

test('number range filters are inclusive, open ended, and skip empty values', () => {
	expect(names(mountRanges({ stock: '1..2' }))).toEqual(['Speaker'])
	dispose?.()
	document.body.innerHTML = ''

	expect(names(mountRanges({ stock: '2..' }))).toEqual(['Lamp', 'Speaker'])
	dispose?.()
	document.body.innerHTML = ''

	expect(names(mountRanges({ stock: '..0' }))).toEqual(['Planter', 'Spotlight'])
})

test('date range filters compare local days of any date value', () => {
	expect(names(mountRanges({ added: '2026-02-15..2026-03-20' }))).toEqual(['Planter', 'Speaker'])
	dispose?.()
	document.body.innerHTML = ''

	expect(names(mountRanges({ added: '..2026-01-10' }))).toEqual(['Lamp'])
})

test('range form applies bounds and pills format them', () => {
	const onChange = vi.fn()
	const container = mountRanges({}, onChange)
	tab(container, 'Filters').click()

	const stock = container.querySelector<HTMLInputElement>('input[aria-label="Stock To"]')
	if (!stock) throw new Error('No range input')
	type(input(container, 'Stock'), '1')
	type(stock, '4')
	type(input(container, 'Added'), '2026-01-01')
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()

	expect(onChange).toHaveBeenLastCalledWith({ stock: '1..4', added: '2026-01-01..' })
	expect(names(container)).toEqual(['Lamp', 'Speaker'])
	const pills = [...container.querySelectorAll<HTMLButtonElement>('.filter-table-pill')]
	expect(pills.map((p) => p.textContent)).toEqual([
		'Stock: 1 – 4',
		'Added: ≥ 01.01.2026',
		'Clear all',
	])

	pills[0]?.click()
	expect(onChange).toHaveBeenLastCalledWith({ added: '2026-01-01..' })

	tab(container, 'Filters').click()
	type(input(container, 'Added'), '')
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(onChange).toHaveBeenLastCalledWith({})
})

test('parseFilterTableRange splits open bounds', () => {
	expect(parseFilterTableRange('1.5..2')).toEqual({ min: '1.5', max: '2' })
	expect(parseFilterTableRange('..2')).toEqual({ min: '', max: '2' })
	expect(parseFilterTableRange('2026-01-01..')).toEqual({ min: '2026-01-01', max: '' })
})

type Tagged = Row & { tags: string[]; note: string | null; added: Date | null }

const daysAgo = (days: number) => {
	const date = new Date()
	date.setDate(date.getDate() - days)
	return date
}

const tagged: Tagged[] = [
	{ ...rows[0], tags: ['new', 'sale'], note: 'fragile', added: daysAgo(0) },
	{ ...rows[1], tags: [], note: null, added: daysAgo(10) },
	{ ...rows[2], tags: ['sale'], note: ' ', added: daysAgo(40) },
	{ ...rows[3], tags: ['new'], note: 'bright', added: null },
] as Tagged[]

const advancedFilters: FilterTableFilter<Tagged>[] = [
	{ key: 'category', label: 'Category', type: 'select' },
	{ key: 'tags', label: 'Tags', type: 'select', empty: true },
	{ key: 'note', label: 'Note', type: 'text', empty: true },
	{ key: 'stock', label: 'Stock', type: 'number-range', empty: true },
	{ key: 'added', label: 'Added', type: 'date-range', empty: true },
]

function mountAdvanced(values: FilterTableValues, onChange?: (v: unknown) => void) {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={tagged}
				columns={columns as DataTableColumn<Tagged>[]}
				filters={advancedFilters}
				getRowId={(row) => row.id}
				defaultFilterValues={values}
				onFilterValuesChange={onChange}
			/>
		),
		container,
	)
	return container
}

function remount(values: FilterTableValues): string[] {
	dispose?.()
	document.body.innerHTML = ''
	return names(mountAdvanced(values))
}

function pillTexts(container: HTMLElement): string[] {
	return [...container.querySelectorAll('.filter-table-pill')].map((p) => p.textContent ?? '')
}

function combobox(container: HTMLElement, label: string): HTMLInputElement {
	const found = container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)
	if (!found) throw new Error(`No combobox ${label}`)
	return found
}

function pick(input: HTMLInputElement, label: string): void {
	input.focus()
	input.dispatchEvent(new MouseEvent('click', { bubbles: true }))
	const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
		(o) => o.textContent === label,
	)
	if (!option) throw new Error(`No option ${label}`)
	option.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
	option.click()
}

test('select values prefixed with ! exclude, alone or with included values', () => {
	expect(remount({ category: ['!Lighting'] })).toEqual(['Planter', 'Speaker'])
	expect(remount({ tags: ['!sale'] })).toEqual(['Planter', 'Spotlight'])
	expect(remount({ tags: ['new', '!sale'] })).toEqual(['Spotlight'])
	expect(parseFilterTableSelect(['a', '!b'])).toEqual({ include: ['a'], exclude: ['b'] })
})

test('the is not operator prefixes the picked values and pills show them', () => {
	const onChange = vi.fn()
	const container = mountAdvanced({ category: ['Lighting'] }, onChange)
	tab(container, 'Filters').click()
	const operator = combobox(container, 'Category condition')
	expect(operator.value).toBe('is')

	pick(operator, 'is not')
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(onChange).toHaveBeenLastCalledWith({ category: ['!Lighting'] })
	expect(names(container)).toEqual(['Planter', 'Speaker'])
	expect(pillTexts(container)).toEqual(['Category: ≠ Lighting', 'Clear all'])

	tab(container, 'Filters').click()
	expect(operator.value).toBe('is not')
})

test('empty and not empty match missing values for every filter type', () => {
	expect(remount({ tags: [FILTER_TABLE_EMPTY] })).toEqual(['Planter'])
	expect(remount({ tags: [`!${FILTER_TABLE_EMPTY}`] })).toEqual(['Lamp', 'Speaker', 'Spotlight'])
	expect(remount({ tags: [FILTER_TABLE_EMPTY, 'sale'] })).toEqual(['Lamp', 'Planter', 'Speaker'])
	expect(remount({ note: FILTER_TABLE_EMPTY })).toEqual(['Planter', 'Speaker'])
	expect(remount({ note: `!${FILTER_TABLE_EMPTY}` })).toEqual(['Lamp', 'Spotlight'])
	expect(remount({ added: FILTER_TABLE_EMPTY })).toEqual(['Spotlight'])
	expect(remount({ stock: `!${FILTER_TABLE_EMPTY}` })).toEqual([
		'Lamp',
		'Planter',
		'Speaker',
		'Spotlight',
	])
})

test('None picks rows without a value, and is not None rows with one', () => {
	const onChange = vi.fn()
	const container = mountAdvanced({}, onChange)
	tab(container, 'Filters').click()
	expect(container.querySelector('input[aria-label="Note condition"]')).toBeNull()

	pick(input(container, 'Tags'), 'None')
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(onChange).toHaveBeenLastCalledWith({ tags: [FILTER_TABLE_EMPTY] })
	expect(names(container)).toEqual(['Planter'])
	expect(pillTexts(container)).toEqual(['Tags: None', 'Clear all'])

	tab(container, 'Filters').click()
	pick(combobox(container, 'Tags condition'), 'is not')
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(onChange).toHaveBeenLastCalledWith({ tags: [`!${FILTER_TABLE_EMPTY}`] })
	expect(names(container)).toEqual(['Lamp', 'Speaker', 'Spotlight'])
	expect(pillTexts(container)).toEqual(['Tags: ≠ None', 'Clear all'])
})

test('relative date bounds resolve against today', () => {
	const now = new Date(2026, 2, 31, 15)
	expect(resolveFilterTableDate('today', now)).toBe('2026-03-31')
	expect(resolveFilterTableDate('-6d', now)).toBe('2026-03-25')
	expect(resolveFilterTableDate('+1w', now)).toBe('2026-04-07')
	expect(resolveFilterTableDate('-1m', now)).toBe('2026-02-28')
	expect(resolveFilterTableDate('-1y', now)).toBe('2025-03-31')
	expect(resolveFilterTableDate('2026-01-02', now)).toBe('2026-01-02')
	expect(resolveFilterTableDate('', now)).toBe('')

	expect(remount({ added: '-6d..today' })).toEqual(['Lamp'])
	expect(remount({ added: '-29d..' })).toEqual(['Lamp', 'Planter'])
	expect(remount({ added: '..-30d' })).toEqual(['Speaker'])
})

test('date presets apply relative ranges and leaving one keeps its days', () => {
	const onChange = vi.fn()
	const container = mountAdvanced({}, onChange)
	tab(container, 'Filters').click()

	pick(combobox(container, 'Added condition'), 'Last 30 days')
	expect(input(container, 'Added').value).toBe(resolveFilterTableDate('-29d'))
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(onChange).toHaveBeenLastCalledWith({ added: '-29d..today' })
	expect(names(container)).toEqual(['Lamp', 'Planter'])
	expect(pillTexts(container)).toEqual(['Added: Last 30 days', 'Clear all'])

	tab(container, 'Filters').click()
	pick(combobox(container, 'Added condition'), 'Custom range')
	container.querySelector<HTMLButtonElement>('button[type="submit"]')?.click()
	expect(onChange).toHaveBeenLastCalledWith({
		added: `${resolveFilterTableDate('-29d')}..${resolveFilterTableDate('today')}`,
	})
})

test('signals read in match and getSearchText re-filter', () => {
	const [minStock, setMinStock] = createSignal(0)
	const [searchField, setSearchField] = createSignal<'name' | 'category'>('name')
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={[
					{
						key: 'stock',
						label: 'Stock',
						type: 'text',
						match: (row) => row.stock >= minStock(),
					},
				]}
				getRowId={(row) => row.id}
				defaultFilterValues={{ stock: 'x', q: 'l' }}
				getSearchText={(row) => row[searchField()]}
			/>
		),
		container,
	)
	expect(names(container)).toEqual(['Lamp', 'Planter', 'Spotlight'])
	setMinStock(1)
	expect(names(container)).toEqual(['Lamp'])
	setSearchField('category')
	setMinStock(0)
	expect(names(container)).toEqual(['Lamp', 'Spotlight'])
})

test('the filter form fits a narrow screen', async () => {
	await page.viewport(320, 640)
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<div style={{ width: '280px', 'font-size': '16px' }}>
				<FilterTable
					rows={rows}
					columns={columns}
					filters={[
						{ key: 'name', label: 'Name', type: 'text', group: 'Attributes' },
						{
							key: 'category',
							label: 'Category',
							type: 'select',
							group: 'Attributes',
						},
						{ key: 'stock', label: 'Stock', type: 'number-range' },
						{ key: 'added', label: 'Added', type: 'date-range' },
					]}
					getRowId={(row) => row.id}
				/>
			</div>
		),
		container,
	)
	tab(container, 'Filters').click()

	const form = container.querySelector<HTMLElement>('.filter-table-form')
	if (!form) throw new Error('No filter form')
	const right = container.firstElementChild?.getBoundingClientRect().right ?? 0
	const overflowing = [...form.querySelectorAll('*')].filter(
		(element) => element.getBoundingClientRect().right > right + 0.5,
	)
	expect(overflowing.map((element) => element.className)).toEqual([])
})

function mountNearby(extra: Partial<FilterTableProps<Row>> = {}): HTMLElement {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={[
					{ key: 'category', label: 'Category', type: 'select', multiple: false },
					{
						key: 'radius',
						label: 'Radius',
						type: 'text',
						inputMode: 'decimal',
						match: () => true,
						validate: (value, values) => {
							if (value === undefined) return undefined
							if (Number.isNaN(Number(value))) return 'Enter a number.'
							return values.category ? undefined : 'Pick a category.'
						},
					},
				]}
				getRowId={(row) => row.id}
				{...extra}
			/>
		),
		container,
	)
	tab(container, 'Filters').click()
	return container
}

function button(container: HTMLElement, label: string): HTMLButtonElement {
	const found = [...container.querySelectorAll('button')].find(
		(b) => b.textContent?.trim() === label,
	)
	if (!found) throw new Error(`No button ${label}`)
	return found
}

test.each(['Search', 'Reset'])('%s returns focus to the Results tab', (action) => {
	const container = mount()
	tab(container, 'Filters').click()
	type(input(container, 'Name'), 'Lamp')
	const control = button(container, action)
	control.focus()
	control.click()
	expect(document.activeElement).toBe(tab(container, 'Results'))
})

test('a single-choice select holds one string and replaces it', () => {
	const onChange = vi.fn()
	const container = mountNearby({ onFilterValuesChange: onChange })
	expect(container.querySelector('.filter-table-operator')).toBeNull()

	pick(input(container, 'Category'), 'Audio')
	pick(input(container, 'Category'), 'Lighting')
	button(container, 'Search').click()
	expect(onChange).toHaveBeenLastCalledWith({ category: 'Lighting' })
	expect(names(container)).toEqual(['Lamp', 'Spotlight'])

	const pill = container.querySelector<HTMLButtonElement>('.filter-table-pill')
	expect(pill?.textContent).toBe('Category: Lighting')
	pill?.click()
	expect(onChange).toHaveBeenLastCalledWith({})
})

test('validate blocks applying and shows the error at the field', () => {
	const onChange = vi.fn()
	const container = mountNearby({ onFilterValuesChange: onChange })
	const radius = input(container, 'Radius')
	expect(radius.inputMode).toBe('decimal')
	const error = () => container.querySelector('.filter-table-error')

	type(radius, 'far')
	expect(error()).toBeNull()
	button(container, 'Search').click()
	expect(onChange).not.toHaveBeenCalled()
	expect(tab(container, 'Filters').getAttribute('aria-selected')).toBe('true')
	expect(error()?.textContent).toBe('Enter a number.')
	expect(radius.value).toBe('far')
	expect(radius.getAttribute('aria-invalid')).toBe('true')
	expect(radius.getAttribute('aria-describedby')).toBe(error()?.id)
	expect(document.activeElement).toBe(radius)

	// Follows the edits, and sees the other filters.
	type(radius, '5')
	expect(error()?.textContent).toBe('Pick a category.')
	pick(input(container, 'Category'), 'Audio')
	expect(error()).toBeNull()
	expect(radius.hasAttribute('aria-invalid')).toBe(false)
	button(container, 'Search').click()
	expect(onChange).toHaveBeenLastCalledWith({ category: 'Audio', radius: '5' })

	// Reopening the form starts without errors.
	tab(container, 'Filters').click()
	type(input(container, 'Radius'), 'far')
	button(container, 'Search').click()
	expect(error()).not.toBeNull()
	tab(container, 'Results').click()
	tab(container, 'Filters').click()
	expect(error()).toBeNull()
})

test('validate blocks saving', () => {
	const onSave = vi.fn()
	const container = mountNearby({
		savedFilters: [{ name: 'Near', values: { category: 'Audio', radius: '5' } }],
		onSavedFiltersChange: onSave,
	})
	const error = () => container.querySelector('.filter-table-error')
	pick(input(container, 'Saved filters'), 'Near')
	type(input(container, 'Radius'), 'far')
	container.querySelector<HTMLButtonElement>('.filter-table-form-save-changes')?.click()
	expect(error()).not.toBeNull()
	button(container, 'Save as new').click()
	expect(container.querySelector('.filter-table-save')).toBeNull()

	// The form can still change while the name is typed.
	type(input(container, 'Radius'), '6')
	button(container, 'Save as new').click()
	const name = container.querySelector<HTMLInputElement>('.filter-table-save input')
	if (!name) throw new Error('No name field')
	type(name, 'Other')
	type(input(container, 'Radius'), 'far')
	button(container, 'Save').click()
	expect(onSave).not.toHaveBeenCalled()
	type(input(container, 'Radius'), '7')
	button(container, 'Save').click()
	expect(onSave).toHaveBeenLastCalledWith([
		{ name: 'Near', values: { category: 'Audio', radius: '5' } },
		{ name: 'Other', values: { category: 'Audio', radius: '7' } },
	])
})

test('passes onSearchCommit, normalizeSaved, and formatPill through', () => {
	const onSearchCommit = vi.fn(() => true)
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={columns}
				filters={[{ key: 'name', label: 'Name', type: 'text', formatPill: () => null }]}
				getRowId={(row) => row.id}
				defaultFilterValues={{ name: 'lamp' }}
				savedFilters={[{ name: 'Lamps', values: { name: 'lamp', gone: 'x' } }]}
				normalizeSaved={({ gone: _, ...values }) => values}
				onSearchCommit={onSearchCommit}
			/>
		),
		container,
	)
	expect(container.querySelector('.filter-table-pills')).toBeNull()
	expect(tab(container, 'Filters').textContent).toBe('Filters')
	const picker = container.querySelector<HTMLInputElement>('input[aria-label="Saved filters"]')
	expect(picker?.value).toBe('Lamps')
	const search = container.querySelector<HTMLInputElement>('input[type="search"]')
	if (!search) throw new Error('No quick search')
	type(search, 'zzz')
	expect(onSearchCommit).toHaveBeenLastCalledWith('zzz')
	expect(names(container)).toEqual(['Lamp'])
})

test('a changed saved filter keeps its name readable on a narrow screen', async () => {
	await page.viewport(390, 844)
	const container = mountNearby({
		savedFilters: [{ name: 'Arista inventory', values: { category: 'Audio', radius: '5' } }],
		onSavedFiltersChange: () => {},
	})
	pick(input(container, 'Saved filters'), 'Arista inventory')
	type(input(container, 'Radius'), '6')
	input(container, 'Radius').focus()
	const name = container.querySelector('.filter-table-saved-field .combobox-option-label')
	const mark = container.querySelector('.filter-table-saved-field .combobox-detail')
	if (!name || !mark) throw new Error('Not marked as changed')
	expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)
	expect(mark.clientWidth).toBe(8)
	const tops = [...container.querySelectorAll('.filter-table-form-actions button')].map(
		(action) => action.getBoundingClientRect().top,
	)
	expect(tops).toHaveLength(3)
	expect(new Set(tops).size).toBe(1)
	expect(button(container, 'Reset').getAttribute('aria-label')).toBe('Reset')
})

test('both counted tabs fit beside the column button at 320px', async () => {
	await page.viewport(320, 640)
	const container = mountNearby({
		showColumnCustomizer: true,
		defaultFilterValues: { category: 'Audio' },
	})
	container.style.paddingInline = '0.75rem'
	// Padding of the tab row and toolbar must not eat into the room for the button.
	for (const row of container.querySelectorAll<HTMLElement>(
		'.filter-table-tabs, .data-table-toolbar',
	)) {
		row.style.paddingInline = '0.75rem'
	}
	tab(container, 'Results').click()
	const customizer = container.querySelector('.data-table-customizer')
	if (!customizer) throw new Error('No column button')
	const filtersTab = tab(container, 'Filters')
	expect(filtersTab.textContent).toBe('Filters1')
	const rect = filtersTab.getBoundingClientRect()
	expect(rect.top).toBe(tab(container, 'Results').getBoundingClientRect().top)
	expect(rect.right).toBeLessThanOrEqual(customizer.getBoundingClientRect().left)
})

test('Search stays in view above the end of a long form at 390px', async () => {
	await page.viewport(390, 844)
	const container = mountNearby({
		savedFilters: [],
		onSavedFiltersChange: () => {},
		filters: Array.from({ length: 30 }, (_, i) => ({
			key: `field${i}`,
			label: `Field ${i}`,
			type: 'text',
			match: () => true,
		})),
	})
	expect(input(container, 'Field 29').getBoundingClientRect().top).toBeGreaterThan(innerHeight)
	const search = button(container, 'Search').getBoundingClientRect()
	expect(search.top).toBeGreaterThan(0)
	expect(search.bottom).toBeLessThanOrEqual(innerHeight)
	const field = input(container, 'Field 0')
	type(field, 'Lamp')
	button(container, 'Save').click()
	const name = container.querySelector('.filter-table-save input')
	if (!name) throw new Error('No save name input')
	await vi.waitFor(() => expect(document.activeElement).toBe(name))
	expect(name.getBoundingClientRect().top).toBeGreaterThanOrEqual(
		button(container, 'Search').getBoundingClientRect().bottom,
	)
	expect(name.getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight)
})

test('a narrow screen has the column button beside the tabs, above one toolbar row', async () => {
	await page.viewport(360, 800)
	const container = mountNearby({
		savedFilters: [{ name: 'Arista inventory', values: { category: 'Audio' } }],
		onSavedFiltersChange: () => {},
		savedLayouts: [],
		onSavedLayoutsChange: () => {},
		showColumnCustomizer: true,
	})
	tab(container, 'Results').click()
	const rect = (selector: string): DOMRect => {
		const element = container.querySelector(selector)
		if (!element) throw new Error(`No ${selector}`)
		return element.getBoundingClientRect()
	}
	const expectTwoRows = (): void => {
		const search = rect('.filter-table-search')
		const saved = rect('.filter-table-saved')
		const columnsButton = rect('.data-table-customizer')
		expect(saved.left).toBeGreaterThanOrEqual(search.right)
		const filtersTab = tab(container, 'Filters').getBoundingClientRect()
		expect(columnsButton.left).toBeGreaterThanOrEqual(filtersTab.right)
		expect(columnsButton.right).toBeCloseTo(saved.right, 0)
		expect(columnsButton.top).toBeGreaterThanOrEqual(rect('.filter-table').top)
		expect(columnsButton.bottom).toBeLessThanOrEqual(rect('.filter-table-tabs').bottom)
		expect(saved.top).toBeLessThan(search.bottom)
		expect(search.width).toBeGreaterThan(130)
	}
	expectTwoRows()
	expect(container.querySelector('.data-table-customizer-button')?.textContent).toContain(
		'Columns',
	)
	const picker = container.querySelector<HTMLInputElement>('.filter-table-saved input')
	if (!picker) throw new Error('No saved filter picker')
	pick(picker, 'Arista inventory')
	expectTwoRows()
	expect(rect('.filter-table-pills').top).toBeGreaterThanOrEqual(
		rect('.filter-table-search').bottom,
	)
})
