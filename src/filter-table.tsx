import { IconDeviceFloppy, IconSearch, IconTrash, IconX } from '@tabler/icons-solidjs'
import type { Accessor, JSX } from 'solid-js'
import {
	createComputed,
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	on,
	onCleanup,
	onMount,
	Show,
	splitProps,
	untrack,
} from 'solid-js'
import { Combobox, type ComboboxOption, MultiCombobox } from './combobox'
import { DataTable, type DataTableLayout, type DataTableProps } from './data-table'
import { Modal } from './modal'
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

export type FilterTableFilterType = 'text' | 'select' | 'boolean' | 'number-range' | 'date-range'

/**
 * A filter's value: text for `text`/`boolean` (`'true'`/`'false'`), a list for
 * `select` (text with `multiple: false`), and `min..max` for ranges, with either bound left empty (`10..`, `..20`).
 * Date bounds are `YYYY-MM-DD`, `today`, or an offset from today (`-7d`, `+2w`,
 * `-3m`, `+1y`). Read ranges with `parseFilterTableRange` and resolve date bounds
 * with `resolveFilterTableDate`. `select` values prefixed with `!` exclude
 * (`parseFilterTableSelect`). `FILTER_TABLE_EMPTY` matches rows without a value,
 * `!` + `FILTER_TABLE_EMPTY` rows with one.
 */
export type FilterTableValue = string | string[]

/**
 * Applied filters by filter key, plus the quick search under `q`. Inactive
 * filters are omitted, so the record maps directly onto URL query params.
 */
export type FilterTableValues = Record<string, FilterTableValue>

/** A named set of filter values the user saved for reuse. */
export interface FilterTableSavedFilter {
	name: string
	values: FilterTableValues
	/**
	 * Name of a saved layout (`savedLayouts`) applied together with the filter.
	 * A name that matches no saved layout is ignored.
	 */
	layout?: string
}

export interface FilterTableFilter<TRow> {
	key: string
	label: string
	type: FilterTableFilterType
	/** Fieldset heading in the filter form; ungrouped filters come first. */
	group?: string
	/** Value matched against; defaults to `row[key]`. May return an array for `select`. */
	getValue?: (row: TRow) => unknown
	/** Replaces the built-in matching for this filter. */
	match?: (row: TRow, value: FilterTableValue) => boolean
	/** Choices of a `select` filter; derived from the row values when omitted. */
	options?: ComboboxOption[]
	placeholder?: string
	/** Formats an absolute range bound in the filter pills; defaults to the raw value. */
	formatValue?: (value: string) => string
	/** `select` only: set `false` to hide the form's "is"/"is not" picker. */
	exclude?: boolean
	/**
	 * `select` only: set `false` to allow a single choice. Its value is a string, and
	 * the form has no "is"/"is not" picker.
	 */
	multiple?: boolean
	/** `text` only: the on-screen keyboard to show, e.g. `'decimal'`. */
	inputMode?: JSX.HTMLAttributes<HTMLInputElement>['inputmode']
	/**
	 * Checks the form before it is applied or saved. Return an error to show below
	 * the field, which blocks both. `value` is `undefined` while the filter is
	 * inactive; `values` are all values of the form, to check filters together.
	 */
	validate?: (
		value: FilterTableValue | undefined,
		values: FilterTableValues,
	) => string | undefined
	/**
	 * `select`/`boolean`: adds a "None" choice matching rows without a value
	 * (`null`, `undefined`, blank text, or an empty array). With "is not", a
	 * `select` matches rows that have one.
	 */
	empty?: boolean
	/**
	 * `date-range` only: quick picks in the form, e.g. `{ label: 'Last 7 days',
	 * value: '-6d..today' }`. Defaults to `FILTER_TABLE_DATE_PRESETS`; `[]` hides them.
	 */
	presets?: FilterTableDatePreset[]
}

/** A named `date-range` value, usually relative so it stays current in saved filters. */
export interface FilterTableDatePreset {
	label: string
	value: string
}

/** Default `date-range` presets. Pass your own `presets` to translate them. */
export const FILTER_TABLE_DATE_PRESETS: FilterTableDatePreset[] = [
	{ label: 'Today', value: 'today..today' },
	{ label: 'Last 7 days', value: '-6d..today' },
	{ label: 'Last 30 days', value: '-29d..today' },
	{ label: 'Last 12 months', value: '-1y..today' },
]

/** Filter value matching rows without a value; prefix with `!` for rows with one. */
export const FILTER_TABLE_EMPTY = '__empty__'
const EXCLUDE_PREFIX = '!'
const NOT_EMPTY = `${EXCLUDE_PREFIX}${FILTER_TABLE_EMPTY}`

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
	onSavedFiltersChange?: (savedFilters: FilterTableSavedFilter[]) => void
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
	/** Text of the shortcut hint shown while empty. Defaults to the key. */
	quickSearchShortcutLabel?: string
	/** Text matched by the quick search; defaults to the row's column values. */
	getSearchText?: (row: TRow) => string
	quickSearchLabel?: string
	resultsLabel?: string
	filtersLabel?: string
	applyLabel?: string
	resetLabel?: string
	clearAllLabel?: string
	anyLabel?: string
	yesLabel?: string
	noLabel?: string
	fromLabel?: string
	toLabel?: string
	savedFiltersLabel?: string
	saveLabel?: string
	/** Updates the loaded saved filter. Defaults to `Save changes`. */
	saveChangesLabel?: string
	/** Replaces `saveLabel` while a saved filter is loaded. Defaults to `Save as new`. */
	saveNewLabel?: string
	/** Marks a saved filter whose values were changed since. Defaults to `changed`. */
	changedLabel?: string
	saveNameLabel?: string
	/** Hint while the typed name is taken. Defaults to `Replaces the saved filter with this name.` */
	replaceSavedFilterHint?: string
	/** Names the save form's saved layout picker. Defaults to `Layout`. */
	saveLayoutChoiceLabel?: string
	/** The picker's entry for saving without a layout. Defaults to `No layout`. */
	noLayoutLabel?: string
	cancelLabel?: string
	clearSavedFilterLabel?: string
	/** Prefix of the filter form's delete button name. Defaults to `Delete saved filter`. */
	deleteSavedFilterLabel?: string
	/** Asked before deleting. Defaults to `Delete the saved filter “<name>”?`. */
	deleteSavedFilterQuestion?: (name: string) => string
	/** Confirms deleting a saved filter. Defaults to `Delete`. */
	deleteLabel?: string
	/** Prefix of a selected chip's remove button name in `select` filters. Defaults to `Remove`. */
	removeLabel?: string
	/** `select` operator matching the picked values. Defaults to `is`. */
	isLabel?: string
	/** `select` operator excluding the picked values. Defaults to `is not`. */
	isNotLabel?: string
	/** Accessible name suffix of the operator and condition pickers. Defaults to `condition`. */
	conditionLabel?: string
	/** Choice for rows without a value (`empty` filters). Defaults to `None`. */
	noneLabel?: string
	/** The date presets picker's entry for a typed range. Defaults to `Custom range`. */
	customLabel?: string
}

