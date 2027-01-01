import { IconHome, IconPlus, IconServer } from '@tabler/icons-solidjs'
import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test, vi } from 'vitest'
import { NavSidebar, type NavSidebarGroup, type NavSidebarProps, NavSidebarToggle } from '.'
import './styles.css'

const groups: NavSidebarGroup[] = [
	{ items: [{ href: '/home', label: 'Home', icon: IconHome, active: true }] },
	{
		label: 'Inventory',
		items: [
			{
				href: '/devices',
				label: 'Devices',
				icon: IconServer,
				actions: [
					{ label: 'Add device', icon: IconPlus, href: '/devices/add' },
					{ label: 'Import soon', icon: IconPlus },
				],
			},
		],
	},
	{ label: 'Empty', items: [] },
]

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.innerHTML = ''
	localStorage.clear()
})

function mount(props: Partial<NavSidebarProps> = {}) {
	const container = document.createElement('div')
	document.body.append(container)
	const onNavigate = vi.fn((e: MouseEvent) => e.preventDefault())
	dispose = render(
		() => <NavSidebar groups={groups} ariaLabel="Main" onNavigate={onNavigate} {...props} />,
		container,
	)
	const heading = () =>
		container.querySelector<HTMLButtonElement>('button.nav-sidebar-group-label')
	return { container, onNavigate, heading }
}

test('renders labelled groups and skips empty ones', () => {
	const { container, heading } = mount()
	expect(container.querySelector('aside')?.getAttribute('aria-label')).toBe('Main')
	expect(container.querySelectorAll('.nav-sidebar-group')).toHaveLength(2)
	expect(heading()?.textContent).toBe('Inventory')
	const home = container.querySelector('a[href="/home"]')
	expect(home?.getAttribute('aria-current')).toBe('page')
	expect(container.querySelector('a[href="/devices"]')?.hasAttribute('aria-current')).toBe(false)
})

test('links and actions report to onNavigate; actions without href are disabled', () => {
	const { container, onNavigate } = mount()
	container.querySelector<HTMLAnchorElement>('a[href="/devices"]')?.click()
	expect(onNavigate).toHaveBeenLastCalledWith(expect.any(MouseEvent), '/devices')
	const [add, soon] = container.querySelectorAll<HTMLButtonElement>('.nav-sidebar-action')
	add?.click()
	expect(onNavigate).toHaveBeenLastCalledWith(expect.any(MouseEvent), '/devices/add')
	expect(soon?.disabled).toBe(true)
	expect(soon?.getAttribute('aria-label')).toBe('Import soon')
})

test('headings fold their group and persist under storageKey', () => {
	const key = 'nav-test-folded'
	const first = mount({ storageKey: key })
	const items = () =>
		first.container.querySelector<HTMLElement>(
			`#${first.heading()?.getAttribute('aria-controls')}`,
		)
	expect(first.heading()?.getAttribute('aria-expanded')).toBe('true')
	first.heading()?.click()
	expect(first.heading()?.getAttribute('aria-expanded')).toBe('false')
	expect(items()?.hidden).toBe(true)
	expect(JSON.parse(localStorage.getItem(key) ?? '[]')).toEqual(['Inventory'])
	dispose?.()
	document.body.innerHTML = ''

	const second = mount({ storageKey: key })
	expect(second.heading()?.getAttribute('aria-expanded')).toBe('false')
})

test('controlled folding only reports changes', () => {
	const onFoldedGroupsChange = vi.fn()
	const { heading } = mount({ foldedGroups: [], onFoldedGroupsChange })
	heading()?.click()
	expect(onFoldedGroupsChange).toHaveBeenCalledWith(['Inventory'])
	expect(heading()?.getAttribute('aria-expanded')).toBe('true')
})

test('the icon rail names links, hides actions and shows every group', () => {
	const { container, heading } = mount({ collapsed: true, foldedGroups: ['Inventory'] })
	expect(container.querySelector('aside')?.classList).toContain('nav-sidebar-collapsed')
	expect(heading()).toBeNull()
	expect(container.querySelector('hr')).not.toBeNull()
	const devices = container.querySelector('a[href="/devices"]')
	expect(devices?.getAttribute('aria-label')).toBe('Devices')
	expect(devices?.closest<HTMLElement>('[hidden]')).toBeNull()
	expect(container.querySelector('.nav-sidebar-action')).toBeNull()
})

test('expandOnHover expands the rail while a mouse rests on it', () => {
	vi.useFakeTimers()
	try {
		const { container } = mount({ collapsed: true, expandOnHover: true })
		const aside = container.querySelector('aside') as HTMLElement
		const pointer = (type: string, pointerType = 'mouse') =>
			aside.dispatchEvent(new PointerEvent(type, { pointerType }))
		pointer('pointerenter', 'touch')
		vi.runAllTimers()
		expect(aside.classList).toContain('nav-sidebar-collapsed')
		pointer('pointerenter')
		vi.runAllTimers()
		expect(aside.classList).not.toContain('nav-sidebar-collapsed')
		expect(aside.classList).toContain('nav-sidebar-peek')
		expect(container.querySelector('button.nav-sidebar-group-label')).not.toBeNull()
		pointer('pointerleave')
		expect(aside.classList).toContain('nav-sidebar-collapsed')
		expect(aside.classList).not.toContain('nav-sidebar-peek')
	} finally {
		vi.useRealTimers()
	}
})

test('the toggle flips collapsed and swaps its label', () => {
	const container = document.createElement('div')
	document.body.append(container)
	const [collapsed, setCollapsed] = createSignal(false)
	dispose = render(
		() => <NavSidebarToggle collapsed={collapsed()} onCollapsedChange={setCollapsed} />,
		container,
	)
	const button = container.querySelector('button')
	expect(button?.getAttribute('aria-label')).toBe('Collapse sidebar')
	button?.click()
	expect(collapsed()).toBe(true)
	expect(button?.getAttribute('aria-label')).toBe('Expand sidebar')
	expect(button?.getAttribute('aria-expanded')).toBe('false')
})

test('action targets fit the row at the minimum pointer size', () => {
	const { container } = mount()
	const actions = container.querySelectorAll<HTMLButtonElement>('.nav-sidebar-action')
	expect(actions).toHaveLength(2)
	const min = matchMedia('(pointer: coarse)').matches ? 32 : 24
	for (const action of actions) {
		expect(action.offsetWidth).toBeGreaterThanOrEqual(min)
		expect(action.offsetHeight).toBeGreaterThanOrEqual(min)
		const row = action.parentElement!
		expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
	}
})
