import { createSignal, For } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'
import {
	createFilters,
	FilterDialog,
	FilterForm,
	FilterPills,
	FilterSearch,
	FilterTable,
	type FilterLabels,
	type FilterOptions,
	type FilterTableFilter,
	type FilterTableSavedFilter,
	type FilterTableValues,
	SavedFilterPicker,
} from '..'
import '../styles.css'

type Row = { name: string; category: string }

const rows: Row[] = [
	{ name: 'Lamp', category: 'Lighting' },
	{ name: 'Planter', category: 'Decor' },
	{ name: 'Spotlight', category: 'Lighting' },
]

const filters: FilterTableFilter<Row>[] = [{ key: 'name', label: 'Name', type: 'text' }]

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	vi.useRealTimers()
	document.body.innerHTML = ''
})

/** The filter components around a plain list, without a table. */
function mount(options: Partial<FilterOptions<Row>> = {}): HTMLElement {
	const container = document.createElement('div')
	document.body.append(container)
	function View() {
		// Not spread, which would read the getters once.
		const state = createFilters<Row>(
			Object.assign(options, { filters: options.filters ?? filters, rows }),
		)
		return (
			<>
				<FilterSearch state={state} />
				<SavedFilterPicker state={state} />
				<FilterPills state={state} />
				<FilterForm state={state} />
				<ul class="rows">
					<For each={state.filteredRows()}>{(row) => <li>{row.name}</li>}</For>
				</ul>
			</>
		)
	}
	dispose = render(() => <View />, container)
	return container
}

function names(container: HTMLElement): string[] {
	return [...container.querySelectorAll('.rows li')].map((li) => li.textContent ?? '')
}

function find<T extends HTMLElement = HTMLButtonElement>(container: HTMLElement, selector: string) {
	const found = container.querySelector<T>(selector)
	if (!found) throw new Error(`Nothing matches ${selector}`)
	return found
}

function type(input: HTMLInputElement, text: string): void {
	input.value = text
	input.dispatchEvent(new InputEvent('input', { bubbles: true }))
}

const nameField = (container: HTMLElement) =>
	find<HTMLInputElement>(container, '.filter-table-field input')
const submit = (container: HTMLElement) =>
	find(container, '.filter-table-form button[type="submit"]').click()
const pill = (container: HTMLElement) => find(container, '.filter-table-pill')

test('uncontrolled: applies through the form and removes through a pill', () => {
	const onValuesChange = vi.fn()
	const container = mount({ onValuesChange })

	type(nameField(container), 'la')
	expect(names(container)).toHaveLength(3)
	submit(container)
	expect(names(container)).toEqual(['Lamp', 'Planter'])
	expect(onValuesChange).toHaveBeenLastCalledWith({ name: 'la' })

	pill(container).click()
	expect(names(container)).toHaveLength(3)
	expect(nameField(container).value).toBe('')
	expect(container.querySelector('.filter-table-pills')).toBeNull()
})

test('controlled: the owner holds the values', () => {
	const [values, setValues] = createSignal<FilterTableValues>({ name: 'lamp' })
	const onValuesChange = vi.fn()
	const container = mount({ values, onValuesChange })
	expect(names(container)).toEqual(['Lamp'])

	type(nameField(container), 'spot')
	submit(container)
	expect(onValuesChange).toHaveBeenLastCalledWith({ name: 'spot' })
	// Not taken over until the owner passes it back.
	expect(names(container)).toEqual(['Lamp'])

	setValues({ name: 'spot' })
	expect(names(container)).toEqual(['Spotlight'])
	expect(nameField(container).value).toBe('spot')
	pill(container).click()
	expect(onValuesChange).toHaveBeenLastCalledWith({})
})

test('the search is debounced', () => {
	vi.useFakeTimers()
	const onValuesChange = vi.fn()
	const container = mount({ onValuesChange, searchDebounce: 200 })

	type(find<HTMLInputElement>(container, 'input[type="search"]'), 'plant')
	vi.advanceTimersByTime(199)
	expect(onValuesChange).not.toHaveBeenCalled()
	vi.advanceTimersByTime(1)
	expect(onValuesChange).toHaveBeenLastCalledWith({ q: 'plant' })
	expect(names(container)).toEqual(['Planter'])
})

