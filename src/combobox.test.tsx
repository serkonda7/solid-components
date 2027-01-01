import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test, vi } from 'vitest'
import { Combobox, type ComboboxOption, type ComboboxProps, MultiCombobox } from '.'
import './styles.css'

const options: ComboboxOption[] = [
	{ value: 1, label: 'Alpha', detail: 'First' },
	{ value: 2, label: 'Beta', detail: 'Second' },
	{ value: 3, label: 'Gamma', detail: 'Third' },
]

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.innerHTML = ''
})

function mount(
	onAdd?: (query: string) => void,
	items: ComboboxOption[] = options,
	previewAtCursor?: boolean,
): {
	input: HTMLInputElement
	value: () => string
} {
	const container = document.createElement('div')
	document.body.append(container)
	const [value, setValue] = createSignal('')
	dispose = render(
		() => (
			<Combobox
				id="combo"
				value={value()}
				onChange={setValue}
				options={items}
				emptyLabel="None"
				onAdd={onAdd}
				addLabel="Add item"
				previewAtCursor={previewAtCursor}
			/>
		),
		container,
	)
	const input = container.querySelector<HTMLInputElement>('input')
	if (!input) throw new Error('No combobox input')
	return { input, value }
}

function press(input: HTMLInputElement, key: string): void {
	input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

function type(input: HTMLInputElement, text: string): void {
	input.value = text
	input.dispatchEvent(new InputEvent('input', { bubbles: true }))
}

test('an empty combobox defers reading options until opened and restores the pick on reopen', () => {
	const readValue = vi.fn(() => 42)
	const readDetail = vi.fn(() => ['First', 'Second'])
	const { input } = mount(undefined, [
		{
			get value() {
				return readValue()
			},
			label: 'Answer',
			get detail() {
				return readDetail()
			},
		},
	])
	expect(readValue).not.toHaveBeenCalled()
	expect(readDetail).not.toHaveBeenCalled()

	type(input, 'second')
	expect(document.querySelectorAll('.combobox-detail')).toHaveLength(2)
	press(input, 'Enter')
	expect(input.value).toBe('Answer')
	press(input, 'ArrowDown')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-1')
})

test('typing into a closed combobox renders only matching rows', () => {
	const icon = vi.fn(() => <span />)
	const { input } = mount(undefined, [
		{ value: 1, label: 'Alpha', icon },
		{ value: 2, label: 'Beta' },
	])
	type(input, 'beta')
	expect(icon).not.toHaveBeenCalled()
	expect(document.querySelector('[role="option"]')?.textContent).toBe('Beta')
})

test('arrow keys wrap around and Enter picks the active option', () => {
	const { input, value } = mount()
	press(input, 'ArrowDown')
	expect(input.getAttribute('aria-expanded')).toBe('true')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-0')

	press(input, 'ArrowUp')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-3')

	press(input, 'Enter')
	expect(value()).toBe('3')
	expect(input.getAttribute('aria-expanded')).toBe('false')
	expect(input.value).toBe('Gamma')
})

test('typing filters by label and detail; Escape closes', () => {
	const { input } = mount()
	type(input, 'second')
	const labels = [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent)
	expect(labels).toEqual(['BetaSecond'])

	type(input, 'zzz')
	expect(document.querySelector('.combobox-empty')?.textContent).toBe('No matching objects')

	press(input, 'Escape')
	expect(document.querySelector('[role="listbox"]')).toBeNull()
})

test('a detail cell with an icon filters by its text and follows the closed value', () => {
	const pin = () => <svg class="pin" />
	const { input } = mount(undefined, [
		{ value: 1, label: 'Hall', detail: ['Plant', { text: 'Berlin', icon: pin }] },
		{ value: 2, label: 'Desk', detail: ['Office', { text: 'Munich', icon: pin }] },
	])
	type(input, 'munich')
	const shown = document.querySelectorAll('[role="option"]')
	expect(shown).toHaveLength(1)
	const cells = shown[0].querySelectorAll('.combobox-detail')
	expect(cells[1].textContent).toBe('Munich')
	expect(cells[1].querySelector('.pin')).not.toBeNull()

	press(input, 'Enter')
	const closed = [...document.querySelectorAll('.combobox-value > *')].map((e) => e.textContent)
	expect(closed).toEqual(['Desk', 'Office', 'Munich'])
})

test('add entry passes the typed query to onAdd', () => {
	const onAdd = vi.fn()
	const { input, value } = mount(onAdd)
	type(input, ' Delta ')
	expect(document.querySelector('.combobox-option-add')?.textContent).toBe('Add item')

	press(input, 'Enter')
	expect(onAdd).toHaveBeenCalledWith('Delta')
	expect(value()).toBe('')
})

test('Tab picks the active option without blocking focus movement', () => {
	const { input, value } = mount()
	press(input, 'ArrowDown')
	press(input, 'ArrowDown')
	const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
	input.dispatchEvent(tab)
	expect(tab.defaultPrevented).toBe(false)
	expect(value()).toBe('1')
	expect(input.getAttribute('aria-expanded')).toBe('false')
})

test('MultiCombobox chips show the details after the label', () => {
	const container = document.createElement('div')
	document.body.append(container)
	const items: ComboboxOption[] = [
		{ value: 1, label: 'Desk', detail: ['Office', { text: 'Munich' }] },
	]
	dispose = render(
		() => <MultiCombobox id="multi" values={['1']} onChange={() => {}} options={items} />,
		container,
	)
	const parts = [...container.querySelectorAll('.combobox-chip-detail')].map((e) => e.textContent)
	expect(parts).toEqual(['Office', 'Munich'])
})

test('MultiCombobox: Tab adds only a typed or arrowed-to option', () => {
	const container = document.createElement('div')
	document.body.append(container)
	const [values, setValues] = createSignal<string[]>([])
	dispose = render(
		() => <MultiCombobox id="multi" values={values()} onChange={setValues} options={options} />,
		container,
	)
	const input = container.querySelector<HTMLInputElement>('input')
	if (!input) throw new Error('No combobox input')

	// Merely opening, by click or arrow key, chooses nothing.
	input.click()
	press(input, 'Tab')
	expect(values()).toEqual([])
	expect(input.getAttribute('aria-expanded')).toBe('false')
	press(input, 'ArrowDown')
	press(input, 'Tab')
	expect(values()).toEqual([])

	type(input, 'gam')
	const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
	input.dispatchEvent(tab)
	expect(tab.defaultPrevented).toBe(false)
	expect(values()).toEqual(['3'])
	expect(input.getAttribute('aria-expanded')).toBe('false')

	press(input, 'ArrowDown')
	press(input, 'ArrowDown')
	press(input, 'Tab')
	expect(values()).toEqual(['3', '2'])

	// After a pick the list stays open on the next option, which Tab leaves alone.
	type(input, 'alp')
	press(input, 'Enter')
	press(input, 'Tab')
	expect(values()).toEqual(['3', '2', '1'])
})

test('preview follows the highlighted option while the list is open', () => {
	const { input } = mount(undefined, [
		{ value: 1, label: 'Alpha', preview: () => <span>Alpha preview</span> },
		{ value: 2, label: 'Beta' },
	])
	const preview = (): string | null | undefined =>
		document.querySelector('.combobox-preview')?.textContent
	expect(preview()).toBeUndefined()

	// Index 0 is the empty entry, which has no preview.
	press(input, 'ArrowDown')
	expect(preview()).toBeUndefined()
	press(input, 'ArrowDown')
	expect(preview()).toBe('Alpha preview')
	press(input, 'ArrowDown')
	expect(preview()).toBeUndefined()

	press(input, 'ArrowUp')
	press(input, 'Escape')
	expect(preview()).toBeUndefined()
})

test('previewAtCursor floats the preview at the mouse until the keyboard takes over', () => {
	const { input } = mount(
		undefined,
		[{ value: 1, label: 'Alpha', preview: () => <span>Alpha preview</span> }],
		true,
	)
	;(input.closest('.combobox') as HTMLElement).style.width = '150px'
	press(input, 'ArrowDown')
	const row = document.querySelector<HTMLElement>('[data-index="1"]')
	row?.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 40, clientY: 60 }))
	const preview = (): HTMLElement | null =>
		document.querySelector<HTMLElement>('.combobox-preview')
	expect(preview()?.classList.contains('combobox-preview-cursor')).toBe(true)
	expect(preview()?.style.getPropertyValue('--combobox-cursor-x')).toBe('40px')
	expect(preview()?.style.getPropertyValue('--combobox-cursor-y')).toBe('60px')
	expect(getComputedStyle(preview() as HTMLElement).position).toBe('fixed')

	press(input, 'ArrowUp')
	press(input, 'ArrowDown')
	expect(preview()?.classList.contains('combobox-preview-cursor')).toBe(false)
	// Back beside the combobox, right of it.
	expect(preview()?.getBoundingClientRect().left).toBeGreaterThan(
		input.getBoundingClientRect().right,
	)
})