export interface FilterTableProps<TRow>
	extends Omit<DataTableProps<TRow>, 'toolbar'>, FilterTableOwnProps<TRow> {}

/** Reserved: no filter may use this key. */
const QUICK_SEARCH_KEY = 'q'
const DEFAULT_MANUAL_DEBOUNCE = 300
const RANGE_SEPARATOR = '..'
const collator = new Intl.Collator(undefined, { numeric: true })

/** The quick search's words, lowercased; a row must contain every one of them. */
function searchWords(text: string): string[] {
	return text
		.toLowerCase()
		.split(/\s+/)
		.filter((word) => word !== '')
}

/** Splits a `min..max` filter value; an open bound is `''`. */
export function parseFilterTableRange(value: string): { min: string; max: string } {
	const [min = '', max = ''] = value.split(RANGE_SEPARATOR)
	return { min, max }
}

/** Splits `select` values into included and excluded (`!`-prefixed, prefix removed) ones. */
export function parseFilterTableSelect(values: readonly string[]): {
	include: string[]
	exclude: string[]
} {
	const include: string[] = []
	const exclude: string[] = []
	for (const value of values) {
		if (value.startsWith(EXCLUDE_PREFIX)) exclude.push(value.slice(EXCLUDE_PREFIX.length))
		else include.push(value)
	}
	return { include, exclude }
}

const RELATIVE_DATE = /^([+-])(\d+)([dwmy])$/

/**
 * The `YYYY-MM-DD` day a date bound stands for: `today` and offsets (`-7d`,
 * `+2w`, `-3m`, `+1y`) count from the local day of `now`. Other bounds are
 * returned unchanged, `''` included.
 */
export function resolveFilterTableDate(bound: string, now: Date = new Date()): string {
	if (bound === 'today') return toDay(now) ?? bound
	const relative = RELATIVE_DATE.exec(bound)
	if (!relative) return bound
	const [, sign, count, unit] = relative
	const amount = Number(count) * (sign === '-' ? -1 : 1)
	const date = new Date(now.getFullYear(), now.getMonth(), now.getDate())
	if (unit === 'd' || unit === 'w') {
		date.setDate(date.getDate() + amount * (unit === 'w' ? 7 : 1))
	} else {
		const day = date.getDate()
		date.setDate(1)
		date.setMonth(date.getMonth() + amount * (unit === 'y' ? 12 : 1))
		// Clamp to the month's last day, so Mar 31 - 1m is Feb 28, not Mar 3.
		const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
		date.setDate(Math.min(day, lastDay))
	}
	return toDay(date) ?? bound
}

function isRelativeDate(bound: string): boolean {
	return bound === 'today' || RELATIVE_DATE.test(bound)
}

function isBlank(value: unknown): boolean {
	if (value == null) return true
	if (typeof value === 'string') return value.trim() === ''
	return Array.isArray(value) && value.length === 0
}

function formatRange(min: string, max: string): string {
	return min === '' && max === '' ? '' : `${min}${RANGE_SEPARATOR}${max}`
}

function isActive(value: FilterTableValue | undefined): value is FilterTableValue {
	return Array.isArray(value) ? value.length > 0 : (value ?? '').trim() !== ''
}

/** The filter values in parsed JSON, skipping entries of the wrong type. */
function parseFilterValues(parsed: unknown): FilterTableValues | undefined {
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
	const values: FilterTableValues = {}
	for (const [name, value] of Object.entries(parsed)) {
		if (typeof value === 'string' || isStringArray(value)) values[name] = value
	}
	return values
}

/** `values` without the quick search and keys that are not in `keys`. */
function pickFilters(values: FilterTableValues, keys: readonly string[]): FilterTableValues {
	const next: FilterTableValues = {}
	for (const key of keys) {
		const value = values[key]
		if (value !== undefined) next[key] = value
	}
	return next
}

/** The `stored` filters still in `keys`, keeping the quick search of `current`. */
function restoreFilters(
	stored: FilterTableValues,
	current: FilterTableValues,
	keys: readonly string[],
): FilterTableValues {
	const search = current[QUICK_SEARCH_KEY]
	const restored = normalize(pickFilters(stored, keys))
	return search === undefined ? restored : { ...restored, [QUICK_SEARCH_KEY]: search }
}

/** Drops inactive entries and trims text so equal filters compare equal. */
function normalize(values: FilterTableValues): FilterTableValues {
	const next: FilterTableValues = {}
	for (const [key, value] of Object.entries(values)) {
		if (isActive(value)) next[key] = Array.isArray(value) ? value : value.trim()
	}
	return next
}

function sameValues(a: FilterTableValues, b: FilterTableValues): boolean {
	const keys = Object.keys(a)
	return (
		keys.length === Object.keys(b).length &&
		keys.every((key) => {
			const x = a[key]
			const y = b[key]
			if (Array.isArray(x) && Array.isArray(y)) {
				const left = new Set(x)
				const right = new Set(y)
				return left.size === right.size && [...left].every((value) => right.has(value))
			}
			return x === y
		})
	)
}

function asText(value: unknown): string {
	return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
		? String(value)
		: ''
}

