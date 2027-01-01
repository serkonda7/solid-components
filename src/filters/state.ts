import type { Accessor } from 'solid-js'
import {
	batch,
	createComputed,
	createEffect,
	createMemo,
	createSignal,
	on,
	onCleanup,
	untrack,
} from 'solid-js'
import type { ComboboxOption } from '../combobox'
import { createSavedEntries, loadJson, read, saveJson } from '../utils'
import { type FilterLabels, resolveFilterLabels, type ResolvedFilterLabels } from './labels'
import {
	asText,
	EXCLUDE_PREFIX,
	FILTER_TABLE_EMPTY,
	type FilterTableFilter,
	type FilterTableSavedFilter,
	type FilterTableValue,
	type FilterTableValues,
	filterPresets,
	filterValue,
	isActive,
	isRelativeDate,
	matchesFilter,
	NOT_EMPTY,
	normalize,
	parseFilterTableRange,
	parseFilterValues,
	pickFilters,
	QUICK_SEARCH_KEY,
	restoreFilters,
	sameValues,
	searchWords,
} from './model'

const DEFAULT_MANUAL_DEBOUNCE = 300
const collator = new Intl.Collator(undefined, { numeric: true })

export type FilterMode = 'submit' | 'live'

/** Read like props, so getters keep options reactive. */
export interface FilterOptions<TRow> {
	filters: FilterTableFilter<TRow>[]
	/** Controlled applied filters; pair with `onValuesChange`. */
	values?: FilterTableValues | Accessor<FilterTableValues>
	defaultValues?: FilterTableValues
	onValuesChange?: (values: FilterTableValues) => void
	/** Persists the applied filters (not the quick search) in `localStorage` under this key. */
	storageKey?: string
	/** Set `false` to skip restoring from `storageKey`. Defaults to `true`. */
	restore?: boolean
	/** Passing this (even `[]`) enables saving. */
	savedFilters?: FilterTableSavedFilter[] | Accessor<FilterTableSavedFilter[]>
	/**
	 * Persists the list. Return `false`, or a promise resolving to it or rejecting,
	 * when that failed: the save form then stays open. While a promise is pending,
	 * saving and deleting are disabled. A rejection is handled here, so reporting
	 * the error is up to you.
	 */
	onSavedFiltersChange?: (savedFilters: FilterTableSavedFilter[]) => unknown
	/**
	 * Applied to stored values before they are compared, loaded, or applied, e.g.
	 * to drop choices that no longer exist. The stored entry is left as it is.
	 */
	normalizeSaved?: (values: FilterTableValues) => FilterTableValues
	/**
	 * Called with the trimmed search text when it would be applied. Return `true`
	 * if you handled it (e.g. coordinates): it stays in the box and is not applied.
	 * Enter on handled text calls it again.
	 */
	onSearchCommit?: (text: string) => boolean | void
	/** Longest name the save form accepts, in UTF-16 code units. Unlimited by default. */
	savedFilterNameMaxLength?: number
	/** Called after a saved filter was applied, e.g. to apply its `layout`. */
	onSavedFilterApplied?: (savedFilter: FilterTableSavedFilter) => void
	/** Pass `rows` through unfiltered, e.g. when the server applies the values. */
	manualFiltering?: boolean
	/** Milliseconds to wait after typing before searching. Defaults to 300 with `manualFiltering`, else 0. */
	searchDebounce?: number
	/** Rows to filter and to derive `select` options from. */
	rows?: TRow[] | Accessor<TRow[]>
	/** Text matched by the quick search; defaults to all of the row's values. */
	getSearchText?: (row: TRow) => string
	labels?: FilterLabels
	/** `submit` (default) applies the form with its button, `live` as it is edited. */
	mode?: FilterMode
}

/** One applied value: one per selected `select` value, one per other filter. */
export interface FilterPill<TRow> {
	filter: FilterTableFilter<TRow>
	item: string
	text: string
}

