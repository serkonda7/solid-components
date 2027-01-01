import {
	IconArrowAutofitWidth,
	IconCheck,
	IconChevronDown,
	IconChevronLeft,
	IconChevronRight,
	IconDeviceFloppy,
	IconEye,
	IconMenu,
	IconRotate,
} from '@tabler/icons-solidjs'
import {
	type ColumnDef,
	type ColumnSizingState,
	type ColumnVisibilityState,
	columnOrderingFeature,
	columnSizingFeature,
	columnVisibilityFeature,
	createSortedRowModel,
	createTable,
	functionalUpdate,
	type RowData,
	rowSortingFeature,
	type SortingState,
	tableFeatures,
	type Updater,
} from '@tanstack/solid-table'
import type { Accessor, JSX } from 'solid-js'
import {
	children,
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	on,
	Show,
	untrack,
} from 'solid-js'
import {
	createSavedEntries,
	cx,
	focusOnMount,
	isStringArray,
	listenOnDocument,
	loadJson,
	read,
	saveJson,
	wrapIndex,
} from './utils'

export type DataTableSortDirection = 'asc' | 'desc'

export interface DataTableSort {
	key: string
	direction: DataTableSortDirection
}

export interface DataTableColumn<TRow> {
	key: string
	label: string
	sortable?: boolean
	sortValue?: (row: TRow) => unknown
	class?: string
	/** Column width: a number (px) or any CSS length, e.g. `'12rem'` or `'20%'`. */
	width?: number | string
	/** Minimum column width: a number (px) or any CSS length. */
	minWidth?: number | string
	/** Maximum column width: a number (px) or any CSS length. */
	maxWidth?: number | string
	ariaLabel?: string
	/** Header content in place of `label`, which still names the column elsewhere. */
	header?: () => JSX.Element
	/**
	 * Header group key: adjacent visible columns with the same key share a cell
	 * in a header row above theirs, labeled by `headerGroupLabel`.
	 */
	headerGroup?: string
	/** Footer cell content; the footer row shows when any column has one. */
	footer?: () => JSX.Element
	getValue?: (row: TRow) => JSX.Element
	/** Whether the column is visible by default when the column customizer is used. Defaults to `true`. */
	defaultVisible?: boolean
	/** Whether the column can be hidden via the column customizer. Defaults to `true`. Non-toggleable columns are always shown. */
	toggleable?: boolean
}

/** The column setup a saved layout restores. */
export interface DataTableLayout {
	/** Visible toggleable columns; `toggleable: false` columns are always shown. */
	visibleColumns: string[]
	/** Every column in display order; missing columns are appended. */
	columnOrder: string[]
	/** Pixel widths by column key; empty or omitted for automatic layout. */
	columnWidths?: Record<string, number>
}

/** A named column layout the user saved for reuse. */
export interface DataTableSavedLayout {
	name: string
	layout: DataTableLayout
}

export interface DataTablePagination {
	/** Current page, starting at 1. */
	page: number
	pageSize: number
	/** Total rows across all pages. */
	rowCount: number
	/** Choices of the rows-per-page select; hidden when omitted. */
	pageSizeOptions?: number[]
}

export interface DataTablePaginationLabels {
	/** Accessible name of the pagination landmark. Defaults to `Pagination`. */
	navigation?: string
	/** Defaults to `Previous page`. */
	previous?: string
	/** Defaults to `Next page`. */
	next?: string
	/** Defaults to `Rows per page`. */
	pageSize?: string
	/** Defaults to `1–25 of 120`. */
	range?: (first: number, last: number, rowCount: number) => string
}

export interface DataTableProps<TRow> {
	rows: TRow[] | Accessor<TRow[]>
	columns: DataTableColumn<TRow>[]
	getRowId: (row: TRow) => string | number
	getCell?: (row: TRow, column: DataTableColumn<TRow>) => JSX.Element
	rowActions?: (row: TRow) => JSX.Element
	/** Header of the `rowActions` column. Defaults to `Actions`. */
	actionsLabel?: string
	sortKey?: string | Accessor<string | undefined>
	sortDirection?: DataTableSortDirection | Accessor<DataTableSortDirection>
	defaultSort?: DataTableSort
	onSort?: (key: string) => void
	onSortClear?: () => void
	onSortChange?: (sort: DataTableSort | undefined) => void
	visibleColumns?: string[] | Accessor<string[]>
	defaultVisibleColumns?: string[]
	onVisibleColumnsChange?: (visibleKeys: string[]) => void
	/**
	 * Persists the visible columns in `localStorage` under this exact key, e.g.
	 * `'myapp:columns:customers'`. Ignored while `visibleColumns` is controlled.
	 */
	storageKey?: string
	/** Controlled column order as column keys; pair with `onColumnOrderChange`. */
	columnOrder?: string[] | Accessor<string[]>
	defaultColumnOrder?: string[]
	onColumnOrderChange?: (orderedKeys: string[]) => void
	/** Shows a drag handle between column headers to resize columns. */
	resizableColumns?: boolean
	/** Restores pixel widths (by column key); a new value replaces the current widths, `{}` clears them. */
	columnWidths?: Record<string, number> | Accessor<Record<string, number>>
	/** Called with all current pixel widths (by column key) after a resize, and with `{}` on reset. */
	onColumnWidthsChange?: (widths: Record<string, number>) => void
	showColumnCustomizer?: boolean | Accessor<boolean>
	columnCustomizerLabel?: string
	columnCustomizerTitle?: string
	columnCustomizerShowAllLabel?: string
	/** Labels the button that fits every shown column to its content; needs `resizableColumns`. Defaults to `Fit widths`. */
	columnCustomizerFitLabel?: string
	columnCustomizerResetLabel?: string
	/**
	 * Saved column layouts (visibility, order, widths), listed in a menu opened by
	 * an arrow beside the column customizer button. Passing this (even `[]`)
	 * enables saving: "Save layout" names the current layout and emits the new
	 * list through `onSavedLayoutsChange`; persisting it is up to you.
	 */
	savedLayouts?: DataTableSavedLayout[] | Accessor<DataTableSavedLayout[]>
	onSavedLayoutsChange?: (savedLayouts: DataTableSavedLayout[]) => void
	/**
	 * Applies a column layout whenever a new value arrives, like picking a saved
	 * layout does. Not strict control: the user can change the columns afterwards.
	 */
	layout?: DataTableLayout | Accessor<DataTableLayout | undefined>
	/** Names the layout menu and its trigger. Defaults to `Saved layouts`. */
	savedLayoutsLabel?: string
	/** Defaults to `Save layout`. */
	saveLayoutLabel?: string
	/** Defaults to `Layout name`. */
	layoutNameLabel?: string
	/** Defaults to `Cancel`. */
	cancelLabel?: string
	/** Content rendered at the start of the toolbar, before the column customizer. */
	toolbar?: JSX.Element
	/** Keeps the header visible while the rows scroll, inside a viewport capped by `--data-table-max-height`. */
	stickyHeader?: boolean
	/** Keeps the `rowActions` column visible while the columns scroll horizontally. */
	stickyActions?: boolean
	/** Draws a vertical line between columns. */
	columnLines?: boolean
	/** Renders a pager for server-side pagination; `rows` must hold only the current page. */
	pagination?: DataTablePagination | Accessor<DataTablePagination>
	onPaginationChange?: (pagination: { page: number; pageSize: number }) => void
	paginationLabels?: DataTablePaginationLabels
	loading?: boolean | Accessor<boolean>
	empty?: boolean | Accessor<boolean>
	/** Replaces the skeleton rows and the loading text. */
	loadingContent?: JSX.Element
	/** Skeleton rows shown while loading without rows. Defaults to 5. */
	skeletonRows?: number
	emptyContent?: JSX.Element
	/**
	 * Splits the rows into collapsible groups by key, each its own `<tbody>`
	 * under a heading row; rows keep the table's sort within their group.
	 */
	groupBy?: (row: TRow) => string
	/** Heading content of a group, after its toggle. Defaults to the key. */
	groupLabel?: (key: string, rows: TRow[]) => JSX.Element
	/** Group keys in display order; unlisted groups follow in row order. */
	groupOrder?: string[] | Accessor<string[]>
	/** Whether a group starts expanded. Defaults to expanded. */
	defaultGroupOpen?: (key: string, rows: TRow[]) => boolean
	/** Content of a header group cell (see `column.headerGroup`). Defaults to the key. */
	headerGroupLabel?: (key: string) => JSX.Element
	class?: string
}