test('the preview stays in the viewport and off the list', async () => {
	const { input } = mount(undefined, [
		{
			value: 1,
			label: 'Alpha',
			preview: () => <div style={{ width: '100px', height: '60px' }} />,
		},
	])
	const root = input.closest('.combobox') as HTMLElement
	const width = window.innerWidth
	const open = async (css: string): Promise<{ preview: DOMRect; list: DOMRect }> => {
		press(input, 'Escape')
		root.style.cssText = `position: absolute; ${css}`
		press(input, 'ArrowDown')
		press(input, 'ArrowDown')
		// Let the size observer settle too.
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
		const rect = (selector: string): DOMRect =>
			(document.querySelector(selector) as HTMLElement).getBoundingClientRect()
		const preview = rect('.combobox-preview')
		expect(preview.left).toBeGreaterThanOrEqual(0)
		expect(preview.right).toBeLessThanOrEqual(width)
		expect(preview.top).toBeGreaterThanOrEqual(0)
		expect(preview.bottom).toBeLessThanOrEqual(window.innerHeight)
		return { preview, list: rect('.combobox-list') }
	}

	const right = await open('top: 0; left: 0; width: 150px')
	expect(right.preview.left).toBeGreaterThan(right.list.right)

	const left = await open(`top: 0; left: ${width - 160}px; width: 150px`)
	expect(left.preview.right).toBeLessThan(left.list.left)
	expect(left.preview.top).toBeCloseTo(left.list.top, 0)

	const below = await open(`top: 0; left: 10px; width: ${width - 20}px`)
	expect(below.preview.top).toBeGreaterThan(below.list.bottom)

	const above = await open(`bottom: 0; left: 10px; width: ${width - 20}px`)
	expect(above.preview.bottom).toBeLessThan(above.list.top)
})

