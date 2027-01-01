import { IconFilter } from '@tabler/icons-solidjs'
import type { Accessor, JSX } from 'solid-js'
import {
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	on,
	Show,
	splitProps,
} from 'solid-js'
import { DataTable, type DataTableLayout, type DataTableProps } from './data-table'
import { FilterForm } from './filters/form'
import type { FilterLabels } from './filters/labels'
import {
	asText,
	type FilterTableFilter,
	type FilterTableSavedFilter,
	type FilterTableValues,
} from './filters/model'
import { FilterPills } from './filters/pills'
import { SavedFilterPicker } from './filters/saved'
import { FilterSearch } from './filters/search'
import { createFilters } from './filters/state'
import { cx, read, wrapIndex } from './utils'

export {
	FILTER_TABLE_DATE_PRESETS,
	FILTER_TABLE_EMPTY,
	type FilterTableDatePreset,
	type FilterTableFilter,
	type FilterTableFilterType,
	type FilterTableSavedFilter,
	type FilterTableValue,
	type FilterTableValues,
	parseFilterTableRange,
	parseFilterTableSelect,
	resolveFilterTableDate,
} from './filters/model'

/** Props handled by `FilterTable` itself rather than forwarded to `DataTable`. */
export interface FilterTableOwnProps<TRow> {
	filters: FilterTableFilter<TRow>[]
	/** Controlled applied filters; pair with `onFilterValuesChange`. */
	filterValues?: FilterTableValues | Accessor<FilterTableValues>
	defaultFilterValues?: FilterTableValues
	onFilterValuesChange?: (values: FilterTableValues) => void
	/**
	 * Persists the applied filters (not the quick search) in `localStorage` under
	 * this exact key, e.g. `'myapp:filters:customers'`. Restored on mount in place
	 * of `defaultFilterValues`; while `filterValues` is controlled, the restored
	 * values are emitted once through `onFilterValuesChange` during setup.
	 */
	filterStorageKey?: string
	/** Set `false` to skip restoring from `filterStorageKey` (e.g. for a deep link); changes are still saved. Defaults to `true`. */
	restoreFilters?: boolean
	/**
	 * Saved filters, listed in a picker beside the quick search, and in one in the
	 * filter form that loads them for editing or deletes them. Passing this (even
	 * `[]`) enables saving: the form's "Save" button names the filters in it, and
	 * "Save changes" updates the loaded saved filter. Saving and deleting (after a
	 * confirmation) emit the new list through `onSavedFiltersChange`; persisting it
	 * is up to you.
	 */
	savedFilters?: FilterTableSavedFilter[] | Accessor<FilterTableSavedFilter[]>
	/** Return `false`, or a promise resolving to it or rejecting, when persisting failed. */
	onSavedFiltersChange?: (savedFilters: FilterTableSavedFilter[]) => unknown
	/** Applied to stored values before they are compared, loaded, or applied. */
	normalizeSaved?: (values: FilterTableValues) => FilterTableValues
	/** Longest name the save form accepts, in UTF-16 code units. Unlimited by default. */
	savedFilterNameMaxLength?: number
	/** Called before the search is applied; return `true` if you handled the text. */
	onSearchCommit?: (text: string) => boolean | void
	/** Pass `rows` through unfiltered, e.g. when the server applies `filterValues`. */
	manualFiltering?: boolean
	/** Results badge count; defaults to `pagination.rowCount`, then the rows shown. */
	totalCount?: number | Accessor<number | undefined>
	/** Shows the quick search input above the table. Defaults to `true`. */
	quickSearch?: boolean
	/** Milliseconds to wait after typing before searching. Defaults to 300 with `manualFiltering`, else 0. */
	quickSearchDebounce?: number
	/**
	 * Key that focuses the quick search from anywhere on the page, unless typing
	 * in another field. Defaults to `/`; `false` disables the shortcut and its hint.
	 */
	quickSearchShortcut?: string | false
	/**
	 * Text of the shortcut hint shown while empty. Defaults to the key.
	 * @deprecated Use labels.
	 */
	quickSearchShortcutLabel?: string
	/** Text matched by the quick search; defaults to the row's column values. */
	getSearchText?: (row: TRow) => string
	/** Texts of the filter UI; the flat `*Label` props win over these. */
	labels?: FilterLabels
	/** @deprecated Use labels. */
	quickSearchLabel?: string
	/** @deprecated Use labels. */
	resultsLabel?: string
	/** @deprecated Use labels. */
	filtersLabel?: string
	/** @deprecated Use labels. */
	applyLabel?: string
	/** @deprecated Use labels. */
	resetLabel?: string
	/** @deprecated Use labels. */
	clearAllLabel?: string
	/** @deprecated Use labels. */
	anyLabel?: string
	/** @deprecated Use labels. */
	yesLabel?: string
	/** @deprecated Use labels. */
	noLabel?: string
	/** @deprecated Use labels. */
	fromLabel?: string
	/** @deprecated Use labels. */
	toLabel?: string
	/** @deprecated Use labels. */
	savedFiltersLabel?: string
	/** @deprecated Use labels. */
	saveLabel?: string
	/**
	 * Updates the loaded saved filter. Defaults to `Save changes`.
	 * @deprecated Use labels.
	 */
	saveChangesLabel?: string
	/**
	 * Replaces `saveLabel` while a saved filter is loaded. Defaults to `Save as new`.
	 * @deprecated Use labels.
	 */
	saveNewLabel?: string
	/**
	 * Marks a saved filter whose values were changed since. Defaults to `changed`.
	 * @deprecated Use labels.
	 */
	changedLabel?: string
	/** @deprecated Use labels. */
	saveNameLabel?: string
	/**
	 * Hint while the typed name is taken. Defaults to `Replaces the saved filter with this name.`
	 * @deprecated Use labels.
	 */
	replaceSavedFilterHint?: string
	/**
	 * Names the save form's saved layout picker. Defaults to `Layout`.
	 * @deprecated Use labels.
	 */
	saveLayoutChoiceLabel?: string
	/**
	 * The picker's entry for saving without a layout. Defaults to `No layout`.
	 * @deprecated Use labels.
	 */
	noLayoutLabel?: string
	/** @deprecated Use labels. */
	cancelLabel?: string
	/** @deprecated Use labels. */
	clearSavedFilterLabel?: string
	/**
	 * Prefix of the filter form's delete button name. Defaults to `Delete saved filter`.
	 * @deprecated Use labels.
	 */
	deleteSavedFilterLabel?: string
	/**
	 * Asked before deleting. Defaults to `Delete the saved filter “<name>”?`.
	 * @deprecated Use labels.
	 */
	deleteSavedFilterQuestion?: (name: string) => string
	/**
	 * Confirms deleting a saved filter. Defaults to `Delete`.
	 * @deprecated Use labels.
	 */
	deleteLabel?: string
	/**
	 * Prefix of a selected chip's remove button name in `select` filters. Defaults to `Remove`.
	 * @deprecated Use labels.
	 */
	removeLabel?: string
	/**
	 * `select` operator matching the picked values. Defaults to `is`.
	 * @deprecated Use labels.
	 */
	isLabel?: string
	/**
	 * `select` operator excluding the picked values. Defaults to `is not`.
	 * @deprecated Use labels.
	 */
	isNotLabel?: string
	/**
	 * Accessible name suffix of the operator and condition pickers. Defaults to `condition`.
	 * @deprecated Use labels.
	 */
	conditionLabel?: string
	/**
	 * Choice for rows without a value (`empty` filters). Defaults to `None`.
	 * @deprecated Use labels.
	 */
	noneLabel?: string
	/**
	 * The date presets picker's entry for a typed range. Defaults to `Custom range`.
	 * @deprecated Use labels.
	 */
	customLabel?: string
}