test('saved filters are applied and deleted without a table', () => {
	const [savedFilters, setSavedFilters] = createSignal<FilterTableSavedFilter[]>([
		{ name: 'Lamps', values: { name: 'lamp' } },
	])
	const container = mount({
		savedFilters,
		onSavedFiltersChange: setSavedFilters,
		defaultValues: { name: 'lamp' },
	})

	find(container, 'button[aria-label="Delete saved filter Lamps"]').click()
	find(container, '.filter-table-button-danger').click()
	expect(savedFilters()).toEqual([])
	expect(container.querySelector('.filter-table-saved')).toBeNull()
	// The delete button is gone.
	expect(document.activeElement?.getAttribute('type')).toBe('submit')
})

test('labels translate the pill names and follow changes', () => {
	const [labels, setLabels] = createSignal<FilterLabels>({
		removeFilter: 'Filter entfernen',
		appliedFilters: 'Aktive Filter',
	})
	const container = mount({
		defaultValues: { name: 'lamp' },
		get labels() {
			return labels()
		},
	})
	const list = find<HTMLUListElement>(container, '.filter-table-pills')
	expect(list.getAttribute('aria-label')).toBe('Aktive Filter')
	expect(pill(container).getAttribute('aria-label')).toBe('Filter entfernen Name: lamp')

	setLabels({})
	expect(list.getAttribute('aria-label')).toBe('Applied filters')
	expect(pill(container).getAttribute('aria-label')).toBe('Remove filter Name: lamp')
})

test('FilterTable takes labels, and its flat props win', () => {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<FilterTable
				rows={rows}
				columns={[{ key: 'name', label: 'Name' }]}
				filters={filters}
				getRowId={(row) => row.name}
				defaultFilterValues={{ name: 'lamp' }}
				labels={{ removeFilter: 'Filter entfernen', apply: 'Suchen', reset: 'Leeren' }}
				applyLabel="Anwenden"
			/>
		),
		container,
	)
	expect(pill(container).getAttribute('aria-label')).toBe('Filter entfernen Name: lamp')
	const form = find<HTMLElement>(container, '.filter-table-form')
	expect(form.textContent).toContain('Anwenden')
	expect(form.textContent).toContain('Leeren')
})

// Live mode, dependent filters and asynchronous saving.

const places: FilterTableFilter<Row>[] = [
	{
		key: 'near',
		label: 'Near',
		type: 'select',
		multiple: false,
		options: [
			{ value: 'home', label: 'Home' },
			{ value: 'work', label: 'Work' },
		],
		clearKeys: ['radius'],
		formatPill: (value, values) => `Near ${value} (${values.radius} km)`,
		match: () => true,
	},
	{
		key: 'radius',
		label: 'Radius',
		type: 'text',
		formatPill: () => null,
		validate: (value) =>
			value !== undefined && Number.isNaN(Number(value)) ? 'Enter a number.' : undefined,
		match: () => true,
	},
	{ key: 'name', label: 'Name', type: 'text' },
]

/** The map page's host: near always has a radius, and a radius needs near. */
function normalising(initial: FilterTableValues = {}) {
	const [values, setValues] = createSignal(initial)
	const onValuesChange = vi.fn((next: FilterTableValues) => {
		const { radius, ...rest } = next
		setValues(next.near ? { ...rest, radius: radius ?? '10' } : rest)
	})
	return { values, setValues, onValuesChange }
}

function field(container: HTMLElement, label: string): HTMLInputElement {
	const found = [...container.querySelectorAll('label')].find((l) => l.textContent === label)
	if (!found) throw new Error(`No field ${label}`)
	return find<HTMLInputElement>(container, `[id="${found.htmlFor}"]`)
}

function button(container: HTMLElement, label: string): HTMLButtonElement {
	const found = [...container.querySelectorAll('button')].find(
		(b) => b.textContent?.trim() === label,
	)
	if (!found) throw new Error(`No button ${label}`)
	return found
}

function pick(input: HTMLInputElement, label: string): void {
	input.focus()
	input.click()
	const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find(
		(o) => o.querySelector('.combobox-option-label')?.textContent === label,
	)
	if (!option) throw new Error(`No option ${label}`)
	option.click()
	input.blur()
}

function commit(input: HTMLInputElement, text: string): void {
	type(input, text)
	input.dispatchEvent(new Event('change', { bubbles: true }))
}

