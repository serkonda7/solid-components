import { createSignal, For, onCleanup } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { ColorInputExample } from './pages/color-input'
import { ComboboxExample } from './pages/combobox'
import { DataTableExample } from './pages/data-table'
import { FilterTableExample } from './pages/filter-table'
import { ModalExample } from './pages/modal'
import { SearchBarExample } from './pages/search-bar'
import { SegmentedControlExample } from './pages/segmented-control'
import '../src/styles.css'
import './styles.css'
import './table-demo.css'

const pages = [
	{ id: 'data-table', label: 'DataTable', component: DataTableExample },
	{ id: 'filter-table', label: 'FilterTable', component: FilterTableExample },
	{ id: 'combobox', label: 'Combobox', component: ComboboxExample },
	{ id: 'modal', label: 'Modal', component: ModalExample },
	{ id: 'search-bar', label: 'SearchBar', component: SearchBarExample },
	{ id: 'color-input', label: 'ColorInput', component: ColorInputExample },
	{ id: 'segmented-control', label: 'SegmentedControl', component: SegmentedControlExample },
] as const

type Page = (typeof pages)[number]

function readPage(): Page {
	const id = location.hash.slice(1)
	return pages.find((page) => page.id === id) ?? pages[0]
}

export default function App() {
	const [page, setPage] = createSignal<Page>(readPage())

	const onHashChange = () => {
		setPage(readPage())
		window.scrollTo(0, 0)
	}
	window.addEventListener('hashchange', onHashChange)
	onCleanup(() => window.removeEventListener('hashchange', onHashChange))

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
				<button
					type="button"
					class="sidebar-reset"
					onClick={() => {
						localStorage.clear()
						location.reload()
					}}
				>
					Clear local storage
				</button>
			</nav>
			<main classList={{ wide: page().id === 'filter-table' }}>
				<Dynamic component={page().component} />
			</main>
		</div>
	)
}
