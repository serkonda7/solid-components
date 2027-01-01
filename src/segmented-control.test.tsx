import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test, vi } from 'vitest'
import { SegmentedControl, type SegmentedControlOption } from '.'
import './styles.css'

type View = 'list' | 'grid' | 'table'

const options: SegmentedControlOption<View>[] = [
	{ value: 'list', label: 'List' },
	{ value: 'grid', label: 'Grid' },
	{ value: 'table', label: 'Table', disabled: true },
]

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.innerHTML = ''
})

function mount(initial: View | undefined = 'list', update = true) {
	const container = document.createElement('div')
	document.body.append(container)
	const [value, setValue] = createSignal<View | undefined>(initial)
	const onChange = vi.fn<(value: View) => void>((v) => update && setValue(v))
	dispose = render(
		() => (
			<SegmentedControl
				ariaLabel="View"
				options={options}
				value={value()}
				onChange={onChange}
			/>
		),
		container,
	)
	const group = container.querySelector<HTMLElement>('[role="radiogroup"]')
	if (!group) throw new Error('Missing radiogroup')
	const radios = [...group.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
	const checked = () => radios.filter((r) => r.checked).map((r) => r.value)
	return { group, radios, checked, value, setValue, onChange }
}

test('renders a labelled radio group with the value checked', () => {
	const { group, radios, checked } = mount()
	expect(group.getAttribute('aria-label')).toBe('View')
	expect(radios.map((r) => r.value)).toEqual(['list', 'grid', 'table'])
	expect(new Set(radios.map((r) => r.name)).size).toBe(1)
	expect(checked()).toEqual(['list'])
	expect(radios[2]?.disabled).toBe(true)
})

test('clicking a segment emits its value', () => {
	const { radios, checked, onChange, value } = mount()
	radios[1]?.closest('label')?.click()
	expect(onChange).toHaveBeenCalledWith('grid')
	expect(value()).toBe('grid')
	expect(checked()).toEqual(['grid'])
})

test('stays controlled when onChange does not update the value', () => {
	const { radios, checked, onChange } = mount('list', false)
	radios[1]?.click()
	expect(onChange).toHaveBeenCalledWith('grid')
	expect(checked()).toEqual(['list'])
})

test('follows external value changes; an unknown value checks none', () => {
	const { checked, setValue } = mount()
	setValue('grid')
	expect(checked()).toEqual(['grid'])
	setValue(undefined)
	expect(checked()).toEqual([])
})

test('disabled options do not emit', () => {
	const { radios, onChange } = mount()
	radios[2]?.closest('label')?.click()
	expect(onChange).not.toHaveBeenCalled()
})

test('separate instances get separate group names', () => {
	const a = mount()
	const container = document.createElement('div')
	document.body.append(container)
	const disposeB = render(
		() => <SegmentedControl options={options} value="list" onChange={() => {}} />,
		container,
	)
	expect(container.querySelector('input')?.name).not.toBe(a.radios[0]?.name)
	disposeB()
})

test('icon-only options keep the label as accessible name', () => {
	const container = document.createElement('div')
	document.body.append(container)
	const Icon = () => <svg class="test-icon" />
	dispose = render(
		() => (
			<SegmentedControl
				options={[{ value: 'grid', label: 'Grid', icon: Icon, iconOnly: true }]}
				value="grid"
				onChange={() => {}}
			/>
		),
		container,
	)
	expect(container.querySelector('.test-icon')).not.toBeNull()
	expect(container.querySelector('.segmented-control-label')).toBeNull()
	expect(container.querySelector('input')?.getAttribute('aria-label')).toBe('Grid')
})

test('shows a badge after the label, also 0', () => {
	const container = document.createElement('div')
	document.body.append(container)
	const Icon = () => <svg class="test-icon" />
	dispose = render(
		() => (
			<SegmentedControl
				options={[
					{ value: 'open', label: 'Open', badge: 0 },
					{ value: 'grid', label: 'Grid', icon: Icon, iconOnly: true, badge: 3 },
					{ value: 'list', label: 'List' },
				]}
				value="open"
				onChange={() => {}}
			/>
		),
		container,
	)
	const segments = [...container.querySelectorAll('.segmented-control-segment')]
	expect(segments.map((s) => s.querySelector('.segmented-control-badge')?.textContent)).toEqual([
		'0',
		'3',
		undefined,
	])
	const inputs = [...container.querySelectorAll('input')]
	expect(inputs[1]?.getAttribute('aria-label')).toBe('Grid (3)')
})

test('scrolls instead of overflowing a narrow container', () => {
	const container = document.createElement('div')
	container.style.width = '150px'
	document.body.append(container)
	const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
	dispose = render(
		() => (
			<SegmentedControl
				options={days.map((day) => ({ value: day, label: day }))}
				value="Monday"
				onChange={() => {}}
			/>
		),
		container,
	)
	const group = container.querySelector<HTMLElement>('.segmented-control')
	if (!group) throw new Error('Missing group')
	expect(group.getBoundingClientRect().width).toBeLessThanOrEqual(150)
	expect(group.scrollWidth).toBeGreaterThan(group.clientWidth)
})

test('grid layout wraps equal columns into rows within a narrow container', () => {
	const container = document.createElement('div')
	container.style.width = '250px'
	document.body.append(container)
	const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
	dispose = render(
		() => (
			<SegmentedControl
				layout="grid"
				options={days.map((day) => ({ value: day, label: day }))}
				value="Monday"
				onChange={() => {}}
			/>
		),
		container,
	)
	const group = container.querySelector<HTMLElement>('.segmented-control')
	if (!group) throw new Error('Missing group')
	expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth)
	expect(getComputedStyle(group, '::after').content).toBe('none')
	const boxes = [...group.querySelectorAll('.segmented-control-option')].map((el) =>
		el.getBoundingClientRect(),
	)
	expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBeGreaterThan(1)
	expect(new Set(boxes.map((b) => Math.round(b.width))).size).toBe(1)
})

test('grid layout titles a truncated label on hover', () => {
	const container = document.createElement('div')
	container.style.width = '60px'
	document.body.append(container)
	dispose = render(
		() => (
			<SegmentedControl
				layout="grid"
				options={[{ value: 'wed', label: 'Wednesday, the middle of the week' }]}
				value="wed"
				onChange={() => {}}
			/>
		),
		container,
	)
	const label = container.querySelector<HTMLElement>('.segmented-control-option')
	label?.dispatchEvent(new MouseEvent('mouseenter'))
	expect(label?.title).toBe('Wednesday, the middle of the week')
})

test('shadows mark only the edges with more content', async () => {
	const { group: scroller } = mount()
	const shadows = () =>
		['::before', '::after'].map((side) => getComputedStyle(scroller, side).opacity)
	scroller.style.width = '90px'
	await expect.poll(shadows).toEqual(['0', '1'])
	scroller.scrollLeft = 10
	await expect.poll(shadows).toEqual(['1', '1'])
	scroller.scrollLeft = scroller.scrollWidth
	await expect.poll(shadows).toEqual(['1', '0'])
	scroller.style.width = '500px'
	await expect.poll(shadows).toEqual(['0', '0'])
})