function press(input: HTMLInputElement, key: string): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
	input.dispatchEvent(event)
	return event
}

const pillTexts = (container: HTMLElement) =>
	[...container.querySelectorAll('.filter-table-pill:not(.filter-table-pill-clear)')].map(
		(p) => p.textContent,
	)

const searchBox = (container: HTMLElement) =>
	find<HTMLInputElement>(container, 'input[type="search"]')

test('live: applies discrete changes at once and follows the normalising host', () => {
	const host = normalising()
	const container = mount({ ...host, filters: places, mode: 'live' })
	expect(container.querySelector('.filter-table-form button[type="submit"]')).toBeNull()

	pick(field(container, 'Near'), 'Home')
	expect(host.values()).toEqual({ near: 'home', radius: '10' })
	expect(field(container, 'Radius').value).toBe('10')
	// Radius is folded into the near pill.
	expect(pillTexts(container)).toEqual(['Near home (10 km)'])

	pill(container).click()
	expect(host.onValuesChange).toHaveBeenLastCalledWith({})
	expect(field(container, 'Radius').value).toBe('')
})

test('live: text applies on change or Enter, not while typing', () => {
	const host = normalising({ near: 'home', radius: '10' })
	const container = mount({ ...host, filters: places, mode: 'live' })
	const radius = field(container, 'Radius')

	type(radius, '25')
	expect(host.onValuesChange).not.toHaveBeenCalled()
	radius.dispatchEvent(new Event('change', { bubbles: true }))
	expect(host.values().radius).toBe('25')

	type(radius, '30')
	expect(press(radius, 'Enter').defaultPrevented).toBe(true)
	expect(host.values().radius).toBe('30')

	// An implicit submission commits without reloading the page.
	type(radius, '35')
	const submitted = new SubmitEvent('submit', { bubbles: true, cancelable: true })
	find<HTMLFormElement>(container, '.filter-table-form-fields').dispatchEvent(submitted)
	expect(submitted.defaultPrevented).toBe(true)
	expect(host.values().radius).toBe('35')

	// An emptied near takes the radius with it, in the draft too.
	pick(field(container, 'Near'), 'Any')
	expect(host.onValuesChange).toHaveBeenLastCalledWith({})
	expect(field(container, 'Radius').value).toBe('')
})

test('live: an invalid field keeps its applied value and text, others still apply', () => {
	const host = normalising({ near: 'home', radius: '10' })
	const container = mount({ ...host, filters: places, mode: 'live' })
	const radius = field(container, 'Radius')
	const name = field(container, 'Name')
	const error = () => container.querySelector('.filter-table-error')?.textContent

	type(radius, 'far')
	expect(error()).toBeUndefined()
	radius.dispatchEvent(new Event('change', { bubbles: true }))
	expect(error()).toBe('Enter a number.')
	expect(host.onValuesChange).not.toHaveBeenCalled()

	commit(name, 'lamp')
	expect(host.values()).toEqual({ near: 'home', radius: '10', name: 'lamp' })
	expect(radius.value).toBe('far')
	expect(error()).toBe('Enter a number.')

	type(name, 'lampsh')
	host.setValues({ near: 'work', radius: '10', name: 'lamp' })
	expect(name.value).toBe('lampsh')
	expect(radius.value).toBe('far')
	expect(error()).toBe('Enter a number.')

	// A value the host changes itself replaces the text.
	host.setValues({ near: 'work', radius: '5' })
	expect(radius.value).toBe('5')
	expect(error()).toBeUndefined()
})