const wideOptions = (repeat = 1): ComboboxOption[] =>
	Array.from({ length: 30 }, (_, i) => ({
		value: i + 1,
		label: `Server room ${i}`,
		detail: ['Building A > Basement '.repeat(repeat), 'Berlin'],
		preview: () => <div style={{ width: '50px', height: '40px' }} />,
	}))

test.each(['left: 10px', 'right: 10px'])(
	'the list grows past a narrow input to fit its details (%s)',
	async (side) => {
		const { input } = mount(undefined, wideOptions())
		const root = input.closest('.combobox') as HTMLElement
		root.style.cssText = `position: absolute; top: 0; ${side}; width: 120px`
		press(input, 'ArrowDown')
		press(input, 'ArrowDown')
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
		const list = document.querySelector('.combobox-list') as HTMLElement
		const rect = list.getBoundingClientRect()
		expect(rect.width).toBeGreaterThan(120)
		expect(rect.left).toBeGreaterThanOrEqual(0)
		expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
		for (const cell of list.querySelectorAll('.combobox-option-label, .combobox-detail')) {
			expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth)
		}
		const preview = document.querySelector('.combobox-preview')?.getBoundingClientRect()
		if (!preview) throw new Error('No preview')
		const apart =
			preview.left >= rect.right || preview.right <= rect.left || preview.top >= rect.bottom
		expect(apart).toBe(true)
	},
)

test('details too wide for the viewport are cut off, keeping the last column readable', () => {
	const { input } = mount(undefined, wideOptions(20))
	press(input, 'ArrowDown')
	const list = document.querySelector('.combobox-list') as HTMLElement
	expect(list.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth)
	expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth)
	const cells = list.querySelectorAll('[data-index="1"] > .combobox-detail')
	expect(cells[0]?.scrollWidth).toBeGreaterThan(cells[0]?.clientWidth ?? 0)
	expect(cells[1]?.clientWidth).toBeGreaterThanOrEqual(64)
})

function mountFreeText(): { input: HTMLInputElement; value: () => string } {
	const container = document.createElement('div')
	document.body.append(container)
	const [value, setValue] = createSignal('Delta')
	dispose = render(
		() => (
			<Combobox
				id="free"
				value={value()}
				onChange={setValue}
				options={options.map((o) => ({ value: o.label, label: o.label }))}
				freeText
			/>
		),
		container,
	)
	const input = container.querySelector<HTMLInputElement>('input')
	if (!input) throw new Error('No combobox input')
	return { input, value }
}

