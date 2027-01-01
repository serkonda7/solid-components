import { IconChevronDown, IconPlus, IconTrash, IconX } from '@tabler/icons-solidjs'
import type { Component, JSX } from 'solid-js'
import {
	batch,
	createEffect,
	createMemo,
	createSelector,
	createSignal,
	createUniqueId,
	For,
	on,
	onCleanup,
	onMount,
	Show,
	splitProps,
} from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { cx, wrapIndex } from './utils'

/** True when `el` cuts its text off (ellipsis). */
function isTruncated(el: Element): boolean {
	return el.scrollWidth > el.clientWidth
}

/** Shows the full text of a hovered, truncated list cell as its tooltip. */
function titleTruncatedCell(e: MouseEvent): void {
	const cell = (e.target as Element | null)?.closest<HTMLElement>(
		'.combobox-option-label, .combobox-detail',
	)
	if (cell) {
		cell.title = isTruncated(cell) ? (cell.textContent ?? '') : ''
	}
}

/** Gap between the input and the open list, and the list's margin to the viewport edge (px). */
const LIST_GAP = 3
const VIEWPORT_MARGIN = 8
/** Below this much room under the input, the list opens above it when there is more room there (px). */
const MIN_ROOM_BELOW = 200

/**
 * Where the open list and preview go: viewport coordinates of the combobox,
 * as custom properties of the list and preview, which sit in the top layer
 * (`popover`) so no ancestor's overflow clips them.
 */
function anchorStyle(root: HTMLElement): JSX.CSSProperties {
	const rect = root.getBoundingClientRect()
	const below = window.innerHeight - rect.bottom - LIST_GAP - VIEWPORT_MARGIN
	const above = rect.top - LIST_GAP - VIEWPORT_MARGIN
	const up = below < MIN_ROOM_BELOW && above > below
	return {
		'--combobox-anchor-left': `${rect.left}px`,
		'--combobox-anchor-right': `${rect.right}px`,
		'--combobox-anchor-width': `${rect.width}px`,
		'--combobox-list-top': up ? 'auto' : `${rect.bottom + LIST_GAP}px`,
		'--combobox-list-bottom': up ? `${window.innerHeight - rect.top + LIST_GAP}px` : 'auto',
		// A list wider than the input shifts left to end here at the latest.
		'--combobox-list-max-right': `${Math.max(rect.right, document.documentElement.clientWidth - VIEWPORT_MARGIN)}px`,
		'--combobox-list-room': `${Math.max(up ? above : below, 0)}px`,
	}
}

/** Distance of the preview from the combobox or list, as in the CSS. */
const PREVIEW_GAP = 6.4
/** Space the preview keeps to the viewport's edges. */
const PREVIEW_MARGIN = 8

/**
 * Where the preview goes: right of the combobox and its list, which may be
 * wider, else left of them, else past the list, else on the combobox's other side.
 */
function previewStyle(
	root: HTMLElement,
	list: HTMLElement | undefined,
	preview: HTMLElement,
): JSX.CSSProperties {
	const rect = root.getBoundingClientRect()
	const { offsetWidth: width, offsetHeight: height } = preview
	const maxLeft = window.innerWidth - PREVIEW_MARGIN - width
	const maxTop = window.innerHeight - PREVIEW_MARGIN - height
	const listRect = list?.getBoundingClientRect() ?? rect
	const after = Math.max(rect.right, listRect.right) + PREVIEW_GAP
	if (after <= maxLeft) return { '--combobox-preview-left': `${after}px` }
	const before = Math.min(rect.left, listRect.left) - PREVIEW_GAP - width
	if (before >= PREVIEW_MARGIN) return { '--combobox-preview-left': `${before}px` }

	const below = Math.max(rect.bottom, listRect.bottom) + PREVIEW_GAP
	const above = Math.min(rect.top, listRect.top) - PREVIEW_GAP - height
	const up = listRect.top < rect.top
	const fits = (top: number): boolean => top >= PREVIEW_MARGIN && top <= maxTop
	const top = (up ? [above, below] : [below, above]).find(fits) ?? (up ? above : below)
	return {
		'--combobox-preview-left': `${Math.max(Math.min(rect.left, maxLeft), PREVIEW_MARGIN)}px`,
		'--combobox-preview-top': `${Math.max(Math.min(top, maxTop), PREVIEW_MARGIN)}px`,
		'--combobox-preview-bottom': 'auto',
	}
}

/** Puts `el` in the top layer, where browsers support popovers. */
function showInTopLayer(el: HTMLElement | undefined): void {
	if (el?.isConnected && typeof el.showPopover === 'function' && !el.matches(':popover-open')) {
		el.showPopover()
	}
}