test('live: a loaded saved filter applies at once and stays loaded while edited', () => {
	const onSavedFilterApplied = vi.fn()
	const [savedFilters, setSavedFilters] = createSignal<FilterTableSavedFilter[]>([
		{ name: 'Lamps', values: { name: 'lamp' } },
	])
	const onValuesChange = vi.fn()
	const container = mount({
		mode: 'live',
		savedFilters,
		onSavedFiltersChange: (next) => {
			setSavedFilters(next)
		},
		onSavedFilterApplied,
		onValuesChange,
	})
	const picker = field(container, 'Saved filters')
	const remove = () => container.querySelector('button[aria-label="Delete saved filter Lamps"]')

	pick(picker, 'Lamps')
	expect(onValuesChange).toHaveBeenLastCalledWith({ name: 'lamp' })
	expect(onSavedFilterApplied).toHaveBeenCalledWith(savedFilters()[0])

	commit(field(container, 'Name'), 'plant')
	expect(names(container)).toEqual(['Planter'])
	expect(picker.value).toBe('Lamps')
	expect(remove()).not.toBeNull()

	find(container, '.filter-table-form-save-changes').click()
	expect(savedFilters()).toEqual([{ name: 'Lamps', values: { name: 'plant' } }])

	button(container, 'Save as new').click()
	type(find<HTMLInputElement>(container, '.filter-table-save input'), 'Copy')
	find(container, '.filter-table-save button[type="submit"]').click()
	expect(picker.value).toBe('Copy')
	commit(field(container, 'Name'), 'spot')
	expect(picker.value).toBe('Copy')

	commit(field(container, 'Name'), '')
	expect(picker.value).toBe('')
})

test('a disabled filter is neither validated, applied, nor saved', () => {
	const onValuesChange = vi.fn()
	const onSavedFiltersChange = vi.fn()
	const container = mount({
		filters: [
			places[2] as FilterTableFilter<Row>,
			{ ...(places[1] as FilterTableFilter<Row>), disabled: (values) => !values.name },
		],
		savedFilters: [],
		onValuesChange,
		onSavedFiltersChange,
	})
	const radius = field(container, 'Radius')
	expect(radius.disabled).toBe(true)
	type(field(container, 'Name'), 'lamp')
	expect(radius.disabled).toBe(false)
	type(radius, 'far')
	type(field(container, 'Name'), '')
	expect(radius.disabled).toBe(true)
	// Only the disabled filter is set, so there is nothing to save.
	expect(button(container, 'Save').disabled).toBe(true)

	submit(container)
	expect(onValuesChange).toHaveBeenLastCalledWith({})
	expect(container.querySelector('.filter-table-error')).toBeNull()

	type(field(container, 'Name'), 'lamp')
	type(radius, '5')
	type(field(container, 'Name'), '')
	type(searchBox(container), 'x')
	button(container, 'Save').click()
	type(find<HTMLInputElement>(container, '.filter-table-save input'), 'A')
	find(container, '.filter-table-save button[type="submit"]').click()
	expect(onSavedFiltersChange).toHaveBeenLastCalledWith([{ name: 'A', values: { q: 'x' } }])
})

test('emptying a field clears its dependents in the draft', () => {
	const container = mount({ filters: places, defaultValues: { near: 'home', radius: '5' } })
	pick(field(container, 'Near'), 'Any')
	expect(field(container, 'Radius').value).toBe('')
})

/** A saving host whose answer the test settles; `optimistic` lists the entry at once. */
function asyncHost(optimistic = false) {
	const initial: FilterTableSavedFilter[] = [{ name: 'Old', values: { name: 'lamp' } }]
	const [savedFilters, setSavedFilters] = createSignal(initial)
	let settle: { resolve: (ok?: boolean) => void; reject: (error: Error) => void } | undefined
	const onSavedFiltersChange = vi.fn((next: FilterTableSavedFilter[]) => {
		const before = savedFilters()
		if (optimistic) setSavedFilters(next)
		return new Promise<boolean | void>((resolve, reject) => {
			settle = {
				resolve: (ok) => {
					if (ok === false) setSavedFilters(before)
					else setSavedFilters(next)
					resolve(ok)
				},
				reject: (error) => {
					setSavedFilters(before)
					reject(error)
				},
			}
		})
	})
	return {
		savedFilters,
		onSavedFiltersChange,
		resolve: async (ok?: boolean) => {
			settle?.resolve(ok)
			await Promise.resolve()
		},
		reject: async () => {
			settle?.reject(new Error('offline'))
			await Promise.resolve()
		},
	}
}

function startSave(container: HTMLElement, name: string): void {
	button(container, 'Save as new').click()
	type(find<HTMLInputElement>(container, '.filter-table-save input'), name)
	find(container, '.filter-table-save button[type="submit"]').click()
}