test('free text keeps typed text and offers suggestions', () => {
	const { input, value } = mountFreeText()
	expect(input.value).toBe('Delta')
	input.click()
	// Opening shows every suggestion, not just matches of the current value.
	expect(document.querySelectorAll('[role="option"]')).toHaveLength(3)
	type(input, 'Epsilon')
	expect(value()).toBe('Epsilon')
	expect(document.querySelector('[role="listbox"]')).toBeNull()
	type(input, 'et')
	expect(document.querySelectorAll('[role="option"]')).toHaveLength(1)
	press(input, 'Enter')
	expect(value()).toBe('et')
	input.click()
	type(input, 'ga')
	press(input, 'ArrowDown')
	press(input, 'Enter')
	expect(value()).toBe('Gamma')
	expect(input.value).toBe('Gamma')
})

test('reopening free text highlights the suggestion it matches', () => {
	const { input, value } = mountFreeText()
	type(input, 'Gamma')
	press(input, 'Escape')
	input.click()
	const active = input.getAttribute('aria-activedescendant')
	expect(active && document.getElementById(active)?.textContent).toBe('Gamma')
	press(input, 'Enter')
	expect(value()).toBe('Gamma')
})

test('the open list escapes a clipping ancestor and flips above without room below', () => {
	const box = document.createElement('div')
	box.style.cssText = 'position: absolute; left: 0; width: 200px; height: 40px; overflow: auto'
	document.body.append(box)
	const { input } = mount()
	box.append(input.closest('.combobox') as HTMLElement)

	box.style.top = '0px'
	input.click()
	const list = document.querySelector<HTMLElement>('[role="listbox"]')
	expect(list?.matches(':popover-open')).toBe(true)
	const below = list?.getBoundingClientRect()
	expect(below?.top).toBeGreaterThanOrEqual(input.getBoundingClientRect().bottom)
	// Not cut to the 40px box: all four entries show.
	expect(below?.height).toBeGreaterThan(80)
	press(input, 'Escape')

	box.style.top = `${window.innerHeight - 40}px`
	input.click()
	const above = document.querySelector<HTMLElement>('[role="listbox"]')?.getBoundingClientRect()
	expect(above?.bottom).toBeLessThanOrEqual(input.getBoundingClientRect().top)
})

test('disabled options are listed but skipped and cannot be picked', () => {
	const { input, value } = mount(undefined, [
		{ value: 1, label: 'Alpha', disabled: true },
		{ value: 2, label: 'Beta' },
		{ value: 3, label: 'Gamma', disabled: true },
	])
	press(input, 'ArrowDown')
	const rows = document.querySelectorAll<HTMLElement>('.combobox-option')
	expect(rows[1]?.getAttribute('aria-disabled')).toBe('true')
	press(input, 'ArrowDown')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-2')
	press(input, 'ArrowDown')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-0')
	rows[1]?.click()
	expect(value()).toBe('')
	expect(input.getAttribute('aria-expanded')).toBe('true')

	type(input, 'alpha')
	press(input, 'Enter')
	expect(value()).toBe('')
	// Typing highlights the first match that can be picked.
	type(input, 'a')
	press(input, 'Enter')
	expect(value()).toBe('2')
})

test('Home and End jump in the list only while the search is empty', () => {
	const { input } = mount()
	press(input, 'ArrowDown')
	press(input, 'End')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-3')
	press(input, 'Home')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-0')
	type(input, 'a')
	press(input, 'End')
	expect(input.getAttribute('aria-activedescendant')).toBe('combo-option-0')
})

test('Alt+ArrowDown opens and Alt+ArrowUp closes without picking', () => {
	const { input, value } = mount()
	const alt = (key: string) =>
		input.dispatchEvent(
			new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true }),
		)
	alt('ArrowUp')
	expect(input.getAttribute('aria-expanded')).toBe('false')
	alt('ArrowDown')
	expect(input.getAttribute('aria-expanded')).toBe('true')
	alt('ArrowUp')
	expect(input.getAttribute('aria-expanded')).toBe('false')
	expect(value()).toBe('')
})