export interface FilterTableProps<TRow>
	extends Omit<DataTableProps<TRow>, 'toolbar'>, FilterTableOwnProps<TRow> {}

/** The deprecated flat prop of each label. */
const FLAT_LABELS = {
	quickSearch: 'quickSearchLabel',
	quickSearchShortcut: 'quickSearchShortcutLabel',
	results: 'resultsLabel',
	filters: 'filtersLabel',
	apply: 'applyLabel',
	reset: 'resetLabel',
	clearAll: 'clearAllLabel',
	any: 'anyLabel',
	yes: 'yesLabel',
	no: 'noLabel',
	from: 'fromLabel',
	to: 'toLabel',
	savedFilters: 'savedFiltersLabel',
	save: 'saveLabel',
	saveChanges: 'saveChangesLabel',
	saveNew: 'saveNewLabel',
	changed: 'changedLabel',
	saveName: 'saveNameLabel',
	noLayout: 'noLayoutLabel',
	cancel: 'cancelLabel',
	clearSavedFilter: 'clearSavedFilterLabel',
	deleteSavedFilter: 'deleteSavedFilterLabel',
	delete: 'deleteLabel',
	remove: 'removeLabel',
	is: 'isLabel',
	isNot: 'isNotLabel',
	condition: 'conditionLabel',
	none: 'noneLabel',
	custom: 'customLabel',
	saveLayoutChoice: 'saveLayoutChoiceLabel',
	replaceSavedFilterHint: 'replaceSavedFilterHint',
	deleteSavedFilterQuestion: 'deleteSavedFilterQuestion',
} as const satisfies Partial<Record<keyof FilterLabels, keyof FilterTableOwnProps<unknown>>>