/** A cell of the header group row: a run of columns with the same group key, or none. */
interface HeaderGroupSpan {
	key: string | undefined
	span: number
	/** Key of the run's first column, which identifies the cell across renders. */
	id: string
}

const MIN_COLUMN_WIDTH = 40
/** Most extra width fitting all columns gives each one, if the container has room. */
const FIT_EXTRA_WIDTH = 12
const DEFAULT_SKELETON_ROWS = 5
const collator = new Intl.Collator(undefined, { numeric: true })

const features = tableFeatures({
	rowSortingFeature,
	sortedRowModel: createSortedRowModel(),
	columnVisibilityFeature,
	columnOrderingFeature,
	columnSizingFeature,
})

function compareSortValues(left: unknown, right: unknown): number {
	if (left === right) return 0
	if (left == null) return right == null ? 0 : -1
	if (right == null) return 1
	if (left instanceof Date && right instanceof Date) return left.getTime() - right.getTime()
	if (typeof left === 'number' && typeof right === 'number') return left - right
	return collator.compare(String(left), String(right))
}

/** Follows a pointer until it is released or cancelled. */
function trackPointer(
	target: EventTarget,
	onMove: (event: PointerEvent) => void,
	onEnd: () => void,
): void {
	const move = onMove as EventListener
	function end(): void {
		target.removeEventListener('pointermove', move)
		target.removeEventListener('pointerup', end)
		target.removeEventListener('pointercancel', end)
		onEnd()
	}
	target.addEventListener('pointermove', move)
	target.addEventListener('pointerup', end)
	target.addEventListener('pointercancel', end)
}

function sameKeys(a: string[], b: string[]): boolean {
	return a.length === b.length && a.every((key, index) => key === b[index])
}

declare const normalized: unique symbol
/** A layout from `normalizeLayout`; only these compare reliably. */
type NormalizedLayout = Required<DataTableLayout> & { readonly [normalized]: true }

function sameLayout(a: NormalizedLayout, b: NormalizedLayout): boolean {
	const widths = Object.keys(a.columnWidths)
	return (
		sameKeys(a.visibleColumns, b.visibleColumns) &&
		sameKeys(a.columnOrder, b.columnOrder) &&
		widths.length === Object.keys(b.columnWidths).length &&
		widths.every((key) => a.columnWidths[key] === b.columnWidths[key])
	)
}

function columnStyle<TRow>(
	column: DataTableColumn<TRow>,
	override?: number,
): JSX.CSSProperties | undefined {
	if (override !== undefined) {
		return {
			width: `${override}px`,
			'min-width': `${override}px`,
			'max-width': `${override}px`,
		}
	}
	const size = (value: number | string | undefined) =>
		typeof value === 'number' ? `${value}px` : value
	const style: JSX.CSSProperties = {}
	if (column.width !== undefined) style.width = size(column.width)
	if (column.minWidth !== undefined) style['min-width'] = size(column.minWidth)
	if (column.maxWidth !== undefined) style['max-width'] = size(column.maxWidth)
	return Object.keys(style).length > 0 ? style : undefined
}

/**
 * Generic accessible data table. Data fetching, navigation, and cell content
 * stay with the consuming app; this component owns table structure and the
 * repeated sort/loading states.
 */