test('Enter during input method composition does not pick', () => {
	const { input, value } = mount()
	type(input, 'beta')
	input.dispatchEvent(
		new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }),
	)
	expect(value()).toBe('')
	expect(input.getAttribute('aria-expanded')).toBe('true')
	press(input, 'Enter')
	expect(value()).toBe('2')
})

test('name submits the values with forms and invalid marks the input', () => {
	const form = document.createElement('form')
	document.body.append(form)
	const [disabled, setDisabled] = createSignal(false)
	dispose = render(
		() => (
			<>
				<Combobox name="one" value="2" options={options} invalid disabled={disabled()} />
				<MultiCombobox name="many" values={['3', '1']} options={options} />
			</>
		),
		form,
	)
	expect(new FormData(form).getAll('one')).toEqual(['2'])
	expect(new FormData(form).getAll('many')).toEqual(['3', '1'])
	const [one, many] = form.querySelectorAll('.combobox-input')
	expect(one?.getAttribute('aria-invalid')).toBe('true')
	expect(many?.hasAttribute('aria-invalid')).toBe(false)
	setDisabled(true)
	expect(new FormData(form).has('one')).toBe(false)
})

test('options can be deleted with their button or the Delete key', () => {
	const container = document.createElement('div')
	document.body.append(container)
	const onChange = vi.fn()
	const onDeleteOption = vi.fn()
	dispose = render(
		() => (
			<Combobox
				value=""
				onChange={onChange}
				options={options}
				emptyLabel="None"
				onDeleteOption={onDeleteOption}
			/>
		),
		container,
	)
	const input = container.querySelector('input') as HTMLInputElement
	press(input, 'ArrowDown')
	// Not the empty entry.
	expect(container.querySelectorAll('.combobox-option-delete')).toHaveLength(3)
	press(input, 'Delete')
	expect(onDeleteOption).not.toHaveBeenCalled()

	container.querySelector<HTMLButtonElement>('button[title="Delete Beta"]')?.click()
	expect(onDeleteOption).toHaveBeenLastCalledWith('2')
	expect(input.getAttribute('aria-expanded')).toBe('false')

	type(input, 'gam')
	input.setSelectionRange(0, 0)
	press(input, 'Delete')
	expect(onDeleteOption).toHaveBeenCalledTimes(1)
	input.setSelectionRange(3, 3)
	press(input, 'Delete')
	expect(onDeleteOption).toHaveBeenLastCalledWith('3')
	expect(onChange).not.toHaveBeenCalled()
})

test('a long label is cut off before its delete button', () => {
	const container = document.createElement('div')
	container.style.width = '200px'
	document.body.append(container)
	dispose = render(
		() => (
			<Combobox
				value=""
				onChange={() => {}}
				options={[{ value: 1, label: 'A very long label that does not fit into the list' }]}
				onDeleteOption={() => {}}
			/>
		),
		container,
	)
	press(container.querySelector('input') as HTMLInputElement, 'ArrowDown')
	const right = (selector: string) =>
		container.querySelector(selector)?.getBoundingClientRect().right ?? Number.NaN
	const button = container.querySelector('.combobox-option-delete')
	expect(right('.combobox-option-label')).toBeLessThanOrEqual(
		button?.getBoundingClientRect().left ?? Number.NaN,
	)
	expect(right('.combobox-option-delete')).toBeLessThanOrEqual(right('.combobox-list'))
})

function mountSearch(props: Partial<ComboboxProps> = {}, multiple = false) {
	const container = document.createElement('div')
	document.body.append(container)
	const [value, setValue] = createSignal('')
	const [values, setValues] = createSignal<string[]>([])
	const [found, setFound] = createSignal<ComboboxOption[]>([])
	const [loading, setLoading] = createSignal(false)
	const [error, setError] = createSignal<string>()
	const onSearch = vi.fn((query: string) => {
		setFound([])
		setLoading(query !== '')
	})
	const shared = {
		onSearch,
		searchDebounce: 20,
		minSearchLength: 2,
		get options() {
			return found()
		},
		get loading() {
			return loading()
		},
		get error() {
			return error()
		},
	}
	dispose = render(
		() =>
			multiple ? (
				<MultiCombobox {...shared} values={values()} onChange={setValues} />
			) : (
				<Combobox {...shared} {...props} value={value()} onChange={setValue} />
			),
		container,
	)
	return {
		input: container.querySelector('input') as HTMLInputElement,
		container,
		onSearch,
		value,
		values,
		setValue,
		setError,
		answer(options: ComboboxOption[]) {
			setFound(options)
			setLoading(false)
		},
		list: () => container.querySelector('.combobox-list')?.textContent,
	}
}

