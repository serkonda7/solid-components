import { IconDeviceDesktop, IconDeviceMobile } from '@tabler/icons-solidjs'
import { createSignal, For, onCleanup, Show } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { SegmentedControl } from '../src'
import { hostWindow, inMobileFrame } from './mobile-frame'
import { ColorInputExample } from './pages/color-input'
import { ComboboxExample } from './pages/combobox'
import { DataTableExample } from './pages/data-table'
import { DropdownMenuExample } from './pages/dropdown-menu'
import { FilterTableExample } from './pages/filter-table'
import { FiltersExample } from './pages/filters'
import { ModalExample } from './pages/modal'
import { NavSidebarExample } from './pages/nav-sidebar'
import { Overview } from './pages/overview'
import { PillExample } from './pages/pill'
import { SearchBarExample } from './pages/search-bar'
import { SegmentedControlExample } from './pages/segmented-control'
import '../src/styles.css'
import './styles.css'
import './table-demo.css'

const examples = [
	{
		id: 'data-table',
		label: 'DataTable',
		description:
			'Sortable table with column customizer, saved layouts, header groups and pagination.',
		component: DataTableExample,
	},
	{
		id: 'filter-table',
		label: 'FilterTable',
		description: 'DataTable with quick search, a filter form and saved filters.',
		component: FilterTableExample,
	},
	{
		id: 'filters',
		label: 'Filters',
		description: 'The filter parts around a list, with a filter dialog.',
		component: FiltersExample,
	},
	{
		id: 'combobox',
		label: 'Combobox',
		description: 'Searchable single and multi select with keyboard support.',
		component: ComboboxExample,
	},
	{
		id: 'dropdown-menu',
		label: 'DropdownMenu',
		description: 'Button that opens a menu of actions, with icons and separators.',
		component: DropdownMenuExample,
	},
	{
		id: 'modal',
		label: 'Modal',
		description: 'Native dialog with focus handling and close confirmation.',
		component: ModalExample,
	},
	{
		id: 'nav-sidebar',
		label: 'NavSidebar',
		description: 'Grouped sidebar links with folding, an icon rail and a drawer.',
		component: NavSidebarExample,
	},
	{
		id: 'search-bar',
		label: 'SearchBar',
		description: 'Search input with a live query preview.',
		component: SearchBarExample,
	},
	{
		id: 'color-input',
		label: 'ColorInput',
		description: 'Hex text input paired with a color picker.',
		component: ColorInputExample,
	},
	{
		id: 'segmented-control',
		label: 'SegmentedControl',
		description: 'Single choice from a row of segments, with icons.',
		component: SegmentedControlExample,
	},
	{
		id: 'pill',
		label: 'Pill',
		description: 'Rounded label, optionally clickable or removable.',
		component: PillExample,
	},
]

const pages = [
	{ id: '', label: 'Overview', component: () => <Overview pages={examples} /> },
	...examples,
]

type Page = (typeof pages)[number]

function readPage(): Page {
	const id = hostWindow.location.hash.slice(1)
	return pages.find((page) => page.id === id) ?? pages[0]
}

type View = 'desktop' | 'mobile'

function readView(): View {
	return new URLSearchParams(location.search).has('mobile') ? 'mobile' : 'desktop'
}

export default function App() {
	const [page, setPage] = createSignal<Page>(readPage())
	const [view, setView] = createSignal<View>(readView())

	const onHashChange = () => {
		setPage(readPage())
		window.scrollTo(0, 0)
	}
	hostWindow.addEventListener('hashchange', onHashChange)
	onCleanup(() => hostWindow.removeEventListener('hashchange', onHashChange))

	// Kept in the URL, so the view survives a reload and can be linked to.
	const changeView = (next: View) => {
		setView(next)
		const search = next === 'mobile' ? '?mobile' : ''
		history.replaceState(null, '', location.pathname + search + location.hash)
	}

	const content = () => (
		<main classList={{ wide: ['', 'filter-table'].includes(page().id) }}>
			<Dynamic component={page().component} />
		</main>
	)

	if (inMobileFrame) return content()

	return (
		<div class="layout">
			<nav class="sidebar" aria-label="Examples">
				<strong class="sidebar-title">Solid Components</strong>
				<ul>
					<For each={pages}>
						{(item) => (
							<li>
								<a
									href={`#${item.id}`}
									aria-current={page().id === item.id ? 'page' : undefined}
								>
									{item.label}
								</a>
							</li>
						)}
					</For>
				</ul>
				<div class="sidebar-footer">
					<SegmentedControl
						ariaLabel="View"
						options={[
							{ value: 'desktop', label: 'Desktop', icon: IconDeviceDesktop },
							{ value: 'mobile', label: 'Mobile', icon: IconDeviceMobile },
						]}
						value={view()}
						onChange={changeView}
					/>
					<button
						type="button"
						onClick={() => {
							localStorage.clear()
							location.reload()
						}}
					>
						Clear local storage
					</button>
				</div>
			</nav>
			<Show when={view() === 'mobile'} fallback={content()}>
				<main class="mobile-stage">
					{/* The query keeps the URL different from this page's: browsers
					    refuse to load a page inside itself. */}
					<iframe class="mobile-frame" src="?frame" title="Mobile view" />
				</main>
			</Show>
		</div>
	)
}
