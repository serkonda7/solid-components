import {
	IconBuilding,
	IconCopy,
	IconHome,
	IconLayoutGrid,
	IconList,
	IconPencil,
	IconServer,
	IconTable,
	IconTrash,
} from '@tabler/icons-solidjs'
import { For, type JSX } from 'solid-js'
import {
	ColorInput,
	Combobox,
	createFilters,
	DataTable,
	type DataTableColumn,
	FilterDialog,
	FilterPills,
	FilterSearch,
	FilterTable,
	NavSidebar,
	type NavSidebarGroup,
	Pill,
	SearchBar,
	SegmentedControl,
} from '../../src'
import { deviceCell, deviceColumns, deviceFilters, devices } from '../devices'
import { type Product, productOptions, products } from '../products'

const productColumns: DataTableColumn<Product>[] = [
	{ key: 'name', label: 'Name', sortable: true, getValue: (product) => product.name },
	{ key: 'category', label: 'Category', getValue: (product) => product.category },
	{ key: 'price', label: 'Price', getValue: (product) => `$${product.price}` },
]

const navGroups: NavSidebarGroup[] = [
	{ items: [{ href: '#', label: 'Home', icon: IconHome, active: true }] },
	{
		label: 'Inventory',
		items: [
			{ href: '#', label: 'Devices', icon: IconServer },
			{ href: '#', label: 'Sites', icon: IconBuilding },
		],
	},
]

/** Static copy of the Modal's markup: the real one opens in the top layer. */
function ModalPreview() {
	return (
		<div class="modal overview-modal">
			<div class="modal-panel">
				<div class="modal-header">
					<h2 class="modal-title">Discard changes?</h2>
				</div>
				<div class="modal-body">The new product name is not saved yet.</div>
				<div class="modal-footer">
					<button type="button">Keep editing</button>
					<button type="button">Discard</button>
				</div>
			</div>
		</div>
	)
}

/** Static copy of the open menu: the real one opens in the top layer. */
function DropdownMenuPreview() {
	return (
		<div class="dropdown-menu overview-dropdown-menu">
			<button type="button" class="dropdown-menu-item">
				<IconPencil size={16} /> Edit
			</button>
			<button type="button" class="dropdown-menu-item">
				<IconCopy size={16} /> Clone
			</button>
			<hr class="dropdown-menu-separator" />
			<button type="button" class="dropdown-menu-item dropdown-menu-item-danger">
				<IconTrash size={16} /> Delete
			</button>
		</div>
	)
}

function FiltersPreview() {
	const state = createFilters<Product>({
		filters: [{ key: 'category', label: 'Category', type: 'select' }],
		rows: products,
		defaultValues: { category: [products[0].category] },
	})
	return (
		<>
			<div class="filters-demo-toolbar">
				<FilterSearch state={state} shortcut={false} />
				<FilterDialog state={state} />
			</div>
			<FilterPills state={state} />
		</>
	)
}

const previews: Record<string, () => JSX.Element> = {
	'data-table': () => (
		<DataTable
			rows={products}
			columns={productColumns}
			getRowId={(product) => product.id}
			defaultSort={{ key: 'name', direction: 'asc' }}
		/>
	),
	'filter-table': () => (
		<FilterTable
			rows={devices.slice(0, 4)}
			columns={deviceColumns}
			filters={deviceFilters}
			getRowId={(device) => device.id}
			getCell={deviceCell}
		/>
	),
	filters: FiltersPreview,
	combobox: () => <Combobox value="1" onChange={() => {}} options={productOptions} />,
	'dropdown-menu': DropdownMenuPreview,
	modal: ModalPreview,
	'nav-sidebar': () => (
		<div class="overview-nav-sidebar">
			<NavSidebar groups={navGroups} />
			<NavSidebar groups={navGroups} collapsed />
		</div>
	),
	'search-bar': () => <SearchBar value="" onInput={() => {}} />,
	'color-input': () => <ColorInput value="#3b82f6" onInput={() => {}} />,
	'segmented-control': () => (
		<SegmentedControl
			ariaLabel="View"
			options={[
				{ value: 'list', label: 'List', icon: IconList },
				{ value: 'grid', label: 'Grid', icon: IconLayoutGrid },
				{ value: 'table', label: 'Table', icon: IconTable },
			]}
			value="list"
			onChange={() => {}}
		/>
	),
	pill: () => (
		<div class="pill-demo-row">
			<Pill>Accent</Pill>
			<Pill variant="neutral">Neutral</Pill>
			<Pill onRemove={() => {}}>Removable</Pill>
		</div>
	),
}

export type OverviewEntry = { id: string; label: string; description: string }

export function Overview(props: { pages: readonly OverviewEntry[] }) {
	return (
		<>
			<h1>Solid Components</h1>
			<p>Pick a component to open its interactive example.</p>

			<div class="overview-grid">
				<For each={props.pages}>
					{(page) => (
						<a class="overview-card" href={`#${page.id}`}>
							{/* Live but inert: the card link takes every click. */}
							<div class="overview-preview" inert aria-hidden="true">
								<div class="overview-preview-content">{previews[page.id]?.()}</div>
							</div>
							<div class="overview-text">
								<strong>{page.label}</strong>
								<span>{page.description}</span>
							</div>
						</a>
					)}
				</For>
			</div>
		</>
	)
}