test('onSearch gets the text once typing pauses and its options are not filtered', async () => {
	const s = mountSearch()
	type(s.input, 'a')
	expect(s.list()).toBe('Type at least 2 characters')
	type(s.input, 'al')
	type(s.input, ' alp ')
	expect(s.list()).toBe('Searching…')
	expect(s.onSearch).not.toHaveBeenCalled()
	await vi.waitFor(() => expect(s.onSearch.mock.calls).toEqual([['alp']]))
	expect(s.list()).toBe('Searching…')
	s.answer([{ value: 7, label: 'Synonym' }])
	expect(s.list()).toBe('Synonym')
	press(s.input, 'Enter')
	expect(s.value()).toBe('7')
	// Closing resets the search; the label stays.
	expect(s.onSearch).toHaveBeenLastCalledWith('')
	expect(s.input.value).toBe('Synonym')
})

test('nothing is picked while a search is pending', async () => {
	const onAdd = vi.fn()
	const s = mountSearch({ onAdd })
	type(s.input, 'alpha')
	await vi.waitFor(() => expect(s.onSearch).toHaveBeenCalledOnce())
	s.answer(options)
	type(s.input, 'beta')
	press(s.input, 'Enter')
	expect(s.value()).toBe('')
	expect(onAdd).not.toHaveBeenCalled()
	expect(s.input.getAttribute('aria-expanded')).toBe('true')
	press(s.input, 'Tab')
	expect(s.value()).toBe('')
	expect(s.input.getAttribute('aria-expanded')).toBe('false')
	// Closed before the pause was over: never searched.
	await new Promise((resolve) => setTimeout(resolve, 50))
	expect(s.onSearch.mock.calls).toEqual([['alpha'], ['']])
})

test('results highlight the first option that can be picked', async () => {
	const s = mountSearch({ onAdd: () => {} })
	type(s.input, 'alpha')
	await vi.waitFor(() => expect(s.onSearch).toHaveBeenCalledOnce())
	s.answer([
		{ value: 1, label: 'Alpha', disabled: true },
		{ value: 2, label: 'Alphabet' },
	])
	press(s.input, 'Enter')
	expect(s.value()).toBe('2')
})

test('a failed search shows its error, no matches only an empty result', async () => {
	const s = mountSearch()
	type(s.input, 'alpha')
	await vi.waitFor(() => expect(s.onSearch).toHaveBeenCalledOnce())
	s.setError('Search failed')
	s.answer([])
	expect(s.list()).toBe('Search failed')
	s.setError(undefined)
	expect(s.list()).toBe('No matching objects')
})

test('selectedOptions label a value the options lack', () => {
	const s = mountSearch({ selectedOptions: [{ value: 9, label: 'Stored' }] })
	s.setValue('9')
	expect(s.input.value).toBe('Stored')
})

test('MultiCombobox keeps the chips of earlier searches and starts a new one after a pick', async () => {
	const s = mountSearch({}, true)
	for (const option of options.slice(0, 2)) {
		type(s.input, option.label)
		await vi.waitFor(() => expect(s.onSearch).toHaveBeenLastCalledWith(option.label))
		s.answer([option])
		press(s.input, 'Enter')
		expect(s.onSearch).toHaveBeenLastCalledWith('')
		expect(s.list()).toBe('Type at least 2 characters')
	}
	expect(s.values()).toEqual(['1', '2'])
	const chips = [...s.container.querySelectorAll('.combobox-chip')].map((c) => c.textContent)
	expect(chips).toEqual(['AlphaFirst', 'BetaSecond'])
})

test('reopening with a value the options lack keeps it on Tab and Enter', () => {
	const s = mountSearch({
		emptyLabel: 'None',
		minSearchLength: 0,
		selectedOptions: [{ value: 9, label: 'Stored' }],
	})
	for (const key of ['Tab', 'Enter']) {
		s.setValue('9')
		s.input.click()
		press(s.input, key)
		expect(s.value()).toBe('9')
		expect(s.input.getAttribute('aria-expanded')).toBe('false')
	}
	// Clearing stays possible, but only on purpose.
	s.input.click()
	press(s.input, 'ArrowDown')
	press(s.input, 'Enter')
	expect(s.value()).toBe('')
})