export interface FilterGroup<TRow> {
	name: string | undefined
	filters: FilterTableFilter<TRow>[]
}

export interface FilterState<TRow> {
	labels: ResolvedFilterLabels
	mode: Accessor<FilterMode>
	/** Applied filters and the quick search under `q`. */
	values: Accessor<FilterTableValues>
	setValues: (values: FilterTableValues) => void
	setValue: (key: string, value: FilterTableValue) => void
	appliedFilters: Accessor<FilterTableFilter<TRow>[]>
	/** Number of applied filters with a pill, for a badge. */
	count: Accessor<number>
	/** The rows passing the filters and the quick search; all with `manualFiltering`. */
	filteredRows: Accessor<TRow[]>
	/** The choices of a `select` filter. */
	options: (filter: FilterTableFilter<TRow>) => ComboboxOption[]
	/** The filters by `group`, ungrouped first. */
	groups: Accessor<FilterGroup<TRow>[]>
	pills: Accessor<FilterPill<TRow>[]>
	removePill: (pill: FilterPill<TRow>) => void
	/** Clears the filters, and the quick search if it came with the saved filter. */
	clear: () => void

	search: {
		/** The input's text, which runs ahead of the applied search while debouncing. */
		text: Accessor<string>
		/** The applied search. */
		applied: Accessor<string>
		input: (text: string) => void
		/** Applies a pending search now. */
		flush: () => void
		/** As `flush`, for Enter: also passes handled text to `onSearchCommit` again. */
		submit: () => void
	}

	/**
	 * The form's values, applied by `apply`. They follow changes of `values`; in
	 * `live` mode, edits not applied yet survive changes to other filters.
	 */
	draft: Accessor<FilterTableValues>
	setDraftValue: (key: string, value: FilterTableValue) => void
	/**
	 * `live` mode: applies the draft's valid filters, keeping the applied value of
	 * invalid ones, and returns the key of the first invalid one. Call it when an
	 * edit is complete. Does nothing in `submit` mode.
	 */
	commitDraft: () => string | undefined
	/** Whether the filter's `disabled` holds for the draft. */
	isDisabled: (key: string) => boolean
	/** Discards the edits of the draft and hides its errors. */
	resetDraft: () => void
	/** Whether the saved filter loaded into the draft was edited. */
	draftChanged: Accessor<boolean>
	draftHasFilters: Accessor<boolean>
	/** Validation errors by filter key; empty until the draft is first used. */
	errors: Accessor<Map<string, string>>
	/**
	 * Applies the draft. Returns the key of the first invalid filter instead. In
	 * `live` mode, the same as `commitDraft`.
	 */
	apply: () => string | undefined

	saved: {
		/** Undefined while saving is not enabled. */
		entries: Accessor<FilterTableSavedFilter[] | undefined>
		/** The entry equal to the applied values. */
		current: Accessor<FilterTableSavedFilter | undefined>
		/** The entry the applied values started from, the picker's selection. */
		origin: Accessor<FilterTableSavedFilter | undefined>
		/** The entry loaded into the draft. */
		edited: Accessor<FilterTableSavedFilter | undefined>
		/** Picker entries; the one called `changed` is marked as such. */
		options: (changed: string | undefined) => ComboboxOption[]
		apply: (name: string) => void
		/** Loads an entry into the draft; `live` mode applies it too. */
		load: (name: string) => void
		/** Whether the host is still storing the list. */
		busy: Accessor<boolean>
		/** Whether the draft has filters or a search to save. */
		canSave: Accessor<boolean>
		/** Whether the save form is open. */
		naming: Accessor<boolean>
		setNaming: (naming: boolean) => void
		/** The name typed into the save form. */
		name: Accessor<string>
		setName: (name: string) => void
		/** `savedFilterNameMaxLength`, for the name field. */
		nameMaxLength: Accessor<number | undefined>
		/** Opens the save form. Returns the key of the first invalid filter instead. */
		startNaming: () => string | undefined
		/**
		 * Saves the draft under `name()`, unless blank. Returns the key of the first
		 * invalid filter instead.
		 */
		save: (layout?: string) => string | undefined
		/**
		 * Stores the draft in the loaded entry, keeping its layout. Returns the key
		 * of the first invalid filter instead.
		 */
		saveChanges: () => string | undefined
		/** Deletes an entry; its values stay in the draft. */
		remove: (name: string) => void
	}
}