test.each([false, true])('async saving waits for the host (optimistic: %s)', async (optimistic) => {
	const host = asyncHost(optimistic)
	const container = mount({
		savedFilters: host.savedFilters,
		onSavedFiltersChange: host.onSavedFiltersChange,
	})
	const picker = field(container, 'Saved filters')
	const nameInput = () => container.querySelector<HTMLInputElement>('.filter-table-save input')
	const saveSubmit = () => find(container, '.filter-table-save button[type="submit"]')
	pick(picker, 'Old')
	commit(field(container, 'Name'), 'plant')

	startSave(container, 'New')
	expect(saveSubmit().disabled).toBe(true)
	expect(find(container, '.filter-table-form-save-changes').disabled).toBe(true)
	// Asking is harmless meanwhile; only the confirmation waits.
	find(container, '[aria-label^="Delete saved filter"]').click()
	expect(find(container, '.filter-table-button-danger').disabled).toBe(true)
	find(container, 'dialog .modal-footer button').click()
	expect(container.querySelector('.filter-table-save-hint')?.textContent).toBe('')
	find<HTMLFormElement>(container, '.filter-table-save').requestSubmit()
	expect(host.onSavedFiltersChange).toHaveBeenCalledTimes(1)

	await host.resolve(false)
	expect(nameInput()?.value).toBe('New')
	expect(saveSubmit().disabled).toBe(false)
	expect(picker.value).toBe('Old')

	saveSubmit().click()
	await host.reject()
	expect(nameInput()?.value).toBe('New')
	expect(picker.value).toBe('Old')

	saveSubmit().click()
	type(field(container, 'Name'), 'spot')
	await host.resolve()
	expect(nameInput()).toBeNull()
	expect(picker.value).toBe('New')
	expect(field(container, 'Name').value).toBe('spot')
})

test('deleting waits for the host and keeps the entry on failure', async () => {
	const host = asyncHost()
	const container = mount({
		savedFilters: host.savedFilters,
		onSavedFiltersChange: host.onSavedFiltersChange,
	})
	const picker = field(container, 'Saved filters')
	pick(picker, 'Old')
	const remove = () => find(container, '[aria-label="Delete saved filter Old"]')
	remove().click()
	find(container, '.filter-table-button-danger').click()
	remove().click()
	expect(find(container, '.filter-table-button-danger').disabled).toBe(true)
	await host.reject()
	expect(find(container, '.filter-table-button-danger').disabled).toBe(false)
	expect(picker.value).toBe('Old')
})

test('a synchronous false keeps the save form open', () => {
	const container = mount({
		defaultValues: { name: 'lamp' },
		savedFilters: [],
		onSavedFiltersChange: () => false,
	})
	button(container, 'Save').click()
	type(find<HTMLInputElement>(container, '.filter-table-save input'), 'A')
	find(container, '.filter-table-save button[type="submit"]').click()
	expect(find<HTMLInputElement>(container, '.filter-table-save input').value).toBe('A')
})

test('normalizeSaved matches and applies without changing the stored entry', () => {
	const stored: FilterTableSavedFilter[] = [
		{ name: 'Lamps', values: { name: 'lamp', gone: 'x' } },
	]
	const onValuesChange = vi.fn()
	const onSavedFilterApplied = vi.fn()
	const container = mount({
		savedFilters: stored,
		normalizeSaved: ({ gone: _, ...values }) => values,
		defaultValues: { name: 'lamp' },
		onValuesChange,
		onSavedFilterApplied,
	})
	const picker = field(container, 'Saved filters')
	expect(picker.value).toBe('Lamps')
	expect(button(container, 'Save as new')).toBeTruthy()
	expect(find(container, '.filter-table-form-save-changes').disabled).toBe(true)

	type(field(container, 'Name'), 'plant')
	pick(picker, 'Lamps')
	expect(field(container, 'Name').value).toBe('lamp')
	expect(find(container, '.filter-table-form-save-changes').disabled).toBe(true)
	submit(container)
	type(field(container, 'Name'), 'plant')
	submit(container)
	pick(find<HTMLInputElement>(container, 'input[aria-label="Saved filters"]'), 'Lamps')
	expect(onValuesChange).toHaveBeenLastCalledWith({ name: 'lamp' })
	expect(onSavedFilterApplied).toHaveBeenLastCalledWith(stored[0])
	expect(stored[0]?.values).toEqual({ name: 'lamp', gone: 'x' })
})

