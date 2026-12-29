import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { DropdownMenu, type DropdownMenuEntry, type DropdownMenuProps, Modal } from '.'
import './styles.css'

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.innerHTML = ''
})

const onEdit = vi.fn<() => void>()
const onDelete = vi.fn<() => void>()
const defaults: DropdownMenuEntry[] = [
	{ label: 'Edit', onSelect: onEdit },
	{ label: 'Merge', onSelect: () => {}, disabled: true },
	{ label: 'Export', onSelect: () => {} },
	'separator',
	{ label: 'Delete', onSelect: onDelete, danger: true },
]

function mount(props: Partial<DropdownMenuProps> = {}, style = '') {
	onEdit.mockReset()
	onDelete.mockReset()
	const container = document.createElement('div')
	container.style.cssText = style
	document.body.append(container)
	const [items, setItems] = createSignal(props.items ?? defaults)
	dispose = render(
		() => (
			<>
				<DropdownMenu ariaLabel="Actions" {...props} items={items()}>
					…
				</DropdownMenu>
				<button type="button" id="after">
					After
				</button>
			</>
		),
		container,
	)
	return { setItems }
}

const find = (selector: string): HTMLElement => {
	const el = document.querySelector<HTMLElement>(selector)
	if (!el) throw new Error(`Missing ${selector}`)
	return el
}
const trigger = () => find('.dropdown-menu-trigger')
const menu = () => find('[role="menu"]')
const isOpen = () => menu().matches(':popover-open')
const labels = () => [...menu().querySelectorAll('[role="menuitem"]')].map((el) => el.textContent)
const focused = () => document.activeElement?.textContent

test('the trigger toggles the menu and describes it', async () => {
	mount({ title: 'More', class: 'icon-btn' })
	expect(trigger().getAttribute('aria-label')).toBe('Actions')
	expect(trigger().getAttribute('aria-haspopup')).toBe('menu')
	expect(trigger().getAttribute('aria-expanded')).toBe('false')
	expect(trigger().title).toBe('More')
	expect(trigger().classList).toContain('icon-btn')
	expect(menu().getAttribute('aria-labelledby')).toBe(trigger().id)
	expect(labels()).toEqual([])

	await userEvent.click(trigger())
	expect(isOpen()).toBe(true)
	expect(trigger().getAttribute('aria-expanded')).toBe('true')
	expect(labels()).toEqual(['Edit', 'Merge', 'Export', 'Delete'])
	expect(focused()).toBe('Edit')

	await userEvent.click(trigger())
	expect(isOpen()).toBe(false)
	await expect.poll(() => trigger().getAttribute('aria-expanded')).toBe('false')
	expect(labels()).toEqual([])
})

test('picking an item closes the menu and returns focus before onSelect', async () => {
	mount()
	onDelete.mockImplementation(() => {
		expect(isOpen()).toBe(false)
		expect(document.activeElement).toBe(trigger())
	})
	await userEvent.click(trigger())
	await userEvent.click(find('.dropdown-menu-item-danger'))
	expect(onDelete).toHaveBeenCalledOnce()
	expect(onDelete.mock.results[0]?.type).toBe('return')
	expect(onEdit).not.toHaveBeenCalled()
})

test('a press outside closes the menu', async () => {
	mount({ align: 'start' }, 'display: flex; justify-content: space-between')
	await userEvent.click(trigger())
	await userEvent.click(find('#after'))
	expect(isOpen()).toBe(false)
	expect(document.activeElement?.id).toBe('after')
})

test('keys move through enabled items, wrap and jump by letter', async () => {
	mount()
	trigger().focus()
	await userEvent.keyboard('{ArrowUp}')
	expect(focused()).toBe('Delete')
	await userEvent.keyboard('{ArrowDown}')
	expect(focused()).toBe('Edit')
	await userEvent.keyboard('{ArrowDown}')
	expect(focused()).toBe('Export')
	await userEvent.keyboard('{Home}')
	expect(focused()).toBe('Edit')
	await userEvent.keyboard('{End}')
	expect(focused()).toBe('Delete')
	await userEvent.keyboard('e')
	expect(focused()).toBe('Edit')
	await userEvent.keyboard('e')
	expect(focused()).toBe('Export')
	await userEvent.keyboard('{Home}{Enter}')
	expect(onEdit).toHaveBeenCalledOnce()
	expect(isOpen()).toBe(false)
})