/** The state behind `FilterTable`'s filters, to use them without the table. */
export function createFilters<TRow>(options: FilterOptions<TRow>): FilterState<TRow> {
	const rows = createMemo(() => read(options.rows) ?? [])
	const labels = resolveFilterLabels(() => options.labels)
	// Read once: the key names a table, it is not expected to change.
	const storageKey = untrack(() => options.storageKey)
	const filterKeys = () => options.filters.map((filter) => filter.key)
	const live = () => options.mode === 'live'
	const findFilter = (key: string) => options.filters.find((filter) => filter.key === key)
	const clearKeys = (key: string) => findFilter(key)?.clearKeys ?? []
	const disabledIn = (key: string, current: FilterTableValues) =>
		findFilter(key)?.disabled?.(current) === true
	/** `next` normalized, without the filters disabled by it. */
	function enabled(next: FilterTableValues): FilterTableValues {
		const result = normalize(next)
		const keys = Object.keys(result).filter((key) => disabledIn(key, result))
		for (const key of keys) delete result[key]
		return result
	}
	/** The values a saved filter stands for. */
	const savedValuesOf = (entry: FilterTableSavedFilter) =>
		enabled(options.normalizeSaved ? options.normalizeSaved(entry.values) : entry.values)
	if (untrack(filterKeys).includes(QUICK_SEARCH_KEY))
		throw new Error(
			`FilterTable: filter key "${QUICK_SEARCH_KEY}" is reserved for the quick search`,
		)
	const stored = untrack(() =>
		options.restore === false ? undefined : loadJson(storageKey, parseFilterValues),
	)
	const [internalValues, setInternalValues] = createSignal<FilterTableValues>(
		untrack(() => {
			const defaults = normalize(options.defaultValues ?? {})
			return stored === undefined ? defaults : restoreFilters(stored, defaults, filterKeys())
		}),
	)
	const values = createMemo(() =>
		options.values !== undefined ? normalize(read(options.values)) : internalValues(),
	)
	// Controlled: hand the restored filters to the owner before its first render
	// settles, so a server-filtered list fetches once.
	untrack(() => {
		if (stored === undefined || options.values === undefined) return
		const current = values()
		const next = restoreFilters(stored, current, filterKeys())
		if (!sameValues(next, current)) options.onValuesChange?.(next)
	})

	function setValues(next: FilterTableValues): void {
		// A change made while a search is pending must not drop the typed text.
		// With `onSearchCommit` the text may not be a search at all: let it run.
		const pending = searchTimer !== undefined && options.onSearchCommit === undefined
		if (pending) cancelSearch()
		const normalized = normalize(
			pending ? { ...next, [QUICK_SEARCH_KEY]: searchInput() } : next,
		)
		if (options.values === undefined) setInternalValues(normalized)
		saveJson(storageKey, pickFilters(normalized, filterKeys()))
		options.onValuesChange?.(normalized)
	}

	function setValue(key: string, value: FilterTableValue): void {
		setValues({ ...values(), [key]: value })
	}

	const quickSearch = () => asText(values()[QUICK_SEARCH_KEY])
	// The input's text, which runs ahead of the applied search while debouncing.
	const [searchInput, setSearchInput] = createSignal(quickSearch())
	let searchTimer: ReturnType<typeof setTimeout> | undefined
	/** The text `onSearchCommit` took; it stays in the box until edited. */
	let handled: string | undefined

	function cancelSearch(): void {
		clearTimeout(searchTimer)
		searchTimer = undefined
	}
	onCleanup(cancelSearch)

	/** `again` passes handled text to `onSearchCommit` once more. */
	function commitSearch(again = false): void {
		const text = searchInput().trim()
		if (text === handled ? !again : text === quickSearch()) return
		// Set before the call, which may change the values and so the box.
		handled = text
		if (text !== '' && options.onSearchCommit?.(text) === true) return
		handled = undefined
		if (text !== quickSearch()) setValue(QUICK_SEARCH_KEY, searchInput())
	}

	function flushSearch(): void {
		if (searchTimer === undefined) return
		cancelSearch()
		commitSearch()
	}

	function submitSearch(): void {
		if (searchTimer === undefined && handled === undefined) return
		cancelSearch()
		commitSearch(true)
	}

	/** Replaces the box's text, dropping a pending search. */
	function showSearch(text: string): void {
		cancelSearch()
		handled = undefined
		setSearchInput(text)
	}

	function onSearchInput(text: string): void {
		handled = undefined
		setSearchInput(text)
		cancelSearch()
		const delay =
			options.searchDebounce ?? (options.manualFiltering ? DEFAULT_MANUAL_DEBOUNCE : 0)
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
			const text = searchInput().trim()
			if (searchTimer !== undefined || applied === text) return
			// Handled text outlives the search it replaced, but not a new one.
			if (applied === '' && text === handled) return
			handled = undefined
			setSearchInput(applied)
		}),
	)

	const appliedFilters = createMemo(() =>
		options.filters.filter((f) => isActive(values()[f.key])),
	)

	function searchText(row: TRow): string {
		if (options.getSearchText) return options.getSearchText(row)
		return Object.values(row as Record<string, unknown>)
			.map(asText)
			.join(' ')
	}

	// A plain memo rather than a TanStack row model, so signals read in `match` and
	// `getSearchText` re-filter.
	const filteredRows = createMemo(() => {
		if (options.manualFiltering) return rows()
		const filters = appliedFilters()
		const words = searchWords(quickSearch())
		return rows().filter((row) => {
			if (!filters.every((filter) => matchesFilter(row, filter, values()[filter.key])))
				return false
			if (words.length === 0) return true
			const text = searchText(row).toLowerCase()
			return words.every((word) => text.includes(word))
		})
	})

	/** Sorted row values by `select` filter. Manually filtered rows are only a subset, so these accumulate. */
	const derivedOptions = createMemo((previous: Map<string, string[]>) => {
		const next = new Map<string, string[]>()
		for (const filter of options.filters) {
			if (filter.type !== 'select' || filter.options) continue
			const seen = new Set(options.manualFiltering ? previous.get(filter.key) : undefined)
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

	function filterOptions(filter: FilterTableFilter<TRow>): ComboboxOption[] {
		const choices =
			filter.options ??
			(derivedOptions().get(filter.key) ?? []).map((value) => ({ value, label: value }))
		return filter.empty
			? [{ value: FILTER_TABLE_EMPTY, label: labels.none }, ...choices]
			: choices
	}

	function rangeLabel(filter: FilterTableFilter<TRow>, value: string): string {
		const preset = filterPresets(filter).find((p) => p.value === value)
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
		if (value === FILTER_TABLE_EMPTY) return labels.none
		if (value === NOT_EMPTY) return `≠ ${labels.none}`
		if (filter.type === 'select' && value.startsWith(EXCLUDE_PREFIX)) {
			return `≠ ${optionLabel(filter, value.slice(EXCLUDE_PREFIX.length))}`
		}
		if (filter.type === 'boolean') {
			return value === 'true' ? labels.yes : labels.no
		}
		if (filter.type === 'number-range' || filter.type === 'date-range') {
			return rangeLabel(filter, value)
		}
		if (filter.type !== 'select') return value
		return (
			filterOptions(filter).find((option) => String(option.value) === value)?.label ?? value
		)
	}

	const pills = createMemo(() =>
		appliedFilters().flatMap((filter) => {
			const value = values()[filter.key]
			const items = Array.isArray(value) ? value : [value]
			return items.flatMap((item) => {
				const text = filter.formatPill
					? filter.formatPill(item, values())
					: `${filter.label}: ${optionLabel(filter, item)}`
				return text === null ? [] : [{ filter, item, text }]
			})
		}),
	)

	function removePill({ filter, item }: FilterPill<TRow>): void {
		const value = values()[filter.key]
		const left = Array.isArray(value) ? value.filter((v) => v !== item) : ''
		const next = { ...values(), [filter.key]: left }
		const cleared = isActive(left) ? [] : clearKeys(filter.key)
		for (const key of cleared) delete next[key]
		for (const key of [filter.key, ...cleared]) unapplied.delete(key)
		setValues(next)
	}

	function clear(): void {
		const entry = origin()
		const withSearch = entry !== undefined && QUICK_SEARCH_KEY in savedValuesOf(entry)
		setPicked('')
		if (withSearch) showSearch('')
		unapplied.clear()
		const next = normalize(withSearch ? {} : { [QUICK_SEARCH_KEY]: quickSearch() })
		// The values may not change, so a live form wouldn't follow.
		if (live()) showInDraft(next, '')
		setValues(next)
	}

	/** Name of the saved filter applied last; kept while its values are changed. */
	const [picked, setPicked] = createSignal('')
	/** Saved filters; `current` is the one equal to the applied values. */
	const saved = createSavedEntries<FilterTableSavedFilter>({
		entries: () =>
			options.savedFilters !== undefined ? read(options.savedFilters) : undefined,
		matches: (entry) => sameValues(savedValuesOf(entry), values()),
		preferred: picked,
		onChange: (entries) => {
			answer = options.onSavedFiltersChange?.(entries)
		},
	})
	/** Whether the picked saved filter is still what the applied values started from. */
	function keepsPicked(): boolean {
		if (appliedFilters().length > 0) return true
		// One that only saves a search has no filters to lose.
		const entry = quickSearch() === '' ? undefined : saved.find(picked())
		return entry !== undefined && Object.keys(savedValuesOf(entry)).join() === QUICK_SEARCH_KEY
	}
	const origin = () => saved.current() ?? (keepsPicked() ? saved.find(picked()) : undefined)
	createComputed(
		on([values, saved.current], ([, current]) => {
			if (current) setPicked(current.name)
			else if (!keepsPicked()) setPicked('')
		}),
	)

	/** What `onSavedFiltersChange` returned for the last list. */
	let answer: unknown
	const [busy, setBusy] = createSignal(false)

	/** Runs `change` on the saved list, then `done` unless the host reports a failure. */
	function store(change: () => void, done?: () => void): void {
		const previous = picked()
		answer = undefined
		change()
		const finish = (ok: unknown): void => {
			if (ok !== false) done?.()
			// An optimistic entry that was rolled back may have become the picked one.
			else if (!saved.find(picked())) setPicked(previous)
		}
		if (!isThenable(answer)) {
			finish(answer)
			return
		}
		setBusy(true)
		const settle = (ok: unknown) =>
			batch(() => {
				setBusy(false)
				finish(ok)
			})
		answer.then(settle, () => settle(false))
	}

	const savedOptions = (changed: string | undefined): ComboboxOption[] =>
		(saved.entries() ?? []).map(({ name }) => ({
			value: name,
			label: name,
			detail: name === changed ? labels.changed : undefined,
		}))

	function applySaved(name: string): void {
		const entry = saved.find(name)
		if (!entry) return
		const next = savedValuesOf(entry)
		setPicked(name)
		showSearch(asText(next[QUICK_SEARCH_KEY]))
		unapplied.clear()
		// A live form shows the entry even if the host applies it later.
		if (live()) showInDraft(next, name)
		setValues(next)
		options.onSavedFilterApplied?.(entry)
	}

	// The form edits a draft that is applied on submit.
	const [draft, setDraft] = createSignal<FilterTableValues>(values())
	// The saved filter loaded into the draft; it stays selected while the draft is edited.
	const [editedName, setEditedName] = createSignal('')
	const editedEntry = () => saved.find(editedName())
	const draftChanged = createMemo(() => {
		const entry = editedEntry()
		return entry !== undefined && !sameValues(savedValuesOf(entry), enabled(draft()))
	})
	const draftHasFilters = () => {
		const current = enabled(draft())
		return options.filters.some((filter) => filter.key in current)
	}
	const canSave = () => draftHasFilters() || QUICK_SEARCH_KEY in enabled(draft())

	// Errors show from the first attempt to use the draft and then follow its edits.
	const [checked, setChecked] = createSignal(false)
	// A live form validates what was committed, not every keystroke.
	const [committed, setCommitted] = createSignal<FilterTableValues>({})
	const errors = createMemo(() => {
		const found = new Map<string, string>()
		if (!checked()) return found
		const source = live() ? committed() : draft()
		const current = enabled(source)
		const all = normalize(source)
		for (const filter of options.filters) {
			if (disabledIn(filter.key, all)) continue
			const error = filter.validate?.(current[filter.key], current)
			if (error) found.set(filter.key, error)
		}
		return found
	})

	/** Shows the draft's errors; returns the key of the first invalid filter in form order. */
	function checkDraft(): string | undefined {
		batch(() => {
			setCommitted(draft())
			setChecked(true)
		})
		return groups()
			.flatMap((group) => group.filters)
			.find((filter) => errors().has(filter.key))?.key
	}

	/** Keys edited in the draft and not applied since. */
	const unapplied = new Set<string>()

	function showInDraft(next: FilterTableValues, name: string): void {
		setChecked(false)
		setDraft(next)
		setCommitted(next)
		setEditedName(name)
	}

	function resetDraft(): void {
		unapplied.clear()
		showInDraft(values(), origin()?.name ?? '')
	}

	/** Takes over new applied values, keeping a live form's unapplied edits. */
	function followValues(next: FilterTableValues, previous: FilterTableValues = {}): void {
		if (!live()) {
			resetDraft()
			return
		}
		for (const key of unapplied) {
			// The host changed this filter itself: its value wins.
			if (!sameValues(pickFilters(next, [key]), pickFilters(previous, [key])))
				unapplied.delete(key)
		}
		const keep = (current: FilterTableValues): FilterTableValues => {
			const result = { ...next }
			for (const key of unapplied) {
				const value = current[key]
				if (value === undefined) delete result[key]
				else result[key] = value
			}
			return result
		}
		batch(() => {
			setDraft(keep)
			setCommitted(keep)
			setEditedName(origin()?.name ?? '')
		})
	}
	createEffect(on(values, followValues))

	function loadSaved(name: string): void {
		const entry = saved.find(name)
		if (!entry) return
		// An open save form is prefilled for the previous entry.
		saved.setNaming(false)
		if (live()) applySaved(name)
		else showInDraft(savedValuesOf(entry), name)
	}

	function removeSaved(name: string): void {
		if (busy()) return
		saved.setNaming(false)
		store(
			() => saved.remove(name),
			() => {
				if (editedName() === name) setEditedName('')
			},
		)
	}

	function setDraftValue(key: string, value: FilterTableValue): void {
		const emptied = !isActive(value) && isActive(draft()[key])
		const cleared = emptied ? clearKeys(key) : []
		for (const changed of [key, ...cleared]) unapplied.add(changed)
		setDraft((current) => {
			const next = { ...current, [key]: value }
			for (const other of cleared) delete next[other]
			return next
		})
	}

	function commitDraft(): string | undefined {
		if (!live()) return undefined
		const invalid = checkDraft()
		const applied = values()
		const next = enabled(draft())
		// Invalid filters keep their applied value, and the search is not the form's.
		for (const key of [...errors().keys(), QUICK_SEARCH_KEY]) {
			const value = applied[key]
			if (value === undefined) delete next[key]
			else next[key] = value
		}
		const all = normalize(draft())
		for (const key of unapplied) {
			if (!errors().has(key) && !disabledIn(key, all)) unapplied.delete(key)
		}
		if (!sameValues(next, applied)) {
			setPicked(editedName())
			setValues(next)
		}
		return invalid
	}

	const groups = createMemo(() => {
		const byGroup = new Map<string | undefined, FilterTableFilter<TRow>[]>([[undefined, []]])
		for (const filter of options.filters) {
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

	function apply(): string | undefined {
		if (live()) return commitDraft()
		const invalid = checkDraft()
		if (invalid !== undefined) return invalid
		const next = enabled(draft())
		const entry = editedEntry()
		// An unedited saved filter applies as from the picker, with its layout.
		if (entry && !draftChanged() && entry.name !== saved.current()?.name) {
			applySaved(entry.name)
		} else {
			setPicked(entry?.name ?? '')
			setValues(next)
		}
		return undefined
	}

	function startNaming(): string | undefined {
		const invalid = checkDraft()
		if (invalid === undefined) saved.startNaming('')
		return invalid
	}

	function saveChanges(): string | undefined {
		const entry = editedEntry()
		if (!entry || busy()) return undefined
		const invalid = checkDraft()
		if (invalid !== undefined) return invalid
		saved.setNaming(false)
		store(() => saved.put({ ...entry, values: enabled(draft()) }))
		return undefined
	}

	function save(layout?: string): string | undefined {
		if (busy()) return undefined
		const invalid = checkDraft()
		if (invalid !== undefined) return invalid
		const savedValues = enabled(draft())
		const create = (name: string): FilterTableSavedFilter =>
			layout === undefined
				? { name, values: savedValues }
				: { name, values: savedValues, layout }
		const name = saved.name().trim()
		if (name === '') return undefined
		const edited = editedName()
		store(
			() => saved.save(create),
			() => {
				// Unless another entry was loaded while saving.
				if (editedName() === edited) setEditedName(name)
				// A live form's values are applied, so the new entry is the picked one.
				if (live() && editedName() === name) setPicked(name)
				saved.setNaming(false)
			},
		)
		return undefined
	}

	return {
		labels,
		mode: () => (live() ? 'live' : 'submit'),
		values,
		setValues,
		setValue,
		appliedFilters,
		count: () => new Set(pills().map((pill) => pill.filter)).size,
		filteredRows,
		options: filterOptions,
		groups,
		pills,
		removePill,
		clear,
		search: {
			text: searchInput,
			applied: quickSearch,
			input: onSearchInput,
			flush: flushSearch,
			submit: submitSearch,
		},
		draft,
		setDraftValue,
		commitDraft,
		isDisabled: (key) => disabledIn(key, normalize(draft())),
		resetDraft,
		draftChanged,
		draftHasFilters,
		errors,
		apply,
		saved: {
			entries: saved.entries,
			current: saved.current,
			origin,
			edited: editedEntry,
			options: savedOptions,
			apply: applySaved,
			load: loadSaved,
			busy,
			canSave,
			naming: saved.naming,
			setNaming: saved.setNaming,
			name: saved.name,
			setName: saved.setName,
			nameMaxLength: () => options.savedFilterNameMaxLength,
			startNaming,
			save,
			saveChanges,
			remove: removeSaved,
		},
	}
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
	return typeof (value as PromiseLike<unknown> | null | undefined)?.then === 'function'
}
