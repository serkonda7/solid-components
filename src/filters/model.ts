import type { JSX } from 'solid-js'
import type { ComboboxOption } from '../combobox'
import { isStringArray } from '../utils'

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
	/**
	 * Checked against the form's values. A disabled field is not validated, and
	 * its value is neither applied nor saved.
	 */
	disabled?: (values: FilterTableValues) => boolean
	/** Filters cleared with this one, when its pill is removed or its field emptied. */
	clearKeys?: string[]
	/**
	 * The whole text of one applied item's pill, in place of `Label: value`; `null`
	 * shows none. A filter without any pill is not counted as applied.
	 */
	formatPill?: (value: string, values: FilterTableValues) => string | null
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
export const EXCLUDE_PREFIX = '!'
export const NOT_EMPTY = `${EXCLUDE_PREFIX}${FILTER_TABLE_EMPTY}`

/** Reserved: no filter may use this key. */
export const QUICK_SEARCH_KEY = 'q'
const RANGE_SEPARATOR = '..'

/** The quick search's words, lowercased; a row must contain every one of them. */
export function searchWords(text: string): string[] {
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

export function isRelativeDate(bound: string): boolean {
	return bound === 'today' || RELATIVE_DATE.test(bound)
}

export function isBlank(value: unknown): boolean {
	if (value == null) return true
	if (typeof value === 'string') return value.trim() === ''
	return Array.isArray(value) && value.length === 0
}

export function formatRange(min: string, max: string): string {
	return min === '' && max === '' ? '' : `${min}${RANGE_SEPARATOR}${max}`
}

export function isActive(value: FilterTableValue | undefined): value is FilterTableValue {
	return Array.isArray(value) ? value.length > 0 : (value ?? '').trim() !== ''
}

/** The filter values in parsed JSON, skipping entries of the wrong type. */
export function parseFilterValues(parsed: unknown): FilterTableValues | undefined {
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined
	const values: FilterTableValues = {}
	for (const [name, value] of Object.entries(parsed)) {
		if (typeof value === 'string' || isStringArray(value)) values[name] = value
	}
	return values
}

/** `values` without the quick search and keys that are not in `keys`. */
export function pickFilters(values: FilterTableValues, keys: readonly string[]): FilterTableValues {
	const next: FilterTableValues = {}
	for (const key of keys) {
		const value = values[key]
		if (value !== undefined) next[key] = value
	}
	return next
}

/** The `stored` filters still in `keys`, keeping the quick search of `current`. */
export function restoreFilters(
	stored: FilterTableValues,
	current: FilterTableValues,
	keys: readonly string[],
): FilterTableValues {
	const search = current[QUICK_SEARCH_KEY]
	const restored = normalize(pickFilters(stored, keys))
	return search === undefined ? restored : { ...restored, [QUICK_SEARCH_KEY]: search }
}

/** Drops inactive entries and trims text so equal filters compare equal. */
export function normalize(values: FilterTableValues): FilterTableValues {
	const next: FilterTableValues = {}
	for (const [key, value] of Object.entries(values)) {
		if (isActive(value)) next[key] = Array.isArray(value) ? value : value.trim()
	}
	return next
}

export function sameValues(a: FilterTableValues, b: FilterTableValues): boolean {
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

export function asText(value: unknown): string {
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

/** The value a filter matches against: `getValue`, else `row[key]`. */
export function filterValue<TRow>(row: TRow, filter: FilterTableFilter<TRow>): unknown {
	return filter.getValue ? filter.getValue(row) : (row as Record<string, unknown>)[filter.key]
}

/** Whether `row` passes the filter set to `value`. */
export function matchesFilter<TRow>(
	row: TRow,
	filter: FilterTableFilter<TRow>,
	value: FilterTableValue,
): boolean {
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

/** The quick picks of a `date-range` filter; other types have none. */
export function filterPresets<TRow>(filter: FilterTableFilter<TRow>): FilterTableDatePreset[] {
	return filter.type === 'date-range' ? (filter.presets ?? FILTER_TABLE_DATE_PRESETS) : []
}