test('Tab closes the menu and moves on from the trigger', async () => {
	mount()
	trigger().focus()
	await userEvent.keyboard('{Enter}')
	expect(focused()).toBe('Edit')
	await userEvent.keyboard('{Tab}')
	expect(isOpen()).toBe(false)
	expect(document.activeElement?.id).toBe('after')
})

test('skips falsy entries and stray separators; shows headings and details', async () => {
	mount({
		items: [
			false,
			'separator',
			{ heading: 'Role' },
			{ label: 'Admin', detail: <code>all</code>, onSelect: () => {} },
			'separator',
			null,
			'separator',
			{ label: 'Guest', onSelect: () => {} },
			'separator',
			undefined,
		],
	})
	await userEvent.click(trigger())
	expect([...menu().children].map((el) => el.classList[0])).toEqual([
		'dropdown-menu-heading',
		'dropdown-menu-item',
		'dropdown-menu-separator',
		'dropdown-menu-item',
	])
	expect(find('.dropdown-menu-detail code').textContent).toBe('all')
})

test('renders nothing without items', () => {
	const { setItems } = mount({ items: [false, { heading: 'Role' }] })
	expect(document.querySelector('.dropdown-menu-trigger')).toBeNull()
	setItems(defaults)
	expect(document.querySelector('.dropdown-menu-trigger')).not.toBeNull()
})

test('items that change while open keep focus', async () => {
	const { setItems } = mount()
	await userEvent.click(trigger())
	setItems([
		{ label: 'Rename', onSelect: onEdit },
		{ label: 'Delete', onSelect: onDelete },
	])
	expect(labels()).toEqual(['Rename', 'Delete'])
	expect(focused()).toBe('Rename')
})

test('aligns to the trigger, stays in the viewport and opens above at the bottom', async () => {
	mount({}, 'position: fixed; top: 20px; left: 250px')
	await userEvent.click(trigger())
	let button = trigger().getBoundingClientRect()
	let list = menu().getBoundingClientRect()
	expect(list.top).toBeCloseTo(button.bottom + 4)
	expect(list.right).toBeCloseTo(button.right)
	dispose?.()

	mount({ align: 'start' }, 'position: fixed; bottom: 10px; left: 30px')
	await userEvent.click(trigger())
	button = trigger().getBoundingClientRect()
	list = menu().getBoundingClientRect()
	expect(list.bottom).toBeCloseTo(button.top - 4)
	expect(list.left).toBeCloseTo(button.left)
	dispose?.()

	mount({}, 'position: fixed; top: 20px; left: 0')
	await userEvent.click(trigger())
	expect(menu().getBoundingClientRect().left).toBeCloseTo(8)
})

test('a long menu scrolls within the viewport', async () => {
	mount({
		items: Array.from({ length: 80 }, (_, i) => ({ label: `Item ${i}`, onSelect: () => {} })),
	})
	await userEvent.click(trigger())
	expect(menu().getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight)
	expect(menu().scrollHeight).toBeGreaterThan(menu().clientHeight)
	await userEvent.keyboard('{End}')
	expect(focused()).toBe('Item 79')
	expect(menu().scrollTop).toBeGreaterThan(0)
})

test('follows its trigger when a container scrolls', async () => {
	mount({}, 'height: 100px; overflow: auto; padding-top: 60px')
	const container = trigger().parentElement as HTMLElement
	const spacer = document.createElement('div')
	spacer.style.height = '500px'
	container.append(spacer)
	await userEvent.click(trigger())
	container.scrollTop = 30
	await expect
		.poll(() => menu().getBoundingClientRect().top - trigger().getBoundingClientRect().bottom)
		.toBeCloseTo(4)
	expect(isOpen()).toBe(true)
})

test('Escape in a Modal closes only the menu', async () => {
	const onClose = vi.fn<() => void>()
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(
		() => (
			<Modal open title="Plan" onClose={onClose}>
				<DropdownMenu items={defaults}>More</DropdownMenu>
			</Modal>
		),
		container,
	)
	await userEvent.click(trigger())
	expect(isOpen()).toBe(true)
	await userEvent.keyboard('{Escape}')
	expect(isOpen()).toBe(false)
	expect(onClose).not.toHaveBeenCalled()
	expect(document.activeElement).toBe(trigger())
	await userEvent.keyboard('{Escape}')
	expect(onClose).toHaveBeenCalledOnce()
})
