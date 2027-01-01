import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	createFilters,
	FilterDialog,
	type FilterOptions,
	type FilterState,
	type FilterTableFilter,
	type FilterTableSavedFilter,
} from '..'
import '../styles.css'

type Row = { name: string }

const rows: Row[] = [{ name: 'Lamp' }, { name: 'Planter' }, { name: 'Spotlight' }]

const filters: FilterTableFilter<Row>[] = [{ key: 'name', label: 'Name', type: 'text' }]

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.innerHTML = ''
})

function mount(options: Partial<FilterOptions<Row>> = {}, counted = true): FilterState<Row> {
	const container = document.createElement('div')
	document.body.append(container)
	let state: FilterState<Row> | undefined
	function View() {
		// Not spread, which would read the getters once.
		const filterState = createFilters<Row>(
			Object.assign(options, { filters: options.filters ?? filters, rows }),
		)
		state = filterState
		return (
			<FilterDialog
				state={filterState}
				resultCount={counted ? () => filterState.filteredRows().length : undefined}
			/>
		)
	}
	dispose = render(() => <View />, container)
	return state as FilterState<Row>
}

function find<T extends HTMLElement = HTMLButtonElement>(selector: string): T {
	const found = document.querySelector<T>(selector)
	if (!found) throw new Error(`Nothing matches ${selector}`)
	return found
}

const opener = () => find('.filter-table-dialog-button')
const dialog = () => document.querySelector('dialog.filter-table-dialog')
const nameField = () => find<HTMLInputElement>('.filter-table-field input:not([role])')
const footerButton = () => find('.modal-footer button')
const button = (text: string) => {
	const found = [...document.querySelectorAll('dialog button')].find(
		(candidate) => candidate.textContent?.trim() === text,
	)
	if (!(found instanceof HTMLButtonElement)) throw new Error(`No button ${text}`)
	return found
}

test('the button names the applied count', () => {
	const state = mount()
	expect(opener().getAttribute('aria-haspopup')).toBe('dialog')
	expect(opener().getAttribute('aria-label')).toBe('Filters')
	expect(opener().querySelector('.filter-table-badge')).toBeNull()

	state.setValues({ name: 'lamp' })
	expect(opener().getAttribute('aria-label')).toBe('Filters (1)')
	expect(opener().querySelector('.filter-table-badge')?.textContent).toBe('1')
})

test('submit: opens with the applied values and closes on apply', async () => {
	const state = mount({ defaultValues: { name: 'la' } })
	expect(dialog()).toBeNull()
	opener().click()
	expect(nameField().value).toBe('la')
	expect(document.querySelector('.modal-footer')).toBeNull()

	await userEvent.fill(nameField(), 'spot')
	expect(state.values()).toEqual({ name: 'la' })
	find('dialog button[type="submit"]').click()
	expect(state.values()).toEqual({ name: 'spot' })
	expect(dialog()).toBeNull()
	expect(document.activeElement).toBe(opener())
})

test('submit: closing discards the edits, reset closes', async () => {
	const state = mount({ defaultValues: { name: 'la' } })
	opener().click()
	await userEvent.fill(nameField(), 'spot')
	await userEvent.keyboard('{Escape}')
	expect(dialog()).toBeNull()
	expect(state.values()).toEqual({ name: 'la' })
	expect(document.activeElement).toBe(opener())

	opener().click()
	expect(nameField().value).toBe('la')
	button('Reset').click()
	expect(state.values()).toEqual({})
	expect(dialog()).toBeNull()
})

test('live: the footer counts the results and closes', async () => {
	const state = mount({ mode: 'live' })
	opener().click()
	expect(footerButton().textContent).toBe('Show 3 results')
	expect(document.querySelector('dialog button[type="submit"]')).toBeNull()

	await userEvent.fill(nameField(), 'spot')
	await userEvent.keyboard('{Enter}')
	expect(state.values()).toEqual({ name: 'spot' })
	expect(footerButton().textContent).toBe('Show 1 result')
	expect(dialog()).not.toBeNull()

	button('Reset').click()
	expect(footerButton().textContent).toBe('Show 3 results')
	expect(dialog()).not.toBeNull()

	await userEvent.click(footerButton())
	expect(dialog()).toBeNull()
	expect(document.activeElement).toBe(opener())
})

test('live: Escape keeps what was typed', async () => {
	const state = mount({ mode: 'live' })
	opener().click()
	await userEvent.fill(nameField(), 'plant')
	await userEvent.keyboard('{Escape}')
	expect(dialog()).toBeNull()
	expect(state.values()).toEqual({ name: 'plant' })
})