test('a search alone can be saved, stays the origin, and clears with it', () => {
	const [savedFilters, setSavedFilters] = createSignal<FilterTableSavedFilter[]>([])
	const container = mount({
		savedFilters,
		onSavedFiltersChange: (next) => {
			setSavedFilters(next)
		},
	})
	expect(button(container, 'Save').disabled).toBe(true)
	type(searchBox(container), 'lamp')
	button(container, 'Save').click()
	type(find<HTMLInputElement>(container, '.filter-table-save input'), 'S')
	find(container, '.filter-table-save button[type="submit"]').click()
	expect(savedFilters()).toEqual([{ name: 'S', values: { q: 'lamp' } }])

	// Still the picked one once edited.
	type(searchBox(container), 'lam')
	const picker = find<HTMLInputElement>(container, '.filter-table-saved input')
	expect(picker.value).toBe('S')
	find(container, '[aria-label="Clear saved filter S"]').click()
	expect(searchBox(container).value).toBe('')
	expect(picker.value).toBe('')
	expect(names(container)).toHaveLength(3)
})

test('onSearchCommit takes over the text it handles', () => {
	vi.useFakeTimers()
	const [values, setValues] = createSignal<FilterTableValues>({ q: 'old' })
	const onSearchCommit = vi.fn((text: string) => {
		if (!text.startsWith('@')) return false
		// The host reacts by dropping the search.
		setValues({})
		return true
	})
	const container = mount({
		values,
		onValuesChange: setValues,
		onSearchCommit,
		searchDebounce: 100,
	})
	const box = searchBox(container)

	type(box, ' @47,11 ')
	vi.advanceTimersByTime(100)
	expect(onSearchCommit.mock.calls).toEqual([['@47,11']])
	expect(values()).toEqual({})
	expect(box.value).toBe(' @47,11 ')
	setValues({ name: 'lamp' })
	expect(box.value).toBe(' @47,11 ')

	press(box, 'Enter')
	expect(onSearchCommit).toHaveBeenCalledTimes(2)

	// A change while the text is still pending does not apply it as the search.
	setValues({ name: 'lamp' })
	type(box, '@1')
	pill(container).click()
	vi.advanceTimersByTime(100)
	expect(values()).toEqual({})
	expect(box.value).toBe('@1')

	type(box, 'plant')
	press(box, 'Enter')
	expect(values()).toEqual({ q: 'plant' })
	press(box, 'Enter')
	expect(onSearchCommit).toHaveBeenCalledTimes(4)

	type(box, '')
	vi.advanceTimersByTime(100)
	expect(values()).toEqual({})
	expect(onSearchCommit).toHaveBeenCalledTimes(4)

	// Another search set by the host replaces handled text.
	type(box, '@2')
	press(box, 'Enter')
	setValues({ q: 'else' })
	expect(box.value).toBe('else')
})

test('live: clearing drops invalid text even if nothing was applied', () => {
	const [values] = createSignal<FilterTableValues>({})
	const container = mount({ values, filters: places.slice(1), mode: 'live' })
	commit(field(container, 'Radius'), 'far')
	expect(container.querySelector('.filter-table-error')).not.toBeNull()
	button(container, 'Reset').click()
	expect(field(container, 'Radius').value).toBe('')
	expect(container.querySelector('.filter-table-error')).toBeNull()
})

test.each(['submit', 'live'] as const)(
	'the actions of a %s dialog leave no fields showing below them',
	async (mode) => {
		await page.viewport(390, 500)
		const container = document.createElement('div')
		document.body.append(container)
		dispose = render(() => {
			const state = createFilters<Row>({
				mode,
				rows,
				filters: Array.from({ length: 20 }, (_, i) => ({
					key: `field${i}`,
					label: `Field ${i}`,
					type: 'text' as const,
					match: () => true,
				})),
			})
			return <FilterDialog state={state} />
		}, container)
		find(container, '.filter-table-dialog-button').click()
		const body = find(document.body, '.modal-body').getBoundingClientRect()
		const actions = find(document.body, '.filter-table-form-actions').getBoundingClientRect()
		if (mode === 'submit') expect(actions.bottom).toBeCloseTo(body.bottom, 0)
		// Scrolls with the fields: the dialog's footer is the one in reach.
		else expect(actions.top).toBeGreaterThan(body.bottom)
	},
)