/** The detail cells of an option, one per column. */
function detailsOf(option: ComboboxOption | undefined): readonly ComboboxDetail[] {
	const detail = option?.detail
	return detail === undefined ? [] : Array.isArray(detail) ? detail : [detail as ComboboxDetail]
}

function detailText(detail: ComboboxDetail | undefined): string {
	return detail === undefined ? '' : typeof detail === 'string' ? detail : detail.text
}

/** One detail cell: its glyph, if any, and its text. */
function DetailCell(props: { detail: ComboboxDetail | undefined; class: string }): JSX.Element {
	const icon = (): ComboboxIcon | undefined =>
		typeof props.detail === 'object' ? props.detail.icon : undefined
	return (
		<span class={props.class}>
			<Show when={detailText(props.detail) !== '' && icon()}>
				{(glyph) => (
					<span class="combobox-detail-icon" aria-hidden="true">
						<Dynamic component={glyph()} size={12} />
					</span>
				)}
			</Show>
			{detailText(props.detail)}
		</span>
	)
}

/** Icon component rendered before an option label, e.g. one from `@tabler/icons-solidjs`. */
export type ComboboxIcon = Component<{ size?: number }>

/** Text of a detail column, optionally with a glyph before it. */
export type ComboboxDetail = string | { text: string; icon?: ComboboxIcon }

/** One `Combobox` entry. */
export interface ComboboxOption {
	value: number | string
	label: string
	/**
	 * Secondary text (e.g. the manufacturer), shown muted in a column after the
	 * labels. Several texts line up in one column each; `''` leaves a cell empty.
	 * A `{ text, icon }` cell shows a glyph before its text.
	 */
	detail?: ComboboxDetail | readonly ComboboxDetail[]
	/** Glyph shown before the label, in the list and in the closed input. */
	icon?: ComboboxIcon
	/** Rendered in a panel beside the open list while this option is highlighted. */
	preview?: Component
	/** Listed but can't be picked; the arrow keys skip it. */
	disabled?: boolean
}

/** Props shared by `Combobox` and `MultiCombobox`. */
export interface ComboboxBaseProps {
	/** Input id, for pairing with an external `<label for>`. Generated when omitted. */
	id?: string
	options: ComboboxOption[]
	/**
	 * Submits the value with forms under this name. A `MultiCombobox` submits one
	 * entry per value.
	 */
	name?: string
	required?: boolean
	disabled?: boolean
	/** Marks the input as invalid; link the error text with `describedBy`. */
	invalid?: boolean
	autofocus?: boolean
	ariaLabel?: string
	describedBy?: string
	/** Called whenever the list opens, e.g. to refetch the options. */
	onOpen?: () => unknown
	/**
	 * Searches elsewhere, e.g. on a server: receives the trimmed search text once
	 * typing pauses, and `''` when it is cleared, too short or the list closes.
	 * Update `options` with the matches; they are no longer filtered here.
	 */
	onSearch?: (query: string) => void
	/** Pause in typing before `onSearch`, in ms. Defaults to 200. */
	searchDebounce?: number
	/** Shorter texts are not searched and show `minSearchLabel`. Defaults to 0. */
	minSearchLength?: number
	/** Defaults to `Type at least <n> characters`. */
	minSearchLabel?: string
	/** Shows `loadingLabel` in place of the options. */
	loading?: boolean
	/** Defaults to `Searching…`. */
	loadingLabel?: string
	/** Shown in the list in place of the options, e.g. when a search failed. */
	error?: string
	/**
	 * Selected options that `options` may lack, so their labels show. Options
	 * picked from an `onSearch` result are remembered without it.
	 */
	selectedOptions?: readonly ComboboxOption[]
	/** Pins an "Add …" entry at the end of the list; receives the trimmed search text. */
	onAdd?: (query: string) => void
	/** Text of the pinned add entry. Defaults to `Add`. */
	addLabel?: string
	/**
	 * Placeholder while nothing is selected; defaults to `emptyLabel`. Pass `''`
	 * for a blank input while still listing the empty entry.
	 */
	placeholder?: string
	/** Placeholder while open and nothing is selected. Defaults to `Search`. */
	searchLabel?: string
	/** Shown when no option matches the search. Defaults to `No matching objects`. */
	noMatchesLabel?: string
	/**
	 * Float option previews at the mouse cursor while the pointer moves over the
	 * list. Keyboard navigation returns them to their place beside the list.
	 */
	previewAtCursor?: boolean
	class?: string
}