const OWN_KEYS = [
	'filters',
	'filterValues',
	'defaultFilterValues',
	'onFilterValuesChange',
	'filterStorageKey',
	'restoreFilters',
	'savedFilters',
	'onSavedFiltersChange',
	'normalizeSaved',
	'savedFilterNameMaxLength',
	'onSearchCommit',
	'manualFiltering',
	'totalCount',
	'quickSearch',
	'quickSearchDebounce',
	'quickSearchShortcut',
	'quickSearchShortcutLabel',
	'getSearchText',
	'labels',
	'quickSearchLabel',
	'resultsLabel',
	'filtersLabel',
	'applyLabel',
	'resetLabel',
	'clearAllLabel',
	'anyLabel',
	'yesLabel',
	'noLabel',
	'fromLabel',
	'toLabel',
	'savedFiltersLabel',
	'saveLabel',
	'saveChangesLabel',
	'saveNewLabel',
	'changedLabel',
	'saveNameLabel',
	'replaceSavedFilterHint',
	'saveLayoutChoiceLabel',
	'noLayoutLabel',
	'cancelLabel',
	'clearSavedFilterLabel',
	'deleteSavedFilterLabel',
	'deleteSavedFilterQuestion',
	'deleteLabel',
	'removeLabel',
	'isLabel',
	'isNotLabel',
	'conditionLabel',
	'noneLabel',
	'customLabel',
] as const satisfies readonly (keyof FilterTableOwnProps<unknown>)[]

/** DataTable props that FilterTable handles itself instead of forwarding. */
const INTERCEPTED_KEYS = [
	'rows',
	'layout',
	'class',
] as const satisfies readonly (keyof DataTableProps<unknown>)[]

type MissingOwnKeys = Exclude<keyof FilterTableOwnProps<unknown>, (typeof OWN_KEYS)[number]>
// Fails to compile when a FilterTableOwnProps key is missing from OWN_KEYS.
const ownKeysComplete: [MissingOwnKeys] extends [never] ? true : never = true
void ownKeysComplete