export function DataTable<TRow>(props: DataTableProps<TRow>): JSX.Element {
	const rows = createMemo(() => read(props.rows))
	const loading = () => read(props.loading ?? false)
	const sortControlled = props.sortKey !== undefined || props.sortDirection !== undefined
	const [internalSort, setInternalSort] = createSignal<DataTableSort | undefined>(
		props.defaultSort,
	)
	const sortKey = () => (sortControlled ? read(props.sortKey) : internalSort()?.key)
	const sortDirection = () =>
		sortControlled ? read(props.sortDirection ?? 'asc') : (internalSort()?.direction ?? 'asc')
	const showCustomizer = () => read(props.showColumnCustomizer ?? false)
	const toolbar = children(() => props.toolbar)
	const hasToolbar = createMemo(() => toolbar.toArray().length > 0)

	const defaultVisibleKeys = createMemo(
		() =>
			props.defaultVisibleColumns ??
			props.columns
				.filter((column) => column.defaultVisible !== false)
				.map((column) => column.key),
	)
	// Read once: the key names a table, it is not expected to change.
	const storageKey = untrack(() => props.storageKey)
	const [uncontrolledVisible, setUncontrolledVisible] = createSignal<string[] | undefined>(
		untrack(() =>
			props.visibleColumns === undefined
				? loadJson(storageKey, (value) => (isStringArray(value) ? value : undefined))
				: undefined,
		),
	)
	const visibleKeys = () =>
		props.visibleColumns !== undefined
			? read(props.visibleColumns)
			: (uncontrolledVisible() ?? defaultVisibleKeys())
	const columnVisibility = createMemo<ColumnVisibilityState>(() => {
		const visible = new Set(visibleKeys())
		return Object.fromEntries(
			props.columns.map((column) => [
				column.key,
				column.toggleable === false || visible.has(column.key),
			]),
		)
	})

	const [uncontrolledOrder, setUncontrolledOrder] = createSignal<string[] | undefined>(undefined)
	const columnOrder = () =>
		props.columnOrder !== undefined
			? read(props.columnOrder)
			: (uncontrolledOrder() ?? props.defaultColumnOrder ?? [])
	const sorting = createMemo<SortingState>(() => {
		const key = sortKey()
		return key === undefined ? [] : [{ id: key, desc: sortDirection() === 'desc' }]
	})
	// Public row types stay unconstrained; TanStack only requires object rows.
	type TableRow = TRow & RowData
	const columnDefs = createMemo(() =>
		props.columns.map((column): ColumnDef<typeof features, TableRow> => ({
			id: column.key,
			accessorFn: (row) =>
				column.sortValue
					? column.sortValue(row)
					: (row as Record<string, unknown>)[column.key],
			enableHiding: column.toggleable !== false,
			sortFn: (left, right, id) => compareSortValues(left.getValue(id), right.getValue(id)),
		})),
	)

	const table = createTable<typeof features, TableRow>({
		features,
		get data() {
			return rows() as TableRow[]
		},
		get columns() {
			return columnDefs()
		},
		getRowId: (row) => String(props.getRowId(row)),
		manualSorting: sortControlled,
		enableMultiSort: false,
		sortDescFirst: false,
		defaultColumn: { minSize: MIN_COLUMN_WIDTH },
		state: {
			get sorting() {
				return sorting()
			},
			get columnVisibility() {
				return columnVisibility()
			},
			get columnOrder() {
				return columnOrder()
			},
		},
		onSortingChange: changeSort,
		onColumnVisibilityChange: changeVisibility,
		onColumnOrderChange: (updater) => setColumnOrder(functionalUpdate(updater, columnOrder())),
	})

	/** The consumer's columns for table columns; rendering stays keyed on them. */
	const columnsByKey = createMemo(
		() => new Map(props.columns.map((column) => [column.key, column] as const)),
	)
	const toDataColumns = (columns: { id: string }[]) =>
		columns.flatMap((column) => columnsByKey().get(column.id) ?? [])
	const orderedColumns = createMemo(() => toDataColumns(table.getAllLeafColumns()))
	const visibleColumns = createMemo(() => toDataColumns(table.getVisibleLeafColumns()))
	/** Header group cells over the visible columns; empty when no column has a group. */
	const headerGroups = createMemo((): HeaderGroupSpan[] => {
		const columns = visibleColumns()
		if (!columns.some((column) => column.headerGroup !== undefined)) return []
		const spans: HeaderGroupSpan[] = []
		for (const column of columns) {
			const last = spans.at(-1)
			if (last && column.headerGroup !== undefined && last.key === column.headerGroup) {
				last.span += 1
			} else {
				spans.push({ key: column.headerGroup, span: 1, id: column.key })
			}
		}
		return spans
	})
	const hasFooter = createMemo(() =>
		visibleColumns().some((column) => column.footer !== undefined),
	)
	// Rows are keyed by the consumer's objects so their DOM survives new `rows` arrays.
	const sortedRows = createMemo(() => table.getRowModel().rows.map((row) => row.original))
	/** Sorted rows per group key, in `groupOrder` and then first-row order. */
	const groupedRows = createMemo(() => {
		const groupBy = props.groupBy
		const groups = new Map<string, TRow[]>()
		if (!groupBy) return groups
		for (const key of read(props.groupOrder ?? [])) groups.set(key, [])
		for (const row of sortedRows()) {
			const key = groupBy(row)
			const members = groups.get(key)
			if (members) members.push(row)
			else groups.set(key, [row])
		}
		for (const [key, members] of groups) {
			if (members.length === 0) groups.delete(key)
		}
		return groups
	})
	// Keyed by string so a group's DOM survives new rows.
	const groupKeys = createMemo(() => [...groupedRows().keys()])
	const groupRows = (key: string): TRow[] => groupedRows().get(key) ?? []
	/** Explicit expand/collapse choices; other groups follow `defaultGroupOpen`. */
	const [groupToggles, setGroupToggles] = createSignal<Record<string, boolean>>({})
	const isGroupOpen = (key: string): boolean =>
		groupToggles()[key] ?? props.defaultGroupOpen?.(key, groupRows(key)) ?? true
	function toggleGroup(key: string): void {
		const open = isGroupOpen(key)
		setGroupToggles((toggles) => ({ ...toggles, [key]: !open }))
	}
	const toggleableColumns = createMemo(() =>
		props.columns.filter((column) => column.toggleable !== false),
	)
	const allToggleableKeys = createMemo(() => toggleableColumns().map((column) => column.key))

	function changeSort(updater: Updater<SortingState>): void {
		const [entry] = functionalUpdate(updater, sorting())
		const next: DataTableSort | undefined = entry && {
			key: entry.id,
			direction: entry.desc ? 'desc' : 'asc',
		}
		// Only the sorted column can cycle to unsorted.
		const key = next?.key ?? sortKey()
		if (!sortControlled) setInternalSort(next)
		if (key !== undefined) props.onSort?.(key)
		if (!next) props.onSortClear?.()
		props.onSortChange?.(next)
	}

	function orderKeys(keys: string[]): string[] {
		const order = new Map(props.columns.map((column, index) => [column.key, index] as const))
		return [...keys].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
	}

	function setVisibleKeys(next: string[]): void {
		const ordered = orderKeys(next)
		if (props.visibleColumns === undefined) {
			setUncontrolledVisible(ordered)
			saveJson(storageKey, ordered)
		}
		props.onVisibleColumnsChange?.(ordered)
	}

	function changeVisibility(updater: Updater<ColumnVisibilityState>): void {
		const next = functionalUpdate(updater, columnVisibility())
		// Keep keys for unknown/removed columns out of the state; non-toggleable
		// columns stay visible implicitly and are not tracked here.
		setVisibleKeys(allToggleableKeys().filter((key) => next[key]))
	}

	function setColumnOrder(next: string[]): void {
		if (props.columnOrder === undefined) setUncontrolledOrder(next)
		props.onColumnOrderChange?.(next)
	}

	/** Moves the column with `key` to `index` within the current order. */
	function moveColumn(key: string, index: number): void {
		const keys = table.getAllLeafColumns().map((column) => column.id)
		const from = keys.indexOf(key)
		if (from === -1 || index < 0 || index >= keys.length || index === from) return
		keys.splice(from, 1)
		keys.splice(index, 0, key)
		table.setColumnOrder(keys)
	}

	/** `order` limited to known columns, with missing ones appended. */
	function completeOrder(order: string[]): string[] {
		const remaining = new Set(columnsByKey().keys())
		const known = order.filter((key) => remaining.delete(key))
		return [...known, ...remaining]
	}

	function resetColumns(): void {
		setVisibleKeys(defaultVisibleKeys())
		// Forget the saved choice so later changes to the defaults apply.
		if (props.visibleColumns === undefined) saveJson(storageKey, undefined)
		setColumnOrder(completeOrder(props.defaultColumnOrder ?? []))
		clearWidths()
		emitWidths()
	}

	// Pixel widths once resized; until then the browser lays out the columns.
	// The table then fills its container at least (`min-width: 100%`), and a
	// filler cell at the end of each row takes what the columns leave.
	const widths = () => table.atoms.columnSizing.get()
	/** Content width of the actions column, if any; set once the table is resized. */
	const [extraWidth, setExtraWidth] = createSignal<number | undefined>()
	const tableWidth = () => {
		const extra = extraWidth()
		return extra === undefined ? undefined : table.getTotalSize() + extra
	}
	let tableRef: HTMLTableElement | undefined

	function clearWidths(): void {
		// In this order: without an extra width, nothing refits the emptied columns.
		setExtraWidth(undefined)
		table.setColumnSizing({})
	}

	/**
	 * Content width of the column at `index`. Cells can't report it in place: they
	 * fill their column, so it is measured on copies in an unconstrained table that
	 * sits beside the real one and picks up the same CSS.
	 */
	function fitColumn(index: number): number {
		if (!tableRef) return 0
		const probe = tableRef.cloneNode(false) as HTMLTableElement
		probe.classList.remove('data-table-resized')
		probe.style.cssText = 'position:absolute;visibility:hidden;width:max-content;max-width:none'
		for (const row of tableRef.rows) {
			if (
				row.classList.contains('data-table-group-row') ||
				row.classList.contains('data-table-header-group-row')
			)
				continue
			const cell = row.cells[index]?.cloneNode(true) as HTMLTableCellElement | undefined
			if (!cell) continue
			cell.removeAttribute('style')
			probe.insertRow().append(cell)
		}
		tableRef.after(probe)
		const width = probe.getBoundingClientRect().width
		probe.remove()
		return Math.ceil(width)
	}

	const actionsIndex = () => visibleColumns().length

	/**
	 * Pins `sizing`, or returns to automatic layout when it is empty. The actions
	 * column is fitted the first time; the fit effect below fills visible columns
	 * without a width.
	 */
	function restoreWidths(sizing: ColumnSizingState): void {
		if (Object.keys(sizing).length === 0) {
			clearWidths()
			return
		}
		table.setColumnSizing(sizing)
		setExtraWidth((extra) => extra ?? (props.rowActions ? fitColumn(untrack(actionsIndex)) : 0))
	}

	function emitWidths(): void {
		props.onColumnWidthsChange?.(widths())
	}

	createEffect(() => {
		if (props.columnWidths !== undefined) restoreWidths(read(props.columnWidths))
	})

	// Columns without a width, e.g. one that was re-shown or added since the widths were saved.
	createEffect(() => {
		const keys = visibleColumns().map((column) => column.key)
		const current = widths()
		if (extraWidth() === undefined || keys.every((key) => current[key] !== undefined)) return
		const next = { ...current }
		for (const [index, key] of keys.entries()) {
			next[key] ??= Math.max(MIN_COLUMN_WIDTH, fitColumn(index))
		}
		table.setColumnSizing(next)
	})

	// Pinned widths hold the actions column to its size when they were set, which
	// can predate the rows.
	createEffect(() => {
		sortedRows()
		const extra = untrack(extraWidth)
		if (!props.rowActions || extra === undefined) return
		setExtraWidth(Math.max(extra, fitColumn(untrack(actionsIndex))))
	})

	/**
	 * Current rendered widths, which resizing pins so other columns don't shift.
	 * The actions column is pinned to its content; the space it may fill until
	 * then goes to the filler.
	 */
	function measureWidths(el: HTMLTableElement): { sizing: ColumnSizingState; extra: number } {
		const sizing: ColumnSizingState = {}
		for (const th of el.querySelectorAll<HTMLElement>('th[data-column-key]')) {
			sizing[th.dataset.columnKey as string] = th.getBoundingClientRect().width
		}
		return { sizing, extra: props.rowActions ? fitColumn(actionsIndex()) : 0 }
	}

	const resized = () => tableWidth() !== undefined
	/** Cells per row: visible columns, actions, and the filler once resized. */
	const columnCount = () =>
		visibleColumns().length + (props.rowActions ? 1 : 0) + (resized() ? 1 : 0)
	const actionsStyle = (): JSX.CSSProperties | undefined =>
		resized() ? { width: `${extraWidth()}px` } : undefined

	function applyWidths(sizing: ColumnSizingState, extra: number): void {
		table.setColumnSizing(sizing)
		setExtraWidth(extra)
	}

	function startResize(event: PointerEvent, key: string): void {
		if (!tableRef) return
		event.preventDefault()
		event.stopPropagation()
		const handle = event.currentTarget as HTMLElement
		handle.setPointerCapture(event.pointerId)
		const startX = event.clientX
		const { sizing, extra } = measureWidths(tableRef)
		const startWidth = sizing[key] ?? MIN_COLUMN_WIDTH
		let moved = false

		trackPointer(
			handle,
			(e) => {
				if (!moved && Math.abs(e.clientX - startX) < 2) return
				moved = true
				const next = Math.max(MIN_COLUMN_WIDTH, startWidth + e.clientX - startX)
				applyWidths({ ...sizing, [key]: next }, extra)
			},
			() => {
				if (moved) emitWidths()
			},
		)
	}

	/** Pins the rendered widths with the column `key` resized by `width`, and reports them. */
	function resizeColumn(key: string, width: (current: number) => number): void {
		if (!tableRef) return
		const { sizing, extra } = measureWidths(tableRef)
		const next = Math.max(MIN_COLUMN_WIDTH, width(sizing[key] ?? MIN_COLUMN_WIDTH))
		applyWidths({ ...sizing, [key]: next }, extra)
		emitWidths()
	}

	function autofit(key: string): void {
		const index = visibleColumns().findIndex((column) => column.key === key)
		resizeColumn(key, () => fitColumn(index))
	}

	/**
	 * Fits every visible column to its content, plus a little air as far as the
	 * container has room for it without scrolling, and reports the widths.
	 */
	function autofitAll(): void {
		const keys = visibleColumns().map((column) => column.key)
		if (!tableRef || keys.length === 0) return
		const sizing: ColumnSizingState = {}
		for (const [index, key] of keys.entries()) {
			sizing[key] = Math.max(MIN_COLUMN_WIDTH, fitColumn(index))
		}
		const extra = props.rowActions ? fitColumn(actionsIndex()) : 0
		const total = Object.values(sizing).reduce((sum, width) => sum + width, extra)
		const spare = (tableRef.parentElement?.clientWidth ?? 0) - total
		const air = Math.min(FIT_EXTRA_WIDTH, Math.max(0, Math.floor(spare / keys.length)))
		for (const key of keys) sizing[key] = (sizing[key] ?? 0) + air
		applyWidths(sizing, extra)
		emitWidths()
	}

	function resizeByKey(event: KeyboardEvent, key: string): void {
		if (event.key === 'Enter') {
			event.preventDefault()
			autofit(key)
			return
		}
		const step = event.key === 'ArrowLeft' ? -10 : event.key === 'ArrowRight' ? 10 : 0
		if (!step) return
		event.preventDefault()
		resizeColumn(key, (current) => current + step)
	}

	/**
	 * `layout` against the current columns: unknown keys dropped, the order
	 * completed, and widths rounded and kept for visible columns only, so equal
	 * layouts compare equal.
	 */
	function normalizeLayout(layout: DataTableLayout): NormalizedLayout {
		const visible = new Set(layout.visibleColumns)
		const visibleColumns = allToggleableKeys().filter((key) => visible.has(key))
		const shown = (key: string) =>
			visible.has(key) || columnsByKey().get(key)?.toggleable === false
		const columnWidths: Record<string, number> = {}
		for (const [key, width] of Object.entries(layout.columnWidths ?? {})) {
			if (columnsByKey().has(key) && shown(key) && Number.isFinite(width) && width > 0) {
				columnWidths[key] = Math.round(width)
			}
		}
		const columnOrder = completeOrder(layout.columnOrder)
		return { visibleColumns, columnOrder, columnWidths } as NormalizedLayout
	}

	/** The layout on screen; widths only once the columns are resized. */
	const currentLayout = createMemo(() =>
		normalizeLayout({
			visibleColumns: visibleKeys(),
			columnOrder: orderedColumns().map((column) => column.key),
			columnWidths: resized() ? widths() : {},
		}),
	)

	/** Saved layouts; the current one is checked in the menu. */
	const layouts = createSavedEntries<DataTableSavedLayout>({
		entries: () => (props.savedLayouts !== undefined ? read(props.savedLayouts) : undefined),
		matches: (saved) => sameLayout(normalizeLayout(saved.layout), currentLayout()),
		onChange: (saved) => props.onSavedLayoutsChange?.(saved),
	})

	function applyLayout(value: DataTableLayout): void {
		const layout = normalizeLayout(value)
		setVisibleKeys(layout.visibleColumns)
		setColumnOrder(layout.columnOrder)
		restoreWidths(layout.columnWidths)
		emitWidths()
	}

	function applySavedLayout(name: string): void {
		const saved = layouts.find(name)
		if (saved) applyLayout(saved.layout)
	}

	createEffect(
		on(
			() => read(props.layout),
			(layout) => {
				if (layout) applyLayout(layout)
			},
		),
	)

	function saveLayout(event: SubmitEvent): void {
		event.preventDefault()
		if (layouts.save((name) => ({ name, layout: currentLayout() }))) closeLayoutMenu()
	}

	const [draggedKey, setDraggedKey] = createSignal<string | undefined>()

	const customizerId = createUniqueId()
	const panelId = `${customizerId}-panel`
	const layoutMenuId = `${customizerId}-layouts`
	/** At most one popup is open: the column panel or the layout menu. */
	const [popup, setPopup] = createSignal<'columns' | 'layouts' | undefined>()
	const customizerOpen = () => popup() === 'columns'
	const layoutMenuOpen = () => popup() === 'layouts'
	let customizerRoot: HTMLDivElement | undefined
	let layoutTrigger: HTMLButtonElement | undefined
	let layoutMenu: HTMLDivElement | undefined

	function layoutItems(): HTMLElement[] {
		return [...(layoutMenu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
	}

	/** Opens the layout menu and focuses the checked item, else the first or last one. */
	function openLayoutMenu(edge: 'first' | 'last'): void {
		layouts.setNaming(false)
		setPopup('layouts')
		const items = layoutItems()
		const checked = items.find((item) => item.getAttribute('aria-checked') === 'true')
		;(checked ?? (edge === 'first' ? items[0] : items.at(-1)))?.focus()
	}

	function closeLayoutMenu(): void {
		setPopup(undefined)
		layoutTrigger?.focus()
	}

	function onLayoutTriggerKeyDown(event: KeyboardEvent): void {
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
		event.preventDefault()
		openLayoutMenu(event.key === 'ArrowDown' ? 'first' : 'last')
	}

	/** Menu keyboard pattern: arrows and Home/End move, Escape returns to the trigger. */
	function onLayoutMenuKeyDown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			event.preventDefault()
			closeLayoutMenu()
			return
		}
		if (event.key === 'Tab') {
			setPopup(undefined)
			return
		}
		const items = layoutItems()
		const index = items.indexOf(document.activeElement as HTMLElement)
		let next: number
		switch (event.key) {
			case 'ArrowDown':
				next = wrapIndex(index + 1, items.length)
				break
			case 'ArrowUp':
				next = wrapIndex(index - 1, items.length)
				break
			case 'Home':
				next = 0
				break
			case 'End':
				next = items.length - 1
				break
			default:
				return
		}
		event.preventDefault()
		items[next]?.focus()
	}

	function pickLayout(name: string): void {
		applySavedLayout(name)
		closeLayoutMenu()
	}

	createEffect(() => {
		if (popup() === undefined || !showCustomizer()) {
			layouts.setNaming(false)
			return
		}
		function onPointerDown(event: PointerEvent): void {
			if (customizerRoot && !customizerRoot.contains(event.target as Node)) {
				setPopup(undefined)
			}
		}
		// Escape handled inside a popup (the layout menu, its name form) is prevented.
		function onKeyDown(event: KeyboardEvent): void {
			if (event.key === 'Escape' && !event.defaultPrevented) setPopup(undefined)
		}
		listenOnDocument('pointerdown', onPointerDown)
		listenOnDocument('keydown', onKeyDown)
	})

	function cell(row: TRow, column: DataTableColumn<TRow>): JSX.Element {
		return props.getCell?.(row, column) ?? column.getValue?.(row) ?? null
	}

	function ariaSort(column: DataTableColumn<TRow>): JSX.AriaAttributes['aria-sort'] {
		if (!column.sortable) return undefined
		if (sortKey() !== column.key) return 'none'
		return sortDirection() === 'asc' ? 'ascending' : 'descending'
	}

	function sortIndicator(column: DataTableColumn<TRow>): string {
		if (sortKey() !== column.key) return ''
		return sortDirection() === 'asc' ? '▲' : '▼'
	}

	const isSortable = (column: DataTableColumn<TRow>): boolean =>
		Boolean(column.sortable) && (!sortControlled || Boolean(props.onSort || props.onSortChange))

	function onDragStart(e: DragEvent, column: DataTableColumn<TRow>): void {
		setDraggedKey(column.key)
		e.dataTransfer?.setData('text/plain', column.key)
		if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
	}

	function onDragOver(e: DragEvent, index: number): void {
		const key = draggedKey()
		if (key === undefined) return
		e.preventDefault()
		moveColumn(key, index)
	}

	function moveByKey(e: KeyboardEvent, column: DataTableColumn<TRow>, index: number): void {
		const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
		if (!e.altKey || !step) return
		e.preventDefault()
		const focused = document.activeElement as HTMLElement | null
		moveColumn(column.key, index + step)
		// Reordering may detach the focused element.
		focused?.focus()
	}

	/** Native drag and drop doesn't reach touch input, so the grip tracks the pointer itself. */
	function startPointerDrag(e: PointerEvent, column: DataTableColumn<TRow>): void {
		if (e.pointerType === 'mouse') return
		setDraggedKey(column.key)
		// On the document: reordering may detach the grip, which ends pointer capture.
		trackPointer(
			document,
			(event) => {
				const item = document
					.elementFromPoint(event.clientX, event.clientY)
					?.closest('.data-table-customizer-item')
				if (!item?.parentElement) return
				moveColumn(
					column.key,
					Array.prototype.indexOf.call(item.parentElement.children, item),
				)
			},
			() => setDraggedKey(undefined),
		)
	}

	function customizerItem(column: DataTableColumn<TRow>, index: () => number): JSX.Element {
		const label = column.ariaLabel ?? column.label
		return (
			<li
				class="data-table-customizer-item"
				classList={{ 'data-table-customizer-item-dragging': draggedKey() === column.key }}
				draggable="true"
				onDragStart={(e) => onDragStart(e, column)}
				onDragOver={(e) => onDragOver(e, index())}
				onDrop={(e) => e.preventDefault()}
				onDragEnd={() => setDraggedKey(undefined)}
				onKeyDown={(e) => moveByKey(e, column, index())}
			>
				{/* Keyboard users reach an item through its checkbox; a disabled one can't take focus, so its grip does. */}
				{/* The grip is where a native drag starts, which a <button> doesn't reliably do */}
				<span
					class="data-table-customizer-grip"
					role="button"
					aria-label={`Reorder ${label}`}
					aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
					tabindex={column.toggleable === false ? 0 : -1}
					onPointerDown={(e) => startPointerDrag(e, column)}
				>
					<IconMenu size={14} aria-hidden="true" />
				</span>
				<label class="data-table-customizer-option">
					<input
						type="checkbox"
						checked={columnVisibility()[column.key]}
						disabled={column.toggleable === false}
						aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
						onChange={(e) =>
							table.getColumn(column.key)?.toggleVisibility(e.currentTarget.checked)
						}
					/>
					{label}
				</label>
			</li>
		)
	}

	const allColumnsVisible = () => Object.values(columnVisibility()).every(Boolean)

	function customizerPanel(): JSX.Element {
		return (
			<div
				id={panelId}
				role="dialog"
				aria-label={props.columnCustomizerTitle ?? 'Customize columns'}
				class="data-table-customizer-panel"
			>
				<p class="data-table-customizer-title">
					{props.columnCustomizerTitle ?? 'Shown columns'}
				</p>
				<ul class="data-table-customizer-list">
					<For each={orderedColumns()}>
						{(column, index) => customizerItem(column, index)}
					</For>
				</ul>
				<hr class="data-table-layout-separator" />
				<div class="data-table-customizer-menu">
					{/* Not `disabled`: that would drop focus when the click itself shows the last column. */}
					<button
						type="button"
						class="data-table-layout-item"
						aria-disabled={allColumnsVisible()}
						onClick={() => {
							if (!allColumnsVisible()) table.toggleAllColumnsVisible(true)
						}}
					>
						<IconEye size={14} aria-hidden="true" />
						{props.columnCustomizerShowAllLabel ?? 'Show all'}
					</button>
					<Show when={props.resizableColumns}>
						<button type="button" class="data-table-layout-item" onClick={autofitAll}>
							<IconArrowAutofitWidth size={14} aria-hidden="true" />
							{props.columnCustomizerFitLabel ?? 'Fit widths'}
						</button>
					</Show>
					<button type="button" class="data-table-layout-item" onClick={resetColumns}>
						<IconRotate size={14} aria-hidden="true" />
						{props.columnCustomizerResetLabel ?? 'Reset'}
					</button>
				</div>
			</div>
		)
	}

	function layoutMenuItem(saved: DataTableSavedLayout): JSX.Element {
		const checked = () => layouts.current()?.name === saved.name
		return (
			<button
				type="button"
				role="menuitemradio"
				class="data-table-layout-item"
				aria-checked={checked()}
				tabindex="-1"
				onClick={() => pickLayout(saved.name)}
			>
				<span class="data-table-layout-check" aria-hidden="true">
					<Show when={checked()}>
						<IconCheck size={14} />
					</Show>
				</span>
				{saved.name}
			</button>
		)
	}

	const savedLayoutsLabel = () => props.savedLayoutsLabel ?? 'Saved layouts'
	const saveLayoutLabel = () => props.saveLayoutLabel ?? 'Save layout'
	const layoutNameLabel = () => props.layoutNameLabel ?? 'Layout name'

	function layoutMenuContent(): JSX.Element {
		return (
			// eslint-disable-next-line jsx-a11y/interactive-supports-focus -- Menu items receive focus and key events bubble here.
			<div
				ref={layoutMenu}
				id={layoutMenuId}
				role="menu"
				aria-label={savedLayoutsLabel()}
				class="data-table-customizer-panel data-table-layout-menu"
				onKeyDown={onLayoutMenuKeyDown}
			>
				<For each={layouts.entries() ?? []}>{layoutMenuItem}</For>
				<Show when={(layouts.entries()?.length ?? 0) > 0}>
					<hr class="data-table-layout-separator" />
				</Show>
				<button
					type="button"
					role="menuitem"
					class="data-table-layout-item"
					tabindex="-1"
					onClick={() => layouts.startNaming()}
				>
					<span class="data-table-layout-check" aria-hidden="true">
						<IconDeviceFloppy size={14} />
					</span>
					{`${saveLayoutLabel()}…`}
				</button>
			</div>
		)
	}

	function layoutSaveDialog(): JSX.Element {
		return (
			<div
				id={layoutMenuId}
				role="dialog"
				aria-label={saveLayoutLabel()}
				class="data-table-customizer-panel"
			>
				<form
					class="data-table-layout-save"
					onSubmit={saveLayout}
					onKeyDown={(e) => {
						if (e.key !== 'Escape') return
						e.preventDefault()
						closeLayoutMenu()
					}}
				>
					<input
						ref={focusOnMount}
						type="text"
						aria-label={layoutNameLabel()}
						placeholder={layoutNameLabel()}
						value={layouts.name()}
						onInput={(e) => layouts.setName(e.currentTarget.value)}
					/>
					<div class="data-table-customizer-actions">
						<button type="submit">
							<IconDeviceFloppy size={14} aria-hidden="true" />
							{saveLayoutLabel()}
						</button>
						<button type="button" onClick={closeLayoutMenu}>
							{props.cancelLabel ?? 'Cancel'}
						</button>
					</div>
				</form>
			</div>
		)
	}

	function layoutTriggerButton(): JSX.Element {
		return (
			<button
				ref={layoutTrigger}
				type="button"
				class="data-table-customizer-button data-table-layout-trigger"
				aria-label={savedLayoutsLabel()}
				aria-haspopup="menu"
				aria-expanded={layoutMenuOpen()}
				aria-controls={layoutMenuId}
				onClick={() => (layoutMenuOpen() ? setPopup(undefined) : openLayoutMenu('first'))}
				onKeyDown={onLayoutTriggerKeyDown}
			>
				<IconChevronDown size={14} aria-hidden="true" />
			</button>
		)
	}

	function customizer(): JSX.Element {
		const hasLayouts = () => layouts.entries() !== undefined
		return (
			<div ref={customizerRoot} class="data-table-customizer">
				<button
					type="button"
					class="data-table-customizer-button"
					classList={{ 'data-table-customizer-button-split': hasLayouts() }}
					aria-haspopup="dialog"
					aria-expanded={customizerOpen()}
					aria-controls={panelId}
					onClick={() => setPopup(customizerOpen() ? undefined : 'columns')}
				>
					<span aria-hidden="true">⚙</span>{' '}
					<span class="data-table-customizer-label">
						{props.columnCustomizerLabel ?? 'Columns'}
					</span>
				</button>
				<Show when={hasLayouts()}>{layoutTriggerButton()}</Show>
				<Show when={customizerOpen()}>{customizerPanel()}</Show>
				<Show when={layoutMenuOpen()}>
					<Show when={layouts.naming()} fallback={layoutMenuContent()}>
						{layoutSaveDialog()}
					</Show>
				</Show>
			</div>
		)
	}

	function headerContent(column: DataTableColumn<TRow>): JSX.Element {
		return column.header ? column.header() : column.label
	}

	/** Trailing header cells (actions, filler) of a header row. */
	function headerTail(actions: () => JSX.Element): JSX.Element {
		return (
			<>
				<Show when={props.rowActions}>
					<th class="data-table-actions" style={actionsStyle()}>
						{actions()}
					</th>
				</Show>
				<Show when={resized()}>
					<th class="data-table-filler" aria-hidden="true" />
				</Show>
			</>
		)
	}

	function headerGroupRow(): JSX.Element {
		return (
			<tr class="data-table-header-group-row">
				<For each={headerGroups()}>
					{(group) => (
						<Show
							when={group.key}
							fallback={
								<th class="data-table-header-group-empty" colSpan={group.span} />
							}
						>
							{(key) => (
								<th
									class="data-table-header-group"
									colSpan={group.span}
									scope="colgroup"
								>
									{props.headerGroupLabel ? props.headerGroupLabel(key()) : key()}
								</th>
							)}
						</Show>
					)}
				</For>
				{headerTail(() => null)}
			</tr>
		)
	}

	function footerRow(): JSX.Element {
		return (
			<tr>
				{rowCells(
					(column) => column.footer?.() ?? null,
					() => null,
				)}
			</tr>
		)
	}

	function headerCell(column: DataTableColumn<TRow>): JSX.Element {
		return (
			<th
				class={column.class}
				data-column-key={column.key}
				style={columnStyle(column, widths()[column.key])}
				aria-sort={ariaSort(column)}
			>
				<Show when={isSortable(column)} fallback={headerContent(column)}>
					<button
						type="button"
						class="data-table-sort"
						onClick={() => table.getColumn(column.key)?.toggleSorting()}
					>
						{headerContent(column)}
						<span class="data-table-sort-indicator" aria-hidden="true">
							{sortIndicator(column)}
						</span>
					</button>
				</Show>
				<Show when={props.resizableColumns}>
					{/* A focusable separator is the ARIA window-splitter pattern; <hr> can't take focus or key handlers */}
					<span
						class="data-table-resize-handle"
						role="separator"
						aria-orientation="vertical"
						aria-label={`Resize ${column.ariaLabel ?? column.label}`}
						tabindex="0"
						onPointerDown={(e) => startResize(e, column.key)}
						onKeyDown={(e) => resizeByKey(e, column.key)}
						onDblClick={() => autofit(column.key)}
					/>
				</Show>
			</th>
		)
	}

	/** A row's cells: one per visible column, the actions cell, and the filler once resized. */
	function rowCells(
		content: (column: DataTableColumn<TRow>) => JSX.Element,
		actions: () => JSX.Element,
	): JSX.Element {
		// Body cells carry only the static column size: once resized the table uses
		// `table-layout: fixed`, so the header row determines the pixel width of each column.
		return (
			<>
				<For each={visibleColumns()}>
					{(column) => (
						<td class={column.class} style={columnStyle(column)}>
							{content(column)}
						</td>
					)}
				</For>
				<Show when={props.rowActions}>
					<td class="data-table-actions" style={actionsStyle()}>
						{actions()}
					</td>
				</Show>
				<Show when={resized()}>
					<td class="data-table-filler" aria-hidden="true" />
				</Show>
			</>
		)
	}

	function bodyRow(row: TRow): JSX.Element {
		return (
			<tr>
				{rowCells(
					(column) => cell(row, column),
					() => props.rowActions?.(row),
				)}
			</tr>
		)
	}

	function groupBody(key: string): JSX.Element {
		return (
			<tbody class="data-table-group">
				<tr class="data-table-group-row">
					<th scope="rowgroup" colSpan={columnCount()}>
						<button
							type="button"
							class="data-table-group-toggle"
							aria-expanded={isGroupOpen(key)}
							onClick={() => toggleGroup(key)}
						>
							<IconChevronDown
								size={14}
								aria-hidden="true"
								class="data-table-group-chevron"
							/>
							{props.groupLabel ? props.groupLabel(key, groupRows(key)) : key}
						</button>
					</th>
				</tr>
				<Show when={isGroupOpen(key)}>
					<For each={groupRows(key)}>{bodyRow}</For>
				</Show>
			</tbody>
		)
	}

	function skeletonRow(): JSX.Element {
		const skeleton = () => <span class="data-table-skeleton" />
		return <tr aria-hidden="true">{rowCells(skeleton, skeleton)}</tr>
	}

	const pagination = () => read(props.pagination)
	const pageCount = () => {
		const current = pagination()
		return current ? Math.max(1, Math.ceil(current.rowCount / current.pageSize)) : 1
	}

	function changePage(page: number): void {
		const current = pagination()
		if (current) props.onPaginationChange?.({ page, pageSize: current.pageSize })
	}

	function rangeLabel(current: DataTablePagination): string {
		const first = Math.min((current.page - 1) * current.pageSize + 1, current.rowCount)
		const last = Math.min(current.page * current.pageSize, current.rowCount)
		const format = props.paginationLabels?.range
		return format
			? format(first, last, current.rowCount)
			: `${first}–${last} of ${current.rowCount}`
	}

	function pager(current: () => DataTablePagination): JSX.Element {
		return (
			<nav
				class="data-table-pagination"
				aria-label={props.paginationLabels?.navigation ?? 'Pagination'}
			>
				<Show when={current().pageSizeOptions}>
					{(options) => (
						<label class="data-table-page-size">
							{props.paginationLabels?.pageSize ?? 'Rows per page'}
							<select
								value={current().pageSize}
								onChange={(e) =>
									props.onPaginationChange?.({
										page: 1,
										pageSize: Number(e.currentTarget.value),
									})
								}
							>
								<For each={options()}>
									{(size) => (
										<option value={size} selected={size === current().pageSize}>
											{size}
										</option>
									)}
								</For>
							</select>
						</label>
					)}
				</Show>
				<span aria-live="polite">{rangeLabel(current())}</span>
				<button
					type="button"
					aria-label={props.paginationLabels?.previous ?? 'Previous page'}
					disabled={current().page <= 1}
					onClick={() => changePage(current().page - 1)}
				>
					<IconChevronLeft size={16} aria-hidden="true" />
				</button>
				<button
					type="button"
					aria-label={props.paginationLabels?.next ?? 'Next page'}
					disabled={current().page >= pageCount()}
					onClick={() => changePage(current().page + 1)}
				>
					<IconChevronRight size={16} aria-hidden="true" />
				</button>
			</nav>
		)
	}

	const showEmpty = (): boolean =>
		!loading() && (props.empty === undefined ? rows().length === 0 : read(props.empty))

	const showSkeleton = (): boolean =>
		loading() && sortedRows().length === 0 && props.loadingContent === undefined

	return (
		<div class={cx('data-table-wrap', props.class)}>
			<Show when={showCustomizer() || hasToolbar()}>
				<div class="data-table-toolbar">
					<Show when={hasToolbar()}>
						<div class="data-table-toolbar-start">{toolbar()}</div>
					</Show>
					<Show when={showCustomizer()}>{customizer()}</Show>
				</div>
			</Show>
			<div class="data-table-scroll">
				<table
					ref={tableRef}
					class="data-table"
					classList={{
						'data-table-resized': resized(),
						'data-table-sticky-header': props.stickyHeader,
						'data-table-sticky-actions': props.stickyActions,
						'data-table-column-lines': props.columnLines,
					}}
					aria-busy={loading()}
					style={resized() ? { width: `${tableWidth()}px` } : undefined}
				>
					{/* Fixed layout takes widths from the first row, which a header group row spans. */}
					<Show when={resized() && headerGroups().length > 0}>
						<colgroup>
							<For each={visibleColumns()}>
								{(column) => (
									<col style={columnStyle(column, widths()[column.key])} />
								)}
							</For>
							<Show when={props.rowActions}>
								<col style={actionsStyle()} />
							</Show>
							<col />
						</colgroup>
					</Show>
					<thead>
						<Show when={headerGroups().length > 0}>{headerGroupRow()}</Show>
						<tr>
							<For each={visibleColumns()}>{headerCell}</For>
							{headerTail(() => props.actionsLabel ?? 'Actions')}
						</tr>
					</thead>
					<Show when={props.groupBy}>
						<For each={groupKeys()}>{groupBody}</For>
					</Show>
					<tbody>
						<Show when={!props.groupBy}>
							<For each={sortedRows()}>{bodyRow}</For>
						</Show>
						<Show when={showSkeleton()}>
							<For
								each={Array.from({
									length: props.skeletonRows ?? DEFAULT_SKELETON_ROWS,
								})}
							>
								{skeletonRow}
							</For>
						</Show>
					</tbody>
					<Show when={hasFooter()}>
						<tfoot>{footerRow()}</tfoot>
					</Show>
				</table>
			</div>
			<Show when={loading()}>
				{props.loadingContent ?? (
					<p
						class="data-table-status"
						classList={{ 'data-table-visually-hidden': showSkeleton() }}
						role="status"
					>
						Loading…
					</p>
				)}
			</Show>
			<Show when={showEmpty()}>
				{props.emptyContent ?? <p class="data-table-status">No results.</p>}
			</Show>
			<Show when={pagination()}>{pager}</Show>
		</div>
	)
}
