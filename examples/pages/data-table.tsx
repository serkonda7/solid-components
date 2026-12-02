import { createEffect, createSignal } from 'solid-js'
import {
	DataTable,
	type DataTableColumn,
	type DataTablePagination,
	type DataTableSort,
} from '../../src'
import { type Device, deviceCell, deviceColumns, devices } from '../devices'
import { type Product, products } from '../products'

const columns: DataTableColumn<Product>[] = [
	{
		key: 'name',
		label: 'Name',
		sortable: true,
		toggleable: false,
		getValue: (product) => product.name,
	},
	{ key: 'category', label: 'Category', sortable: true, getValue: (product) => product.category },
	{ key: 'price', label: 'Price', sortable: true, getValue: (product) => `$${product.price}` },
	{
		key: 'stock',
		label: 'Stock',
		sortable: true,
		defaultVisible: false,
		getValue: (product) => product.stock,
	},
]

const minimalColumns: DataTableColumn<Product>[] = [
	{ key: 'name', label: 'Name', getValue: (product) => product.name },
	{ key: 'category', label: 'Category', getValue: (product) => product.category },
	{ key: 'price', label: 'Price', getValue: (product) => `$${product.price}` },
	{ key: 'stock', label: 'Stock', getValue: (product) => product.stock },
]

/** Stands in for a backend: `rows` is only ever the requested page. */
function fetchDevices(sort: DataTableSort | undefined, page: number, pageSize: number) {
	const direction = sort?.direction === 'desc' ? -1 : 1
	const value = (device: Device) => String(device[sort?.key as keyof Device] ?? '')
	const sorted = sort
		? [...devices].sort((a, b) => direction * value(a).localeCompare(value(b)))
		: devices
	const start = (page - 1) * pageSize
	return new Promise<Device[]>((resolve) => {
		setTimeout(() => resolve(sorted.slice(start, start + pageSize)), 400)
	})
}

function ServerSideTable() {
	const [sort, setSort] = createSignal<DataTableSort>()
	const [paging, setPaging] = createSignal({ page: 1, pageSize: 5 })
	const [rows, setRows] = createSignal<Device[]>([])
	const [loading, setLoading] = createSignal(true)
	let latest = 0

	createEffect(() => {
		const request = ++latest
		const { page, pageSize } = paging()
		setLoading(true)
		fetchDevices(sort(), page, pageSize).then((next) => {
			if (request !== latest) return
			setRows(next)
			setLoading(false)
		})
	})

	const pagination = (): DataTablePagination => ({
		...paging(),
		rowCount: devices.length,
		pageSizeOptions: [5, 10, 25],
	})

	return (
		<DataTable
			rows={rows}
			columns={deviceColumns}
			getRowId={(device) => device.id}
			getCell={deviceCell}
			sortKey={() => sort()?.key}
			sortDirection={() => sort()?.direction ?? 'asc'}
			onSortChange={(next) => {
				setSort(next)
				setPaging((current) => ({ ...current, page: 1 }))
			}}
			pagination={pagination}
			onPaginationChange={setPaging}
			loading={loading}
			stickyHeader
			stickyActions
			rowActions={(device) => (
				<button type="button" aria-label={`Open ${device.name}`}>
					Open
				</button>
			)}
		/>
	)
}

export function DataTableExample() {
	const [loading, setLoading] = createSignal(false)
	const [empty, setEmpty] = createSignal(false)

	return (
		<>
			<h1>DataTable example</h1>
			<p>Sorting, custom cells, actions, loading, and empty states.</p>

			<div class="actions">
				<button type="button" onClick={() => setLoading((value) => !value)}>
					{loading() ? 'Hide loading' : 'Show loading'}
				</button>
				<button type="button" onClick={() => setEmpty((value) => !value)}>
					{empty() ? 'Show rows' : 'Show empty state'}
				</button>
			</div>

			<section class="table-card">
				<header class="table-header">
					<div>
						<h2>Products</h2>
						<p>Manage your inventory and availability.</p>
					</div>
					<span class="count">{products.length} items</span>
				</header>
				<DataTable
					rows={() => (empty() || loading() ? [] : products)}
					columns={columns}
					getRowId={(product) => product.id}
					defaultSort={{ key: 'name', direction: 'asc' }}
					showColumnCustomizer
					resizableColumns
					loading={loading}
					emptyContent={<p class="table-message">No products found.</p>}
					getCell={(product, column) =>
						column.key === 'stock' && product.stock === 0 ? (
							<span class="out-of-stock">Out of stock</span>
						) : (
							(column.getValue?.(product) ?? null)
						)
					}
					rowActions={(product) => (
						<button type="button" aria-label={`Edit ${product.name}`}>
							Edit
						</button>
					)}
				/>
			</section>

			<h2>Server-side pagination</h2>
			<p>
				Sorting and paging request one page at a time from a simulated backend, with a
				sticky header and actions column.
			</p>

			<section class="table-card">
				<ServerSideTable />
			</section>

			<h2>Minimal</h2>
			<p>
				Only <code>rows</code>, <code>columns</code>, and <code>getRowId</code>: no sorting,
				actions, column customizer, or resizing.
			</p>

			<section class="table-card">
				<DataTable
					rows={products}
					columns={minimalColumns}
					getRowId={(product) => product.id}
				/>
			</section>
		</>
	)
}