export interface ComboboxProps extends ComboboxBaseProps {
	/** Selected option value as a string; `''` means nothing (or the empty entry) is selected. */
	value: string
	/** Omitted on read-only comboboxes. */
	onChange?: (value: string) => void
	/**
	 * Called when the selected option is picked again, which does not call
	 * `onChange`. Tab does so only after typing or arrowing to it.
	 */
	onReselect?: () => void
	/** Label of the empty (`''`) first entry; omit for no empty choice. */
	emptyLabel?: string
	/**
	 * Any text is the value; the options are suggestions. Typing calls
	 * `onChange` with the text, picking a suggestion with its value.
	 */
	freeText?: boolean
	/**
	 * Gives every option but the empty entry a delete button; the Delete key does
	 * the same for the highlighted one. Closes the list and passes the option's
	 * value; confirming and removing the option are up to you.
	 */
	onDeleteOption?: (value: string) => void
	/** Tooltip of an option's delete button. Defaults to `Delete <label>`. */
	deleteOptionLabel?: (label: string) => string
}

export interface MultiComboboxProps extends ComboboxBaseProps {
	/** Selected option values as strings, in the order they were picked. */
	values: string[]
	/** Omitted on read-only comboboxes. */
	onChange?: (values: string[]) => void
	/** Accessible name of a chip's remove button. Defaults to `Remove <label>`. */
	removeLabel?: (label: string) => string
	/** Chips can be dragged into a new order, which `onChange` receives. */
	sortable?: boolean
	/** Rendered at the start of a chip, e.g. a marker on the first one. */
	chipStart?: (value: string, index: number) => JSX.Element
}

/** Internal props: single mode passes `value`, multi mode `multiple` and `values`. */
interface ComboboxCoreProps extends ComboboxBaseProps {
	multiple?: boolean
	value: string
	values?: string[]
	/** Single mode: the new value. Multi mode: the value to add. */
	onChange?: (value: string) => void
	onRemove?: (value: string) => void
	onReorder?: (values: string[]) => void
	onReselect?: () => void
	emptyLabel?: string
	freeText?: boolean
	onDeleteOption?: (value: string) => void
	deleteOptionLabel?: (label: string) => string
	removeLabel?: (label: string) => string
	sortable?: boolean
	chipStart?: (value: string, index: number) => JSX.Element
}

/**
 * Searchable dropdown of `options`, with an optional leading empty choice.
 * A text combobox: typing filters the options by label and detail, arrow keys
 * move the highlight (wrapping around), Enter picks it, Tab picks it and moves
 * focus on, Escape closes. The input shows the selected label while closed;
 * the value sits in `data-value`. With `freeText`, the typed text is the
 * value and nothing is highlighted until arrowed to, so Enter keeps the text.
 */
export function Combobox(props: ComboboxProps): JSX.Element {
	return ComboboxCore(props)
}

/**
 * Searchable multi-select: the picked options show as removable chips inside
 * the control, in front of the search input. Picking keeps the list open for
 * the next choice and leaves picked options out of it; Backspace in the empty
 * input removes the last chip. Keys otherwise work as in `Combobox`, except
 * that Tab adds the highlight only when it was typed or arrowed to since the
 * last pick; otherwise it just closes the list.
 */
export function MultiCombobox(props: MultiComboboxProps): JSX.Element {
	const [local, rest] = splitProps(props, ['values', 'onChange'])
	return (
		<ComboboxCore
			{...rest}
			multiple
			value=""
			values={local.values}
			onChange={
				local.onChange ? (value) => local.onChange?.([...local.values, value]) : undefined
			}
			onRemove={(value) => local.onChange?.(local.values.filter((v) => v !== value))}
			onReorder={local.onChange}
		/>
	)
}