test('live: the footer button keeps the dialog open for an invalid field', async () => {
	const state = mount({
		mode: 'live',
		filters: [{ ...filters[0], validate: (value) => (value === 'x' ? 'No x.' : undefined) }],
	})
	opener().click()
	await userEvent.fill(nameField(), 'x')
	footerButton().click()
	expect(dialog()?.querySelector('.filter-table-error')?.textContent).toBe('No x.')
	footerButton().click()
	expect(dialog()).not.toBeNull()

	await userEvent.fill(nameField(), 'lamp')
	footerButton().click()
	expect(dialog()).toBeNull()
	expect(state.values()).toEqual({ name: 'lamp' })
})

test('live: without a count the footer button closes', () => {
	mount({ mode: 'live' }, false)
	opener().click()
	expect(footerButton().textContent).toBe('Close')
})

test('the delete confirmation opens on top and leaves the dialog', async () => {
	const [savedFilters, setSavedFilters] = createSignal<FilterTableSavedFilter[]>([
		{ name: 'Lamps', values: { name: 'lamp' } },
		{ name: 'Spots', values: { name: 'spot' } },
	])
	mount({
		savedFilters,
		onSavedFiltersChange: setSavedFilters,
		defaultValues: { name: 'lamp' },
	})
	opener().click()
	const trash = () => find('button[aria-label="Delete saved filter Lamps"]')

	trash().click()
	await userEvent.keyboard('{Escape}')
	expect(document.querySelector('[role="alertdialog"]')).toBeNull()
	expect(dialog()).not.toBeNull()

	trash().click()
	await userEvent.click(find('.filter-table-button-danger'))
	expect(savedFilters().map((entry) => entry.name)).toEqual(['Spots'])
	expect(dialog()).not.toBeNull()
	expect(dialog()?.contains(document.activeElement)).toBe(true)
})

test('opening focuses the first field', () => {
	mount()
	opener().click()
	expect(document.activeElement).toBe(nameField())
})

test('live: a saved filter is deleted from the list without being applied', async () => {
	const [savedFilters, setSavedFilters] = createSignal<FilterTableSavedFilter[]>([
		{ name: 'Lamps', values: { name: 'lamp' } },
		{ name: 'Spots', values: { name: 'spot' } },
	])
	const state = mount({
		mode: 'live',
		savedFilters,
		onSavedFiltersChange: setSavedFilters,
		defaultValues: { name: 'plant' },
	})
	const picker = () => find<HTMLInputElement>('dialog input[role="combobox"]')
	const names = () => savedFilters().map((entry) => entry.name)
	opener().click()

	await userEvent.click(picker())
	await userEvent.click(find('button[title="Delete saved filter Spots"]'))
	expect(document.querySelector('.combobox-list')?.matches(':popover-open')).not.toBe(true)
	await userEvent.keyboard('{Escape}')
	expect(names()).toEqual(['Lamps', 'Spots'])
	expect(document.activeElement).toBe(picker())

	await userEvent.click(picker())
	await userEvent.click(find('button[title="Delete saved filter Spots"]'))
	await userEvent.click(find('.filter-table-button-danger'))
	expect(names()).toEqual(['Lamps'])
	expect(document.activeElement).toBe(picker())

	// The last one takes the picker with it.
	await userEvent.keyboard('{ArrowDown}{Delete}')
	await userEvent.click(find('.filter-table-button-danger'))
	expect(names()).toEqual([])
	expect(document.activeElement).toBe(footerButton())
	expect(state.values()).toEqual({ name: 'plant' })
})

test('the name of a saved filter can be limited', () => {
	mount({ savedFilters: [], savedFilterNameMaxLength: 5, defaultValues: { name: 'lamp' } })
	opener().click()
	button('Save').click()
	expect(find<HTMLInputElement>('input[aria-label="Filter name"]').maxLength).toBe(5)
})

test('the save form closes with the dialog, and Escape closes only the form', async () => {
	mount({ savedFilters: [], defaultValues: { name: 'lamp' } })
	const saveName = () =>
		document.querySelector<HTMLInputElement>('input[aria-label="Filter name"]')

	opener().click()
	button('Save').click()
	expect(saveName()).not.toBeNull()
	await userEvent.keyboard('{Escape}')
	expect(saveName()).toBeNull()
	expect(dialog()).not.toBeNull()

	button('Save').click()
	find('.modal-close').click()
	expect(dialog()).toBeNull()
	opener().click()
	expect(saveName()).toBeNull()
})