/**
 * `DataTable` with filtering: a Results tab with a quick search and
 * removable pills for the applied filters, and a Filters tab with a grouped form
 * that is applied on submit.
 */
export function FilterTable<TRow>(props: FilterTableProps<TRow>): JSX.Element {
	const [local, tableProps] = splitProps(props, [...OWN_KEYS, ...INTERCEPTED_KEYS])

	const labels = createMemo(() => {
		const merged: Record<string, unknown> = { ...local.labels }
		for (const [key, prop] of Object.entries(FLAT_LABELS)) {
			if (local[prop] !== undefined) merged[key] = local[prop]
		}
		return merged as FilterLabels
	})

	const savedLayouts = () => read(tableProps.savedLayouts) ?? []
	// A fresh object per apply, so the same layout applies again after the user changed the columns.
	const [appliedLayout, setAppliedLayout] = createSignal<DataTableLayout | undefined>()

	function applySavedLayout(entry: FilterTableSavedFilter): void {
		const layout = savedLayouts().find((saved) => saved.name === entry.layout)
		if (layout) setAppliedLayout({ ...layout.layout })
	}

	function columnText(row: TRow): string {
		return tableProps.columns
			.map((column) =>
				asText(column.sortValue?.(row) ?? (row as Record<string, unknown>)[column.key]),
			)
			.join(' ')
	}

	const state = createFilters<TRow>({
		get filters() {
			return local.filters
		},
		get values() {
			return local.filterValues
		},
		get defaultValues() {
			return local.defaultFilterValues
		},
		onValuesChange: (values: FilterTableValues) => local.onFilterValuesChange?.(values),
		get storageKey() {
			return local.filterStorageKey
		},
		get restore() {
			return local.restoreFilters
		},
		get savedFilters() {
			return local.savedFilters
		},
		onSavedFiltersChange: (entries) => local.onSavedFiltersChange?.(entries),
		onSavedFilterApplied: applySavedLayout,
		get normalizeSaved() {
			return local.normalizeSaved
		},
		get savedFilterNameMaxLength() {
			return local.savedFilterNameMaxLength
		},
		get onSearchCommit() {
			return local.onSearchCommit
		},
		get manualFiltering() {
			return local.manualFiltering
		},
		get searchDebounce() {
			return local.quickSearchDebounce
		},
		get rows() {
			return local.rows
		},
		getSearchText: (row) => (local.getSearchText ? local.getSearchText(row) : columnText(row)),
		get labels() {
			return labels()
		},
	})

	createEffect(
		on(
			() => read(local.layout),
			(layout) => {
				if (layout) setAppliedLayout({ ...layout })
			},
		),
	)

	const id = createUniqueId()
	const tabs = ['results', 'filters'] as const
	type Tab = (typeof tabs)[number]
	const [tab, setTab] = createSignal<Tab>('results')
	const tabId = (name: Tab) => `${id}-tab-${name}`
	const panelId = (name: Tab) => `${id}-panel-${name}`

	function showTab(name: Tab): void {
		// Reopening the form resets the draft, so an open save form does not carry over.
		if (name !== tab()) state.saved.setNaming(false)
		setTab(name)
	}

	function returnToResults(): void {
		showTab('results')
		document.getElementById(tabId('results'))?.focus()
	}

	function selectTab(name: Tab): void {
		if (name === 'filters') {
			// A search applied later would reset the draft while it is edited.
			state.search.flush()
			state.resetDraft()
		}
		showTab(name)
	}

	function onTabKeyDown(event: KeyboardEvent): void {
		const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
		if (delta === 0) return
		event.preventDefault()
		const next = tabs[wrapIndex(tabs.indexOf(tab()) + delta, tabs.length)]
		selectTab(next)
		document.getElementById(tabId(next))?.focus()
	}

	let searchBox: HTMLInputElement | undefined
	// Set while a Tab from the quick search waits for server-filtered rows.
	let focusRowOnLoad = false

	/** Focuses the first focusable element in the rows; false without one. */
	function focusFirstRow(): boolean {
		const target = searchBox
			?.closest('.data-table-wrap')
			?.querySelector<HTMLElement>(`.data-table > tbody :is(${FOCUSABLE})`)
		target?.focus()
		return target !== undefined && target !== null
	}

	const tableLoading = () => read(tableProps.loading ?? false)

	createEffect(
		on(
			[state.filteredRows, tableLoading],
			() => {
				if (!focusRowOnLoad || tableLoading()) return
				focusRowOnLoad = false
				if (document.activeElement === searchBox) focusFirstRow()
			},
			{ defer: true },
		),
	)

	/**
	 * Tab from the quick search skips the toolbar and header controls to the
	 * first focusable element in the rows; without one, Tab moves on as usual.
	 * With `manualFiltering`, it waits for the rows of a search still loading.
	 */
	function tabToFirstRow(e: KeyboardEvent): void {
		const before = state.search.applied()
		state.search.flush()
		if (local.manualFiltering && (state.search.applied() !== before || tableLoading())) {
			e.preventDefault()
			focusRowOnLoad = true
			return
		}
		if (focusFirstRow()) e.preventDefault()
	}

	const toolbar = (
		<div class="filter-table-toolbar">
			<Show when={local.quickSearch !== false}>
				<FilterSearch
					state={state}
					shortcut={local.quickSearchShortcut}
					ref={(el) => {
						searchBox = el
					}}
					onInput={() => {
						focusRowOnLoad = false
					}}
					onTab={tabToFirstRow}
				/>
			</Show>
			<SavedFilterPicker state={state} />
			<FilterPills state={state} />
		</div>
	)

	function tabLabel(name: Tab): string {
		return name === 'results' ? state.labels.results : state.labels.filters
	}

	function tabCount(name: Tab): number {
		if (name !== 'results') return state.count()
		return (
			read(local.totalCount) ??
			read(tableProps.pagination)?.rowCount ??
			state.filteredRows().length
		)
	}

	function tabButton(name: Tab): JSX.Element {
		return (
			<button
				type="button"
				role="tab"
				id={tabId(name)}
				class="filter-table-tab"
				aria-selected={tab() === name}
				aria-controls={panelId(name)}
				tabIndex={tab() === name ? 0 : -1}
				onClick={() => selectTab(name)}
				onKeyDown={onTabKeyDown}
			>
				<Show when={name === 'filters'}>
					<IconFilter size={16} aria-hidden="true" />
				</Show>
				{tabLabel(name)}
				<Show when={name === 'results' || state.count() > 0}>
					<span class="filter-table-badge">{tabCount(name)}</span>
				</Show>
			</button>
		)
	}

	return (
		<div class={cx('filter-table', local.class)}>
			<div class="filter-table-tabs" role="tablist">
				<For each={tabs}>{tabButton}</For>
			</div>
			{/* Both panels stay mounted so the table keeps its sort and column state. */}
			<div
				id={panelId('results')}
				role="tabpanel"
				aria-labelledby={tabId('results')}
				hidden={tab() !== 'results'}
			>
				<DataTable
					{...tableProps}
					cancelLabel={labels().cancel}
					layout={appliedLayout}
					rows={state.filteredRows}
					toolbar={toolbar}
				/>
			</div>
			<div
				id={panelId('filters')}
				role="tabpanel"
				aria-labelledby={tabId('filters')}
				hidden={tab() !== 'filters'}
			>
				<FilterForm
					state={state}
					layouts={savedLayouts().map((layout) => layout.name)}
					onApply={returnToResults}
					onReset={returnToResults}
					// With the last saved filter the picker is gone too.
					onSavedFilterDeleted={() => document.getElementById(tabId('filters'))?.focus()}
				/>
			</div>
		</div>
	)
}

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