function ComboboxCore(props: ComboboxCoreProps): JSX.Element {
	// Fixed per instance: the two modes render different markup.
	const multiple = props.multiple === true
	const freeText = !multiple && props.freeText === true
	let root: HTMLDivElement | undefined
	let input: HTMLInputElement | undefined
	let list: HTMLDivElement | undefined
	let previewPanel: HTMLDivElement | undefined
	const fallbackId = createUniqueId()
	const id = (): string => props.id ?? fallbackId
	const listId = (): string => `${id()}-listbox`
	const optionId = (index: number): string => `${id()}-option-${index}`
	const [open, setOpen] = createSignal(false)
	const [query, setQuery] = createSignal('')
	// -1: nothing highlighted (free text before arrowing).
	const [active, setActive] = createSignal(0)
	// Free text: the list filters only once the user typed since opening.
	const [typed, setTyped] = createSignal(false)
	// Whether the user typed or arrowed to the highlight since the last pick:
	// a multi-select stays open after picks, so Tab only adds a chosen option.
	let chosen = false
	// Last pointer position over the list; cleared by keyboard navigation.
	const [cursor, setCursor] = createSignal<{ x: number; y: number }>()
	const isActive = createSelector(active)
	const isSelected = createSelector(() => props.value)

	// Chip order while a chip is dragged; committed on drop.
	const [dragOrder, setDragOrder] = createSignal<string[]>()
	const [dragged, setDragged] = createSignal<string>()
	const values = (): string[] => dragOrder() ?? props.values ?? []
	const choices = createMemo((): ComboboxOption[] => {
		if (!open()) return []
		if (multiple) {
			// Dragging changes chip order, but leaves the set of available options intact.
			const picked = new Set(props.values)
			if (!picked.size) return props.options
			return props.options.filter((o) => !picked.has(String(o.value)))
		}
		return props.emptyLabel === undefined || freeText
			? props.options
			: [{ value: '', label: props.emptyLabel }, ...props.options]
	})
	// Track selection presence separately so switching values reuses the index.
	const hasSelection = createMemo(() => (multiple ? values().length > 0 : props.value !== ''))
	// Options picked from search results, which later results may lack.
	const pickedOptions = new Map<string, ComboboxOption>()
	const optionsByValue = createMemo(() => {
		if (!hasSelection()) return undefined
		const index = new Map(pickedOptions)
		for (const option of props.selectedOptions ?? []) index.set(String(option.value), option)
		for (const option of props.options) index.set(String(option.value), option)
		return index
	})
	const optionOf = (value: string): ComboboxOption | undefined => optionsByValue()?.get(value)
	const selected = createMemo(() =>
		multiple || props.value === '' ? undefined : optionOf(props.value),
	)
	const searchText = (): string => (freeText && !typed() ? '' : query().trim())
	// Typed, but not passed to `onSearch` yet: the options belong to an older text.
	const [searchPending, setSearchPending] = createSignal(false)
	const searching = (): boolean => searchPending() || props.loading === true
	const tooShort = (): boolean =>
		props.onSearch !== undefined && searchText().length < (props.minSearchLength ?? 0)
	/** Stands in for the options while there are none to pick from. */
	const notice = createMemo((): string | undefined => {
		if (tooShort()) {
			return props.minSearchLabel ?? `Type at least ${props.minSearchLength} characters`
		}
		return searching() ? (props.loadingLabel ?? 'Searching…') : props.error || undefined
	})
	const filtered = createMemo((): ComboboxOption[] => {
		const needle = searchText().toLowerCase()
		if (notice() !== undefined) {
			return needle === '' ? choices().filter((o) => o.value === '') : []
		}
		if (props.onSearch) {
			return needle === '' ? choices() : choices().filter((o) => o.value !== '')
		}
		return needle === ''
			? choices()
			: choices().filter(
					(o) =>
						o.label.toLowerCase().includes(needle) ||
						detailsOf(o).some((d) => detailText(d).toLowerCase().includes(needle)),
				)
	})
	// Share column indices across rows and avoid spreading large option lists into Math.max.
	const detailColumns = createMemo(() => {
		let count = 0
		if (open()) {
			for (const option of props.options) count = Math.max(count, detailsOf(option).length)
		}
		return Array.from({ length: count }, (_, i) => i)
	})
	const hasDetail = (): boolean => detailColumns().length > 0
	const selectedDetails = createMemo(() =>
		detailsOf(selected()).filter((d) => detailText(d) !== ''),
	)
	// The add entry follows the filtered options in the arrow-key cycle.
	const addIndex = (): number => filtered().length
	const count = (): number => filtered().length + (props.onAdd ? 1 : 0)
	// Free text needs no "no matches" note: any text is fine.
	const pickable = (index: number): boolean =>
		(props.onAdd !== undefined && index === addIndex()) ||
		(index in filtered() && !filtered()[index]?.disabled)
	/** The first pickable entry from `index` on, else the last one before it, else `index`. */
	function nearestPickable(index: number): number {
		for (let i = index; i < count(); i++) if (pickable(i)) return i
		for (let i = index - 1; i >= 0; i--) if (pickable(i)) return i
		return index
	}
	const listShown = (): boolean => open() && (!freeText || count() > 0)
	const editable = (): boolean => !props.disabled && props.onChange !== undefined
	// The add entry has no option, so it never has a preview.
	const activePreview = (): Component | undefined => filtered()[active()]?.preview
	// Viewport position of the combobox while open, for the top-layer list.
	const [anchor, setAnchor] = createSignal<JSX.CSSProperties>({})
	const place = (): void => {
		if (root) setAnchor(anchorStyle(root))
	}

	onMount(() => {
		if (props.autofocus === true) {
			input?.focus()
		}
	})

	createEffect(() => {
		if (!open()) {
			return
		}
		// Follow the input while anything around it scrolls or the window resizes;
		// the list's own scrolling doesn't move it.
		const onScroll = (e: Event): void => {
			if (!(e.target instanceof Node && list?.contains(e.target))) place()
		}
		window.addEventListener('scroll', onScroll, { capture: true, passive: true })
		window.addEventListener('resize', place)
		onCleanup(() => {
			window.removeEventListener('scroll', onScroll, { capture: true })
			window.removeEventListener('resize', place)
		})
	})

	createEffect(() => {
		// The list and preview render into the top layer once they are in the document.
		if (listShown()) showInTopLayer(list)
		if (open() && activePreview()) showInTopLayer(previewPanel)
	})

	const [previewPlace, setPreviewPlace] = createSignal<JSX.CSSProperties>({})
	createEffect(() => {
		if (!open() || !activePreview() || !previewPanel) return
		const panel = previewPanel
		const update = (): void => {
			if (root) setPreviewPlace(previewStyle(root, list, panel))
		}
		// Again whenever the combobox moves, or the list or preview changes size,
		// e.g. on search or once a preview's image has loaded.
		createEffect(on(anchor, update))
		const observer = new ResizeObserver(update)
		observer.observe(panel)
		if (list) observer.observe(list)
		onCleanup(() => observer.disconnect())
	})

	createEffect(() => {
		// Keep the highlighted option visible while arrowing through a long list.
		if (open()) {
			list?.querySelector(`[data-index="${active()}"]`)?.scrollIntoView({ block: 'nearest' })
		}
	})

	let searchTimer: ReturnType<typeof setTimeout> | undefined
	// The text `options` were last asked for.
	let searched = ''
	onCleanup(() => clearTimeout(searchTimer))

	/** Passes `text` to `onSearch`: at once to reset the options, else after the pause. */
	function search(text: string): void {
		if (!props.onSearch) return
		clearTimeout(searchTimer)
		const next = text.length < (props.minSearchLength ?? 0) ? '' : text
		const run = (): void => {
			batch(() => {
				setSearchPending(false)
				if (next === searched) return
				searched = next
				props.onSearch?.(next)
			})
		}
		if (next === '' || next === searched) {
			run()
			return
		}
		setSearchPending(true)
		searchTimer = setTimeout(run, props.searchDebounce ?? 200)
	}

	// Every opening starts with an empty search.
	createEffect(on(open, (isOpen) => !isOpen && search(''), { defer: true }))

	/** The entry highlighted before any arrowing; none if the list lacks the selected one. */
	function initialActive(): number {
		if (searchText() !== '' || props.value === '') return freeText ? -1 : nearestPickable(0)
		return filtered().findIndex((o) => String(o.value) === props.value)
	}
	// Results replace the whole list, so the highlight starts over.
	createEffect(
		on(
			searching,
			(busy) => {
				if (!busy && open()) setActive(initialActive())
			},
			{ defer: true },
		),
	)

	function show(): void {
		if (open() || !editable()) {
			return
		}
		place()
		chosen = false
		batch(() => {
			setQuery(freeText ? props.value : '')
			setTyped(false)
			setCursor(undefined)
			setOpen(true)
			setActive(initialActive())
		})
		void props.onOpen?.()
	}

	function pick(index: number, reselect = true): void {
		if (props.onAdd && index === addIndex()) {
			setOpen(false)
			props.onAdd(query().trim())
			return
		}
		const option = filtered()[index]
		// Enter on a selected option that is disabled still closes the list.
		if (option?.disabled && (multiple || String(option.value) !== props.value)) {
			return
		}
		if (props.onSearch && option) pickedOptions.set(String(option.value), option)
		if (multiple) {
			// Stay open for the next pick; the picked option leaves the list.
			if (option) {
				chosen = false
				setQuery('')
				props.onChange?.(String(option.value))
				search('')
				setActive(nearestPickable(Math.min(index, Math.max(count() - 1, 0))))
			}
			return
		}
		setOpen(false)
		if (!option) return
		if (String(option.value) !== props.value) props.onChange?.(String(option.value))
		else if (reselect && !option.disabled) props.onReselect?.()
	}

	const deletable = (option: ComboboxOption | undefined): option is ComboboxOption =>
		props.onDeleteOption !== undefined &&
		editable() &&
		option !== undefined &&
		option.value !== ''

	function deleteOption(option: ComboboxOption): void {
		setOpen(false)
		props.onDeleteOption?.(String(option.value))
	}

	function remove(value: string): void {
		props.onRemove?.(value)
		setActive((current) => nearestPickable(Math.min(current, Math.max(count() - 1, 0))))
	}

	function step(delta: number): void {
		const total = count()
		if (!open()) {
			show()
		} else if (total > 0) {
			// From no highlight, down starts at the first entry, up at the last.
			let index = active() < 0 ? (delta > 0 ? -1 : 0) : active()
			for (let tries = 0; tries < total; tries++) {
				index = wrapIndex(index + delta, total)
				if (pickable(index)) {
					setActive(index)
					return
				}
			}
		}
	}

	function onKeyDown(e: KeyboardEvent): void {
		// Keys that drive an input method (e.g. Enter accepting a Japanese word) aren't ours.
		if (e.isComposing) return
		if (multiple && e.key === 'Backspace' && editable() && query() === '') {
			const last = values().at(-1)
			if (last !== undefined) {
				e.preventDefault()
				remove(last)
			}
			return
		}
		if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
			// As in a native select: open or close without moving the highlight.
			e.preventDefault()
			if (e.key === 'ArrowDown') show()
			else setOpen(false)
			return
		}
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault()
			setCursor(undefined)
			// Opening the list highlights nothing new; only moving within it chooses.
			chosen = open()
			step(e.key === 'ArrowDown' ? 1 : -1)
			return
		}
		if (!open()) {
			return
		}
		if (e.key === 'Delete' && input?.selectionStart === input?.value.length) {
			// Elsewhere in the search text, the key deletes the next character.
			const option = filtered()[active()]
			if (!deletable(option)) return
			e.preventDefault()
			deleteOption(option)
			return
		}
		// With search text, Home and End move the caret in it instead.
		if ((e.key === 'Home' || e.key === 'End') && query() === '') {
			e.preventDefault()
			if (count() === 0) return
			setCursor(undefined)
			chosen = true
			setActive(nearestPickable(e.key === 'Home' ? 0 : count() - 1))
		} else if (e.key === 'Enter') {
			if (active() < 0) {
				// Keep the value; free text lets the form submit.
				if (!freeText) e.preventDefault()
				setOpen(false)
				return
			}
			e.preventDefault()
			// The highlight would be the add entry, until the results arrive.
			if (!searching()) pick(active())
		} else if (e.key === 'Tab') {
			if (active() < 0 || searching()) {
				setOpen(false)
				return
			}
			// Like Enter, but focus moves on to the next field. The add entry
			// navigates away, so Tab just closes the list there.
			if (props.onAdd && active() === addIndex()) {
				setOpen(false)
				return
			}
			if (!multiple || chosen) {
				pick(active(), chosen)
			}
			setOpen(false)
		} else if (e.key === 'Escape') {
			e.preventDefault()
			e.stopPropagation()
			setOpen(false)
		}
	}

	const placeholder = (): string | undefined => {
		if (multiple) {
			if (values().length > 0) return undefined
			return open() ? (props.searchLabel ?? 'Search') : props.placeholder
		}
		if (freeText) {
			return props.placeholder
		}
		// An explicit placeholder replaces the empty entry's label as the hint.
		const hint = props.placeholder ?? props.emptyLabel
		return open() ? (selected()?.label ?? hint ?? props.searchLabel ?? 'Search') : hint
	}

	function optionRow(option: ComboboxOption, index: () => number): JSX.Element {
		return (
			// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- The input handles keyboard selection via aria-activedescendant.
			<div
				id={optionId(index())}
				data-index={index()}
				role="option"
				aria-selected={!multiple && isSelected(String(option.value))}
				aria-disabled={option.disabled || undefined}
				classList={{
					'combobox-option': true,
					'combobox-option-disabled': option.disabled === true,
					'combobox-option-active': isActive(index()),
					'combobox-option-empty': option.value === '',
					'combobox-option-deletable': deletable(option),
				}}
				// Keep focus in the input so blur doesn't close the list first.
				onMouseDown={(e) => e.preventDefault()}
				onMouseMove={() => {
					if (!option.disabled) setActive(index())
				}}
				onClick={() => pick(index())}
			>
				<span class="combobox-option-label">
					<Show when={option.icon}>
						{(icon) => (
							<span class="combobox-option-icon" aria-hidden="true">
								<Dynamic component={icon()} size={14} />
							</span>
						)}
					</Show>
					{option.label}
				</span>
				<Show when={hasDetail()}>
					<For each={detailColumns()}>
						{(column) => (
							<DetailCell
								detail={detailsOf(option)[column]}
								class="combobox-detail"
							/>
						)}
					</For>
				</Show>
				<Show when={deletable(option)}>
					{/* Options can't contain controls for assistive technology: it has the Delete key. */}
					<button
						type="button"
						class="combobox-option-delete"
						tabIndex={-1}
						aria-hidden="true"
						title={props.deleteOptionLabel?.(option.label) ?? `Delete ${option.label}`}
						onClick={(e) => {
							e.stopPropagation()
							deleteOption(option)
						}}
					>
						<IconTrash size={14} aria-hidden="true" />
					</button>
				</Show>
			</div>
		)
	}

	function addRow(): JSX.Element {
		return (
			// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus -- The input handles keyboard selection via aria-activedescendant.
			<div
				id={optionId(addIndex())}
				data-index={addIndex()}
				role="option"
				aria-selected={false}
				classList={{
					'combobox-option': true,
					'combobox-option-add': true,
					'combobox-option-active': isActive(addIndex()),
				}}
				onMouseDown={(e) => e.preventDefault()}
				onMouseMove={() => setActive(addIndex())}
				onClick={() => pick(addIndex())}
			>
				<IconPlus size={14} aria-hidden="true" />
				{props.addLabel ?? 'Add'}
			</div>
		)
	}

	const field = (
		<input
			id={id()}
			ref={input}
			class="combobox-input"
			role="combobox"
			aria-expanded={listShown()}
			aria-controls={listId()}
			aria-autocomplete="list"
			aria-activedescendant={
				listShown() && active() >= 0 && count() > 0 ? optionId(active()) : undefined
			}
			aria-label={props.ariaLabel}
			aria-describedby={props.describedBy}
			aria-invalid={props.invalid || undefined}
			aria-keyshortcuts={props.onDeleteOption && editable() ? 'Delete' : undefined}
			autocomplete="off"
			// The chips, not the search text, satisfy a required multi-select.
			required={props.required && (!multiple || values().length === 0)}
			disabled={props.disabled}
			readOnly={props.onChange === undefined}
			data-value={multiple ? undefined : props.value}
			placeholder={placeholder()}
			value={
				open()
					? query()
					: multiple
						? ''
						: freeText
							? (selected()?.label ?? props.value)
							: (selected()?.label ?? '')
			}
			onClick={show}
			onInput={(e) => {
				// Apply the first search before rendering the list, even when typing opens it.
				const text = e.currentTarget.value
				batch(() => {
					show()
					setQuery(text)
					chosen = text.trim() !== ''
					if (freeText) setTyped(true)
					setActive(freeText ? -1 : initialActive())
				})
				if (freeText) props.onChange?.(text)
				search(text.trim())
			}}
			onKeyDown={onKeyDown}
			onBlur={() => setOpen(false)}
		/>
	)

	const sortable = (): boolean => props.sortable === true && editable()

	/** Moves the dragged chip before or after `target`, by the pointer's side of it. */
	function dragOver(e: DragEvent, target: string): void {
		const value = dragged()
		if (value === undefined) {
			return
		}
		e.preventDefault()
		if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
		if (value === target) {
			return
		}
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
		const after = e.clientX > rect.left + rect.width / 2
		const order = values().filter((v) => v !== value)
		const index = order.indexOf(target) + (after ? 1 : 0)
		order.splice(index, 0, value)
		if (order.some((v, i) => v !== values()[i])) {
			setDragOrder(order)
		}
	}

	/**
	 * Commits the order shown on a drop inside the control. Not read from
	 * `dragend`: Chrome reports `dropEffect` `none` there once the dragged chip
	 * moved in the DOM, and may not fire it at all on a moved source.
	 */
	function drop(e: DragEvent): void {
		const order = dragOrder()
		if (dragged() === undefined || order === undefined) {
			return
		}
		e.preventDefault()
		const before = props.values ?? []
		setDragged(undefined)
		setDragOrder(undefined)
		if (order.some((v, i) => v !== before[i])) {
			props.onReorder?.(order)
		}
	}

	/** A drag that ends without a drop (Escape, released elsewhere) reverts. */
	function endDrag(): void {
		setDragged(undefined)
		setDragOrder(undefined)
	}

	function chip(value: string, index: () => number): JSX.Element {
		const label = (): string => optionOf(value)?.label ?? value
		return (
			<li
				class="combobox-chip"
				classList={{
					'combobox-chip-sortable': sortable(),
					'combobox-chip-dragged': dragged() === value,
				}}
				draggable={sortable()}
				onDragStart={(e) => {
					setDragged(value)
					setDragOrder(props.values ?? [])
					if (e.dataTransfer) {
						e.dataTransfer.effectAllowed = 'move'
						e.dataTransfer.setData('text/plain', label())
					}
				}}
				onDragOver={(e) => dragOver(e, value)}
				onDragEnd={endDrag}
			>
				{props.chipStart?.(value, index())}
				<Show when={optionOf(value)?.icon}>
					{(icon) => (
						<span class="combobox-chip-icon" aria-hidden="true">
							<Dynamic component={icon()} size={12} />
						</span>
					)}
				</Show>
				{label()}
				<For each={detailsOf(optionOf(value)).filter((d) => detailText(d) !== '')}>
					{(detail) => <DetailCell detail={detail} class="combobox-chip-detail" />}
				</For>
				<Show when={editable()}>
					<button
						type="button"
						class="combobox-chip-remove"
						aria-label={props.removeLabel?.(label()) ?? `Remove ${label()}`}
						draggable={false}
						// Keep focus (and an open list) where it is.
						onMouseDown={(e) => e.preventDefault()}
						onClick={(e) => {
							e.stopPropagation()
							remove(value)
						}}
					>
						<IconX size={12} aria-hidden="true" />
					</button>
				</Show>
			</li>
		)
	}

	/** Multi mode: chips and the search input share one bordered box. */
	function control(): JSX.Element {
		return (
			// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Clicks forward to the input, which handles the keyboard.
			<div
				class="combobox-control"
				classList={{ 'combobox-control-disabled': props.disabled === true }}
				// Outside the input, keep focus where it is instead of blurring it.
				// Sortable chips need the default action to start a drag.
				onMouseDown={(e) => {
					const onChip =
						sortable() &&
						e.target instanceof Element &&
						e.target.closest('.combobox-chip')
					if (e.target !== input && !onChip) e.preventDefault()
				}}
				onClick={() => {
					input?.focus()
					show()
				}}
				// Dropping between chips keeps the order shown last. Drops on chips
				// bubble up here.
				onDragOver={(e) => {
					if (dragged() !== undefined) e.preventDefault()
				}}
				onDrop={drop}
			>
				<Show when={values().length > 0}>
					<ul class="combobox-chips">
						<For each={values()}>{chip}</For>
					</ul>
				</Show>
				{field}
			</div>
		)
	}

	const cursorPreview = (): { x: number; y: number } | undefined =>
		props.previewAtCursor === true ? cursor() : undefined

	function listbox(): JSX.Element {
		return (
			// eslint-disable-next-line jsx-a11y/interactive-supports-focus -- Focus stays on the combobox input.
			<div
				class="combobox-list"
				classList={{ 'combobox-list-detail': hasDetail() }}
				// The last detail column takes the remaining width, as in the CSS.
				style={{
					...anchor(),
					...(detailColumns().length > 1
						? {
								'grid-template-columns': `repeat(${detailColumns().length}, minmax(3rem, max-content)) minmax(5rem, 1fr)`,
							}
						: {}),
				}}
				id={listId()}
				ref={list}
				popover="manual"
				role="listbox"
				aria-busy={searching() || undefined}
				onMouseMove={(e) => {
					titleTruncatedCell(e)
					if (props.previewAtCursor === true) {
						setCursor({ x: e.clientX, y: e.clientY })
					}
				}}
			>
				<For each={filtered()}>{optionRow}</For>
				<Show when={notice() !== undefined || filtered().length === 0}>
					<div class="combobox-empty">
						{notice() ?? props.noMatchesLabel ?? 'No matching objects'}
					</div>
				</Show>
				<Show when={props.onAdd}>{addRow()}</Show>
			</div>
		)
	}

	return (
		<div
			ref={root}
			// `multiple` never changes, so it goes in `class`: a reactive `class`
			// would wipe a static `classList` entry.
			class={cx('combobox', multiple && 'combobox-multiple', props.class)}
			classList={{
				'combobox-open': open(),
				'combobox-with-detail': !open() && selectedDetails().length > 0,
				'combobox-with-icon': !open() && selected()?.icon !== undefined,
			}}
			// The closed value can be cut off too: its full text becomes the tooltip.
			onMouseEnter={(e) => {
				const root = e.currentTarget
				const option = selected()
				const cut =
					!open() &&
					option !== undefined &&
					[...root.querySelectorAll(':scope > .combobox-value > *, :scope input')].some(
						isTruncated,
					)
				root.title = cut
					? [option.label, ...selectedDetails().map(detailText)].join(' · ')
					: ''
			}}
		>
			{multiple ? control() : field}
			<Show when={!open() && selected()?.icon}>
				{(icon) => (
					<span class="combobox-icon" aria-hidden="true">
						<Dynamic component={icon()} size={14} />
					</span>
				)}
			</Show>
			<Show when={!open() && selectedDetails().length > 0}>
				<span class="combobox-value" aria-hidden="true">
					<span class="combobox-option-label">{selected()?.label}</span>
					<For each={selectedDetails()}>
						{(detail) => <DetailCell detail={detail} class="combobox-detail" />}
					</For>
				</span>
			</Show>
			<IconChevronDown class="combobox-chevron" size={16} aria-hidden="true" />
			<Show when={props.name}>
				{(name) => (
					<For each={multiple ? props.values : [props.value]}>
						{(value) => (
							<input
								type="hidden"
								name={name()}
								value={value}
								disabled={props.disabled}
							/>
						)}
					</For>
				)}
			</Show>
			<Show when={listShown()}>{listbox()}</Show>
			<Show when={open() && activePreview()}>
				{(preview) => (
					<div
						ref={previewPanel}
						popover="manual"
						class="combobox-preview"
						classList={{ 'combobox-preview-cursor': cursorPreview() !== undefined }}
						style={{
							...anchor(),
							...previewPlace(),
							...(cursorPreview()
								? {
										'--combobox-cursor-x': `${cursorPreview()?.x}px`,
										'--combobox-cursor-y': `${cursorPreview()?.y}px`,
									}
								: {}),
						}}
						aria-hidden="true"
					>
						<Dynamic component={preview()} />
					</div>
				)}
			</Show>
		</div>
	)
}