/** The local `YYYY-MM-DD` day of a date value, which sorts as text. */
function toDay(value: unknown): string | undefined {
	if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
	if (!(value instanceof Date || typeof value === 'string' || typeof value === 'number')) {
		return undefined
	}
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return undefined
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${date.getFullYear()}-${month}-${day}`
}

function inNumberRange(value: unknown, min: string, max: string): boolean {
	if (value == null || value === '') return false
	const number = Number(value)
	if (Number.isNaN(number)) return false
	return (min === '' || number >= Number(min)) && (max === '' || number <= Number(max))
}

function inDateRange(value: unknown, min: string, max: string): boolean {
	const day = toDay(value)
	if (day === undefined) return false
	const from = resolveFilterTableDate(min)
	const to = resolveFilterTableDate(max)
	return (from === '' || day >= from) && (to === '' || day <= to)
}

function matchesSelect(actual: unknown, value: FilterTableValue): boolean {
	const { include, exclude } = parseFilterTableSelect(Array.isArray(value) ? value : [value])
	const candidates = (Array.isArray(actual) ? actual : [actual])
		.map(asText)
		.filter((text) => text !== '')
	const hit = (wanted: string[]) =>
		wanted.some((v) =>
			v === FILTER_TABLE_EMPTY ? candidates.length === 0 : candidates.includes(v),
		)
	return (include.length === 0 || hit(include)) && !hit(exclude)
}

const OWN_KEYS = [
	'filters',
	'filterValues',
	'defaultFilterValues',
	'onFilterValuesChange',
	'filterStorageKey',
	'restoreFilters',
	'savedFilters',
	'onSavedFiltersChange',
	'manualFiltering',
	'totalCount',
	'quickSearch',
	'quickSearchDebounce',
	'quickSearchShortcut',
	'quickSearchShortcutLabel',
	'getSearchText',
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
	const rows = createMemo(() => read(local.rows))
	const anyLabel = () => local.anyLabel ?? 'Any'
	const yesLabel = () => local.yesLabel ?? 'Yes'
	const noLabel = () => local.noLabel ?? 'No'
	const saveLabel = () => local.saveLabel ?? 'Save'
	const quickSearchLabel = () => local.quickSearchLabel ?? 'Quick search'
	const savedFiltersLabel = () => local.savedFiltersLabel ?? 'Saved filters'
	const changedLabel = () => local.changedLabel ?? 'changed'
	const deleteSavedFilterLabel = () => local.deleteSavedFilterLabel ?? 'Delete saved filter'
	const saveNameLabel = () => local.saveNameLabel ?? 'Filter name'
	const noneLabel = () => local.noneLabel ?? 'None'
	const conditionName = (filter: FilterTableFilter<TRow>) =>
		`${filter.label} ${local.conditionLabel ?? 'condition'}`
	// Read once: the key names a table, it is not expected to change.
	const storageKey = untrack(() => local.filterStorageKey)
	const filterKeys = () => local.filters.map((filter) => filter.key)
	if (untrack(filterKeys).includes(QUICK_SEARCH_KEY))
		throw new Error(
			`FilterTable: filter key "${QUICK_SEARCH_KEY}" is reserved for the quick search`,
		)
	const stored = untrack(() =>
		local.restoreFilters === false ? undefined : loadJson(storageKey, parseFilterValues),
	)
	const [internalValues, setInternalValues] = createSignal<FilterTableValues>(
		untrack(() => {
			const defaults = normalize(local.defaultFilterValues ?? {})
			return stored === undefined ? defaults : restoreFilters(stored, defaults, filterKeys())
		}),
	)
	const values = createMemo(() =>
		local.filterValues !== undefined ? normalize(read(local.filterValues)) : internalValues(),
	)
	// Controlled: hand the restored filters to the owner before its first render
	// settles, so a server-filtered list fetches once.
	untrack(() => {
		if (stored === undefined || local.filterValues === undefined) return
		const current = values()
		const next = restoreFilters(stored, current, filterKeys())
		if (!sameValues(next, current)) local.onFilterValuesChange?.(next)
	})

	function setValues(next: FilterTableValues): void {
		// A change made while a search is pending must not drop the typed text.
		const pending = searchTimer !== undefined
		cancelSearch()
		const normalized = normalize(
			pending ? { ...next, [QUICK_SEARCH_KEY]: searchInput() } : next,
		)
		if (local.filterValues === undefined) setInternalValues(normalized)
		saveJson(storageKey, pickFilters(normalized, filterKeys()))
		local.onFilterValuesChange?.(normalized)
	}

	function setValue(key: string, value: FilterTableValue): void {
		setValues({ ...values(), [key]: value })
	}

	const quickSearch = () => asText(values()[QUICK_SEARCH_KEY])
	// The input's text, which runs ahead of the applied search while debouncing.
	const [searchInput, setSearchInput] = createSignal(quickSearch())
	let searchTimer: ReturnType<typeof setTimeout> | undefined
	// Set while a Tab from the quick search waits for server-filtered rows.
	let focusRowOnLoad = false

	function cancelSearch(): void {
		clearTimeout(searchTimer)
		searchTimer = undefined
	}
	onCleanup(cancelSearch)

	function commitSearch(): void {
		if (searchInput().trim() !== quickSearch()) setValue(QUICK_SEARCH_KEY, searchInput())
	}

	function flushSearch(): void {
		if (searchTimer === undefined) return
		cancelSearch()
		commitSearch()
	}

	function onSearchInput(text: string): void {
		focusRowOnLoad = false
		setSearchInput(text)
		cancelSearch()
		const delay =
			local.quickSearchDebounce ?? (local.manualFiltering ? DEFAULT_MANUAL_DEBOUNCE : 0)
		if (delay <= 0) {
			commitSearch()
			return
		}
		searchTimer = setTimeout(() => {
			searchTimer = undefined
			commitSearch()
		}, delay)
	}

	createEffect(
		on(quickSearch, (applied) => {
			if (searchTimer === undefined && applied !== searchInput().trim())
				setSearchInput(applied)
		}),
	)

	const appliedFilters = createMemo(() => local.filters.filter((f) => isActive(values()[f.key])))

	function filterValue(row: TRow, filter: FilterTableFilter<TRow>): unknown {
		return filter.getValue ? filter.getValue(row) : (row as Record<string, unknown>)[filter.key]
	}

	function matches(row: TRow, filter: FilterTableFilter<TRow>, value: FilterTableValue): boolean {
		if (filter.match) return filter.match(row, value)
		const actual = filterValue(row, filter)
		if (filter.type === 'select') return matchesSelect(actual, value)
		if (value === FILTER_TABLE_EMPTY) return isBlank(actual)
		if (value === NOT_EMPTY) return !isBlank(actual)
		if (filter.type === 'boolean') return Boolean(actual) === (value === 'true')
		if (filter.type === 'number-range' || filter.type === 'date-range') {
			const { min, max } = parseFilterTableRange(asText(value))
			const inRange = filter.type === 'date-range' ? inDateRange : inNumberRange
			return inRange(actual, min, max)
		}
		return asText(actual).toLowerCase().includes(asText(value).toLowerCase())
	}

	function searchText(row: TRow): string {
		if (local.getSearchText) return local.getSearchText(row)
		return tableProps.columns
			.map((column) =>
				asText(column.sortValue?.(row) ?? (row as Record<string, unknown>)[column.key]),
			)
			.join(' ')
	}

	// A plain memo rather than a TanStack row model, so signals read in `match` and
	// `getSearchText` re-filter.
	const filteredRows = createMemo(() => {
		if (local.manualFiltering) return rows()
		const filters = appliedFilters()
		const words = searchWords(quickSearch())
		return rows().filter((row) => {
			if (!filters.every((filter) => matches(row, filter, values()[filter.key]))) return false
			if (words.length === 0) return true
			const text = searchText(row).toLowerCase()
			return words.every((word) => text.includes(word))
		})
	})

	/** Sorted row values by `select` filter. Manually filtered rows are only a subset, so these accumulate. */
	const derivedOptions = createMemo((previous: Map<string, string[]>) => {
		const next = new Map<string, string[]>()
		for (const filter of local.filters) {
			if (filter.type !== 'select' || filter.options) continue
			const seen = new Set(local.manualFiltering ? previous.get(filter.key) : undefined)
			for (const row of rows()) {
				const value = filterValue(row, filter)
				for (const item of Array.isArray(value) ? value : [value]) {
					const text = asText(item)
					if (text !== '') seen.add(text)
				}
			}
			next.set(filter.key, [...seen].sort(collator.compare))
		}
		return next
	}, new Map())

	function options(filter: FilterTableFilter<TRow>): ComboboxOption[] {
		const choices =
			filter.options ??
			(derivedOptions().get(filter.key) ?? []).map((value) => ({ value, label: value }))
		return filter.empty
			? [{ value: FILTER_TABLE_EMPTY, label: noneLabel() }, ...choices]
			: choices
	}

	const presets = (filter: FilterTableFilter<TRow>) =>
		filter.type === 'date-range' ? (filter.presets ?? FILTER_TABLE_DATE_PRESETS) : []

	function rangeLabel(filter: FilterTableFilter<TRow>, value: string): string {
		const preset = presets(filter).find((p) => p.value === value)
		if (preset) return preset.label
		// Relative bounds read as typed; `formatValue` expects a `YYYY-MM-DD` day.
		const format = (bound: string) =>
			isRelativeDate(bound) || !filter.formatValue ? bound : filter.formatValue(bound)
		const { min, max } = parseFilterTableRange(value)
		if (max === '') return `≥ ${format(min)}`
		if (min === '') return `≤ ${format(max)}`
		return `${format(min)} – ${format(max)}`
	}

	function optionLabel(filter: FilterTableFilter<TRow>, value: string): string {
		if (value === FILTER_TABLE_EMPTY) return noneLabel()
		if (value === NOT_EMPTY) return `≠ ${noneLabel()}`
		if (filter.type === 'select' && value.startsWith(EXCLUDE_PREFIX)) {
			return `≠ ${optionLabel(filter, value.slice(EXCLUDE_PREFIX.length))}`
		}
		if (filter.type === 'boolean') {
			return value === 'true' ? yesLabel() : noLabel()
		}
		if (filter.type === 'number-range' || filter.type === 'date-range') {
			return rangeLabel(filter, value)
		}
		if (filter.type !== 'select') return value
		return options(filter).find((option) => String(option.value) === value)?.label ?? value
	}

	/** One pill per selected `select` value, one per other filter. */
	const pills = createMemo(() =>
		appliedFilters().flatMap((filter) => {
			const value = values()[filter.key]
			const items = Array.isArray(value) ? value : [value]
			return items.map((item) => ({
				filter,
				item,
				text: `${filter.label}: ${optionLabel(filter, item)}`,
			}))
		}),
	)

	function removePill(filter: FilterTableFilter<TRow>, item: string): void {
		const value = values()[filter.key]
		setValue(filter.key, Array.isArray(value) ? value.filter((v) => v !== item) : '')
	}

	/** Clears the filters, and the quick search if it came with the saved filter. */
	function clearFilters(): void {
		const withSearch = asText(origin()?.values[QUICK_SEARCH_KEY]).trim() !== ''
		setPicked('')
		if (withSearch) {
			cancelSearch()
			setSearchInput('')
		}
		setValues(withSearch ? {} : { [QUICK_SEARCH_KEY]: quickSearch() })
	}

	/** Name of the saved filter applied last; kept while its values are changed. */
	const [picked, setPicked] = createSignal('')
	/** Saved filters; `current` is the one equal to the applied values. */
	const saved = createSavedEntries<FilterTableSavedFilter>({
		entries: () => (local.savedFilters !== undefined ? read(local.savedFilters) : undefined),
		matches: (entry) => sameValues(normalize(entry.values), values()),
		preferred: picked,
		onChange: (entries) => local.onSavedFiltersChange?.(entries),
	})
	/** The saved filter the applied values started from, the picker's selection. */
	const origin = () =>
		saved.current() ?? (appliedFilters().length > 0 ? saved.find(picked()) : undefined)
	createComputed(
		on([values, saved.current], ([, current]) => {
			if (current) setPicked(current.name)
			else if (appliedFilters().length === 0) setPicked('')
		}),
	)

	/** Picker entries; the one called `changed` is marked as such. */
	const savedOptions = (changed: string | undefined): ComboboxOption[] =>
		(saved.entries() ?? []).map(({ name }) => ({
			value: name,
			label: name,
			detail: name === changed ? changedLabel() : undefined,
		}))

	const savedLayouts = () => read(tableProps.savedLayouts) ?? []
	const findLayout = (name: string | undefined) =>
		name === undefined ? undefined : savedLayouts().find((layout) => layout.name === name)
	// A fresh object per apply, so the same layout applies again after the user changed the columns.
	const [appliedLayout, setAppliedLayout] = createSignal<DataTableLayout | undefined>()
	createEffect(
		on(
			() => read(local.layout),
			(layout) => {
				if (layout) setAppliedLayout({ ...layout })
			},
		),
	)

	function applySaved(name: string): void {
		const entry = saved.find(name)
		if (!entry) return
		setPicked(name)
		cancelSearch()
		setSearchInput(asText(entry.values[QUICK_SEARCH_KEY]))
		setValues(entry.values)
		const layout = findLayout(entry.layout)
		if (layout) setAppliedLayout({ ...layout.layout })
	}

	// The save form's layout choice; `''` saves without one.
	const [saveLayoutName, setSaveLayoutName] = createSignal('')

	function startSaving(): void {
		if (!checkDraft()) return
		saved.startNaming('')
		setSaveLayoutName(findLayout(editedEntry()?.layout)?.name ?? '')
	}

	/** Stores the form's values in the loaded saved filter, keeping its layout. */
	function saveChanges(): void {
		const entry = editedEntry()
		if (!entry || !checkDraft()) return
		saved.setNaming(false)
		saved.put({ ...entry, values: normalize(draft()) })
		// The pressed button is gone.
		saveButton?.focus()
	}

	function save(event: SubmitEvent): void {
		event.preventDefault()
		if (!checkDraft()) return
		const layout = findLayout(saveLayoutName() || undefined)?.name
		const savedValues = normalize(draft())
		const create = (name: string): FilterTableSavedFilter =>
			layout === undefined
				? { name, values: savedValues }
				: { name, values: savedValues, layout }
		if (!saved.save(create)) return
		setEditedName(saved.name().trim())
		saved.setNaming(false)
	}

	// The form edits a draft that is applied on submit.
	const [draft, setDraft] = createSignal<FilterTableValues>(values())
	// The saved filter loaded into the draft; it stays selected while the draft is edited.
	const [editedName, setEditedName] = createSignal('')
	const editedEntry = () => saved.find(editedName())
	const draftChanged = createMemo(() => {
		const entry = editedEntry()
		return entry !== undefined && !sameValues(normalize(entry.values), normalize(draft()))
	})
	let saveButton: HTMLButtonElement | undefined
	const draftHasFilters = () => local.filters.some((filter) => isActive(draft()[filter.key]))

	// Errors show from the first attempt to use the draft and then follow its edits.
	const [checked, setChecked] = createSignal(false)
	const errors = createMemo(() => {
		const found = new Map<string, string>()
		if (!checked()) return found
		const current = normalize(draft())
		for (const filter of local.filters) {
			const error = filter.validate?.(current[filter.key], current)
			if (error) found.set(filter.key, error)
		}
		return found
	})

	/** Whether the draft is valid; otherwise shows its errors and focuses the first. */
	function checkDraft(): boolean {
		setChecked(true)
		const first = groups()
			.flatMap((group) => group.filters)
			.find((filter) => errors().has(filter.key))
		if (!first) return true
		document.getElementById(fieldId(first.key))?.focus()
		return false
	}

	function resetDraft(): void {
		setChecked(false)
		setDraft(values())
		setEditedName(origin()?.name ?? '')
	}
	createEffect(on(values, resetDraft))

	/** Loads a saved filter into the form without applying it. */
	function editSaved(name: string): void {
		const entry = saved.find(name)
		if (!entry) return
		// An open save form is prefilled for the previous entry.
		saved.setNaming(false)
		setChecked(false)
		setDraft(normalize(entry.values))
		setEditedName(name)
	}

	/** Name of the saved filter to delete, once confirmed. */
	const [deleting, setDeleting] = createSignal<string>()

	/** Deletes the loaded saved filter; its values stay in the form. */
	function deleteSaved(): void {
		const name = deleting()
		if (name === undefined) return
		setDeleting(undefined)
		saved.setNaming(false)
		setEditedName('')
		saved.remove(name)
		// The delete button is gone, with the last saved filter the picker too.
		document.getElementById(tabId('filters'))?.focus()
	}

	function draftValue(key: string): FilterTableValue | undefined {
		return draft()[key]
	}

	function setDraftValue(key: string, value: FilterTableValue): void {
		setDraft((current) => ({ ...current, [key]: value }))
	}

	const groups = createMemo(() => {
		const byGroup = new Map<string | undefined, FilterTableFilter<TRow>[]>([[undefined, []]])
		for (const filter of local.filters) {
			let members = byGroup.get(filter.group)
			if (!members) {
				members = []
				byGroup.set(filter.group, members)
			}
			members.push(filter)
		}
		return [...byGroup.entries()]
			.filter(([, filters]) => filters.length > 0)
			.map(([name, filters]) => ({ name, filters }))
	})

	const id = createUniqueId()
	const tabs = ['results', 'filters'] as const
	type Tab = (typeof tabs)[number]
	const [tab, setTab] = createSignal<Tab>('results')
	const tabId = (name: Tab) => `${id}-tab-${name}`
	const panelId = (name: Tab) => `${id}-panel-${name}`
	const fieldId = (key: string) => `${id}-filter-${key}`
	const errorId = (key: string) => `${fieldId(key)}-error`
	const isInvalid = (key: string) => errors().has(key)
	const describedBy = (key: string) => (isInvalid(key) ? errorId(key) : undefined)

	function showTab(name: Tab): void {
		// Reopening the form resets the draft, so an open save form does not carry over.
		if (name !== tab()) saved.setNaming(false)
		setTab(name)
	}

	function selectTab(name: Tab): void {
		if (name === 'filters') {
			// A search applied later would reset the draft while it is edited.
			flushSearch()
			resetDraft()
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

	function apply(event: SubmitEvent): void {
		event.preventDefault()
		if (!checkDraft()) return
		const next = normalize(draft())
		const entry = editedEntry()
		// An unedited saved filter applies as from the picker, with its layout.
		if (entry && !draftChanged() && entry.name !== saved.current()?.name) {
			applySaved(entry.name)
		} else {
			setPicked(entry?.name ?? '')
			setValues(next)
		}
		showTab('results')
	}

	function reset(): void {
		clearFilters()
		showTab('results')
	}

	function singleField(filter: FilterTableFilter<TRow>): JSX.Element {
		const selected = () => {
			const value = draftValue(filter.key)
			return asText(Array.isArray(value) ? value[0] : value)
		}
		return (
			<Combobox
				id={fieldId(filter.key)}
				value={selected()}
				onChange={(value) => setDraftValue(filter.key, value)}
				emptyLabel={anyLabel()}
				placeholder={filter.placeholder ?? ''}
				options={options(filter)}
				invalid={isInvalid(filter.key)}
				describedBy={describedBy(filter.key)}
			/>
		)
	}

	function multiField(filter: FilterTableFilter<TRow>): JSX.Element {
		const selected = () => {
			const value = draftValue(filter.key)
			return Array.isArray(value) ? value : []
		}
		// Kept while nothing is picked; once values are, their `!` prefix is the mode.
		const [excludeMode, setExcludeMode] = createSignal(false)
		const excluding = () =>
			selected().length > 0
				? selected().some((value) => value.startsWith(EXCLUDE_PREFIX))
				: excludeMode()
		const plain = (value: string) =>
			value.startsWith(EXCLUDE_PREFIX) ? value.slice(EXCLUDE_PREFIX.length) : value
		const store = (values: string[], exclude: boolean) =>
			setDraftValue(
				filter.key,
				values.map((value) =>
					exclude ? `${EXCLUDE_PREFIX}${plain(value)}` : plain(value),
				),
			)
		const combobox = (
			<MultiCombobox
				id={fieldId(filter.key)}
				values={selected().map(plain)}
				onChange={(values) => store(values, excluding())}
				options={options(filter)}
				placeholder={filter.placeholder}
				invalid={isInvalid(filter.key)}
				describedBy={describedBy(filter.key)}
				removeLabel={(label) => `${local.removeLabel ?? 'Remove'} ${label}`}
			/>
		)
		if (filter.exclude === false) return combobox
		return (
			<div class="filter-table-condition">
				<div class="filter-table-operator">
					<Combobox
						value={excluding() ? 'not' : 'is'}
						onChange={(operator) => {
							setExcludeMode(operator === 'not')
							store(selected(), operator === 'not')
						}}
						options={[
							{ value: 'is', label: local.isLabel ?? 'is' },
							{ value: 'not', label: local.isNotLabel ?? 'is not' },
						]}
						ariaLabel={conditionName(filter)}
					/>
				</div>
				{combobox}
			</div>
		)
	}

	/** A `date-range` field with its presets picker in front, when it has presets. */
	function presetField(filter: FilterTableFilter<TRow>, inputs: JSX.Element): JSX.Element {
		const choices = presets(filter).map((p) => ({ value: p.value, label: p.label }))
		if (choices.length === 0) return inputs
		const preset = () => {
			const value = asText(draftValue(filter.key))
			return choices.some((choice) => choice.value === value) ? value : ''
		}
		function choose(value: string): void {
			if (value !== '') {
				setDraftValue(filter.key, value)
				return
			}
			// Leaving a preset keeps its days, now absolute, to edit.
			const { min, max } = parseFilterTableRange(asText(draftValue(filter.key)))
			setDraftValue(
				filter.key,
				formatRange(resolveFilterTableDate(min), resolveFilterTableDate(max)),
			)
		}
		return (
			<div class="filter-table-condition">
				<div class="filter-table-condition-picker">
					<Combobox
						value={preset()}
						onChange={choose}
						emptyLabel={local.customLabel ?? 'Custom range'}
						options={choices}
						ariaLabel={conditionName(filter)}
					/>
				</div>
				{inputs}
			</div>
		)
	}

	function rangeField(filter: FilterTableFilter<TRow>): JSX.Element {
		const isDate = filter.type === 'date-range'
		const type = isDate ? 'date' : 'number'
		const range = () => parseFilterTableRange(asText(draftValue(filter.key)))
		// Memos: rewriting a number input's value would wipe a partial entry like `-`.
		const min = createMemo(() => range().min)
		const max = createMemo(() => range().max)
		// Date inputs show relative bounds as the days they stand for.
		const shown = (bound: string) => (isDate ? resolveFilterTableDate(bound) : bound)
		const fromLabel = () => local.fromLabel ?? 'From'
		const toLabel = () => local.toLabel ?? 'To'
		const inputs = (
			<div class="filter-table-range">
				<input
					id={fieldId(filter.key)}
					class="filter-table-input"
					type={type}
					step="any"
					max={shown(max()) || undefined}
					aria-invalid={isInvalid(filter.key) || undefined}
					aria-describedby={describedBy(filter.key)}
					aria-label={`${filter.label} ${fromLabel()}`}
					title={fromLabel()}
					placeholder={fromLabel()}
					value={shown(min())}
					onInput={(e) =>
						setDraftValue(filter.key, formatRange(e.currentTarget.value, max()))
					}
				/>
				{/* Native date inputs hide the placeholders, so mark the pair as a range. */}
				<span class="filter-table-range-separator" aria-hidden="true">
					–
				</span>
				<input
					class="filter-table-input"
					type={type}
					step="any"
					min={shown(min()) || undefined}
					aria-invalid={isInvalid(filter.key) || undefined}
					aria-describedby={describedBy(filter.key)}
					aria-label={`${filter.label} ${toLabel()}`}
					title={toLabel()}
					placeholder={toLabel()}
					value={shown(max())}
					onInput={(e) =>
						setDraftValue(filter.key, formatRange(min(), e.currentTarget.value))
					}
				/>
			</div>
		)
		return isDate ? presetField(filter, inputs) : inputs
	}

	function field(filter: FilterTableFilter<TRow>): JSX.Element {
		if (filter.type === 'number-range' || filter.type === 'date-range') {
			return rangeField(filter)
		}
		if (filter.type === 'text') {
			return (
				<input
					id={fieldId(filter.key)}
					class="filter-table-input"
					type="text"
					inputmode={filter.inputMode}
					aria-invalid={isInvalid(filter.key) || undefined}
					aria-describedby={describedBy(filter.key)}
					placeholder={filter.placeholder}
					value={asText(draftValue(filter.key))}
					onInput={(e) => setDraftValue(filter.key, e.currentTarget.value)}
				/>
			)
		}
		if (filter.type === 'boolean') {
			return (
				<Combobox
					id={fieldId(filter.key)}
					value={asText(draftValue(filter.key))}
					onChange={(value) => setDraftValue(filter.key, value)}
					emptyLabel={anyLabel()}
					placeholder={filter.placeholder ?? ''}
					invalid={isInvalid(filter.key)}
					describedBy={describedBy(filter.key)}
					options={[
						{ value: 'true', label: yesLabel() },
						{ value: 'false', label: noLabel() },
						...(filter.empty
							? [{ value: FILTER_TABLE_EMPTY, label: noneLabel() }]
							: []),
					]}
				/>
			)
		}
		return filter.multiple === false ? singleField(filter) : multiField(filter)
	}

	let searchBox: HTMLInputElement | undefined
	const shortcut = (): string | false =>
		local.quickSearch === false ? false : (local.quickSearchShortcut ?? '/')

	function onKeyDown(e: KeyboardEvent): void {
		const key = shortcut()
		if (key === false || !searchBox?.isConnected || e.defaultPrevented) return
		if (e.ctrlKey || e.metaKey || e.altKey || e.key !== key) return
		if (isEditable(e.target)) return
		// Leave an open dialog's keys alone unless the table is inside it.
		const dialog = document.querySelector('dialog[open]')
		if (dialog && !dialog.contains(searchBox)) return
		e.preventDefault()
		searchBox.focus()
		searchBox.select()
	}

	onMount(() => listenOnDocument('keydown', onKeyDown))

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
			[filteredRows, tableLoading],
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
		const before = quickSearch()
		flushSearch()
		if (local.manualFiltering && (quickSearch() !== before || tableLoading())) {
			e.preventDefault()
			focusRowOnLoad = true
			return
		}
		if (focusFirstRow()) e.preventDefault()
	}

	function quickSearchBox(): JSX.Element {
		return (
			<div class="filter-table-search">
				<IconSearch class="filter-table-search-icon" size={16} aria-hidden="true" />
				<input
					ref={searchBox}
					type="search"
					class="filter-table-input"
					aria-label={quickSearchLabel()}
					aria-keyshortcuts={shortcut() || undefined}
					placeholder={quickSearchLabel()}
					value={searchInput()}
					onInput={(e) => onSearchInput(e.currentTarget.value)}
					onKeyDown={(e) => {
						if (e.key === 'Enter') flushSearch()
						if (e.key === 'Escape' && !searchInput()) e.currentTarget.blur()
						if (e.key === 'Tab' && !e.shiftKey) tabToFirstRow(e)
					}}
				/>
				<Show when={!searchInput() && shortcut()}>
					{(key) => (
						<kbd class="filter-table-search-shortcut">
							{local.quickSearchShortcutLabel ?? key()}
						</kbd>
					)}
				</Show>
			</div>
		)
	}

	/** Describes a picker as changed: its visible mark is hidden from assistive technology. */
	function changedNote(noteId: string): JSX.Element {
		return (
			<span id={noteId} hidden>
				{changedLabel()}
			</span>
		)
	}

	function savedPicker(): JSX.Element {
		const changed = () => (saved.current() ? undefined : origin()?.name)
		return (
			<div class="filter-table-saved">
				<Combobox
					value={origin()?.name ?? ''}
					onChange={applySaved}
					// Picking a changed filter again restores it.
					onReselect={() => applySaved(origin()?.name ?? '')}
					options={savedOptions(changed())}
					ariaLabel={savedFiltersLabel()}
					placeholder={savedFiltersLabel()}
					describedBy={changed() === undefined ? undefined : `${id}-changed`}
				/>
				{changedNote(`${id}-changed`)}
				<Show when={origin()}>
					{(current) => (
						<button
							type="button"
							class="filter-table-chip-remove"
							aria-label={`${local.clearSavedFilterLabel ?? 'Clear saved filter'} ${current().name}`}
							onClick={clearFilters}
						>
							<IconX size={14} aria-hidden="true" />
						</button>
					)}
				</Show>
			</div>
		)
	}

	function pill(item: { filter: FilterTableFilter<TRow>; item: string; text: string }) {
		return (
			<li>
				<button
					type="button"
					class="filter-table-pill"
					aria-label={`Remove filter ${item.text}`}
					onClick={() => removePill(item.filter, item.item)}
				>
					{item.text}
					<IconX size={12} aria-hidden="true" />
				</button>
			</li>
		)
	}

	function pillList(): JSX.Element {
		return (
			<ul class="filter-table-pills" aria-label="Applied filters">
				<For each={pills()}>{pill}</For>
				<li>
					<button
						type="button"
						class="filter-table-pill filter-table-pill-clear"
						onClick={clearFilters}
					>
						{local.clearAllLabel ?? 'Clear all'}
					</button>
				</li>
			</ul>
		)
	}

	function saveForm(): JSX.Element {
		const replaces = () => saved.find(saved.name().trim()) !== undefined
		return (
			<form
				class="filter-table-save"
				onSubmit={save}
				onKeyDown={(e) => {
					if (e.key === 'Escape') saved.setNaming(false)
				}}
			>
				<input
					ref={focusOnMount}
					type="text"
					class="filter-table-input"
					aria-label={saveNameLabel()}
					aria-describedby={`${id}-replaces`}
					placeholder={saveNameLabel()}
					value={saved.name()}
					onInput={(e) => saved.setName(e.currentTarget.value)}
				/>
				<Show when={savedLayouts().length > 0}>
					<div class="filter-table-save-layout">
						<Combobox
							value={saveLayoutName()}
							onChange={setSaveLayoutName}
							emptyLabel={local.noLayoutLabel ?? 'No layout'}
							options={savedLayouts().map((layout) => ({
								value: layout.name,
								label: layout.name,
							}))}
							ariaLabel={local.saveLayoutChoiceLabel ?? 'Layout'}
						/>
					</div>
				</Show>
				<button
					type="submit"
					class="filter-table-button filter-table-button-primary"
					disabled={!draftHasFilters()}
				>
					<IconDeviceFloppy size={16} aria-hidden="true" />
					{saveLabel()}
				</button>
				<button
					type="button"
					class="filter-table-button"
					onClick={() => saved.setNaming(false)}
				>
					{local.cancelLabel ?? 'Cancel'}
				</button>
				<p id={`${id}-replaces`} class="filter-table-save-hint" role="status">
					{replaces()
						? (local.replaceSavedFilterHint ??
							'Replaces the saved filter with this name.')
						: ''}
				</p>
			</form>
		)
	}

	const toolbar = (
		<div class="filter-table-toolbar">
			<Show when={local.quickSearch !== false}>{quickSearchBox()}</Show>
			<Show when={(saved.entries()?.length ?? 0) > 0}>{savedPicker()}</Show>
			<Show when={pills().length > 0}>{pillList()}</Show>
		</div>
	)

	function tabLabel(name: Tab): string {
		return name === 'results'
			? (local.resultsLabel ?? 'Results')
			: (local.filtersLabel ?? 'Filters')
	}

	function tabCount(name: Tab): number {
		if (name !== 'results') return appliedFilters().length
		return (
			read(local.totalCount) ?? read(tableProps.pagination)?.rowCount ?? filteredRows().length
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
				{tabLabel(name)}
				<Show when={name === 'results' || appliedFilters().length > 0}>
					<span class="filter-table-badge">{tabCount(name)}</span>
				</Show>
			</button>
		)
	}

	function fieldRow(filter: FilterTableFilter<TRow>): JSX.Element {
		return (
			<div class="filter-table-field">
				<label class="filter-table-label" for={fieldId(filter.key)}>
					{filter.label}
				</label>
				<div class="filter-table-control">
					{field(filter)}
					<Show when={errors().get(filter.key)}>
						{(error) => (
							<p id={errorId(filter.key)} class="filter-table-error">
								{error()}
							</p>
						)}
					</Show>
				</div>
			</div>
		)
	}

	function fieldset(group: { name: string | undefined; filters: FilterTableFilter<TRow>[] }) {
		return (
			<fieldset class="filter-table-fieldset">
				<Show when={group.name}>
					<legend class="filter-table-legend">{group.name}</legend>
				</Show>
				<For each={group.filters}>{fieldRow}</For>
			</fieldset>
		)
	}

	/** The form's picker that loads a saved filter for editing, with its delete button. */
	function savedField(): JSX.Element {
		return (
			<div class="filter-table-fieldset">
				<div class="filter-table-field">
					<label class="filter-table-label" for={`${id}-saved`}>
						{savedFiltersLabel()}
					</label>
					<div class="filter-table-saved-field">
						<Combobox
							id={`${id}-saved`}
							value={editedEntry()?.name ?? ''}
							onChange={editSaved}
							onReselect={() => editSaved(editedName())}
							options={savedOptions(draftChanged() ? editedName() : undefined)}
							describedBy={draftChanged() ? `${id}-draft-changed` : undefined}
						/>
						{changedNote(`${id}-draft-changed`)}
						<Show when={editedEntry()}>
							{(entry) => {
								const label = () => `${deleteSavedFilterLabel()} ${entry().name}`
								return (
									<button
										type="button"
										class="filter-table-button"
										aria-label={label()}
										title={label()}
										onClick={() => setDeleting(entry().name)}
									>
										<IconTrash size={16} aria-hidden="true" />
									</button>
								)
							}}
						</Show>
					</div>
				</div>
			</div>
		)
	}

	function filterForm(): JSX.Element {
		return (
			<form class="filter-table-form-fields" onSubmit={apply}>
				<Show when={(saved.entries()?.length ?? 0) > 0}>{savedField()}</Show>
				<For each={groups()}>{fieldset}</For>
				<div class="filter-table-form-actions">
					<button type="submit" class="filter-table-button filter-table-button-primary">
						<IconSearch size={16} aria-hidden="true" />
						{local.applyLabel ?? 'Search'}
					</button>
					<Show when={draftChanged()}>
						<button
							type="button"
							class="filter-table-button filter-table-form-save-changes"
							disabled={!draftHasFilters()}
							onClick={saveChanges}
						>
							<IconDeviceFloppy size={16} aria-hidden="true" />
							{local.saveChangesLabel ?? 'Save changes'}
						</button>
					</Show>
					<Show when={saved.entries() !== undefined && !saved.naming()}>
						<button
							ref={saveButton}
							type="button"
							class="filter-table-button filter-table-form-save"
							disabled={!draftHasFilters()}
							onClick={startSaving}
						>
							<IconDeviceFloppy size={16} aria-hidden="true" />
							{editedEntry() ? (local.saveNewLabel ?? 'Save as new') : saveLabel()}
						</button>
					</Show>
					<button type="button" class="filter-table-button" onClick={reset}>
						<IconX size={16} aria-hidden="true" />
						{local.resetLabel ?? 'Reset'}
					</button>
				</div>
			</form>
		)
	}

	function deleteDialog(): JSX.Element {
		const question = (name: string) =>
			local.deleteSavedFilterQuestion?.(name) ?? `Delete the saved filter “${name}”?`
		return (
			<Modal
				open={deleting() !== undefined}
				onClose={() => setDeleting(undefined)}
				role="alertdialog"
				ariaLabel={`${deleteSavedFilterLabel()} ${deleting() ?? ''}`}
				describedBy={`${id}-delete-question`}
				hideCloseButton
				footer={
					<>
						<button
							type="button"
							class="filter-table-button"
							onClick={() => setDeleting(undefined)}
						>
							{local.cancelLabel ?? 'Cancel'}
						</button>
						<button
							type="button"
							class="filter-table-button filter-table-button-danger"
							onClick={deleteSaved}
						>
							<IconTrash size={16} aria-hidden="true" />
							{local.deleteLabel ?? 'Delete'}
						</button>
					</>
				}
			>
				<p id={`${id}-delete-question`} class="filter-table-delete-question">
					{question(deleting() ?? '')}
				</p>
			</Modal>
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
					cancelLabel={local.cancelLabel}
					layout={appliedLayout}
					rows={filteredRows}
					toolbar={toolbar}
				/>
			</div>
			<div
				id={panelId('filters')}
				role="tabpanel"
				aria-labelledby={tabId('filters')}
				hidden={tab() !== 'filters'}
			>
				<div class="filter-table-form">
					{filterForm()}
					{/* A sibling: forms cannot nest. */}
					<Show when={saved.naming()}>{saveForm()}</Show>
				</div>
			</div>
			{deleteDialog()}
		</div>
	)
}

const FOCUSABLE =
	'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Whether keys typed at `target` go into a field rather than the page. */
function isEditable(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false
	return (
		target.isContentEditable ||
		target instanceof HTMLInputElement ||
		target instanceof HTMLTextAreaElement ||
		target instanceof HTMLSelectElement
	)
}
