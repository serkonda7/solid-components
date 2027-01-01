import { IconSearch } from '@tabler/icons-solidjs'
import type { JSX } from 'solid-js'
import { onMount, Show } from 'solid-js'
import { listenOnDocument } from '../utils'
import type { FilterState } from './state'

export interface FilterSearchProps<TRow> {
	state: FilterState<TRow>
	/**
	 * Key that focuses the search from anywhere on the page, unless typing in
	 * another field. Defaults to `/`; `false` disables the shortcut and its hint.
	 */
	shortcut?: string | false
	ref?: (input: HTMLInputElement) => void
	/** Called when the user types, before the search is applied. */
	onInput?: (text: string) => void
	/** Called on Tab (without Shift); `preventDefault` to move the focus yourself. */
	onTab?: (event: KeyboardEvent) => void
}

/** The quick search box. */
export function FilterSearch<TRow>(props: FilterSearchProps<TRow>): JSX.Element {
	let searchBox: HTMLInputElement | undefined
	const shortcut = (): string | false => props.shortcut ?? '/'

	function onKeyDown(e: KeyboardEvent): void {
		const key = shortcut()
		if (key === false || !searchBox?.isConnected || e.defaultPrevented) return
		if (e.ctrlKey || e.metaKey || e.altKey || e.key !== key) return
		if (isEditable(e.target)) return
		// Leave an open dialog's keys alone unless the search is inside it.
		const dialog = document.querySelector('dialog[open]')
		if (dialog && !dialog.contains(searchBox)) return
		e.preventDefault()
		searchBox.focus()
		searchBox.select()
	}

	onMount(() => listenOnDocument('keydown', onKeyDown))

	return (
		<div class="filter-table-search">
			<IconSearch class="filter-table-search-icon" size={16} aria-hidden="true" />
			<input
				ref={(el) => {
					searchBox = el
					props.ref?.(el)
				}}
				type="search"
				class="filter-table-input"
				aria-label={props.state.labels.quickSearch}
				aria-keyshortcuts={shortcut() || undefined}
				placeholder={props.state.labels.quickSearch}
				value={props.state.search.text()}
				onInput={(e) => {
					props.onInput?.(e.currentTarget.value)
					props.state.search.input(e.currentTarget.value)
				}}
				onKeyDown={(e) => {
					if (e.key === 'Enter') props.state.search.submit()
					if (e.key === 'Escape' && !props.state.search.text()) e.currentTarget.blur()
					if (e.key === 'Tab' && !e.shiftKey) props.onTab?.(e)
				}}
			/>
			<Show when={!props.state.search.text() && shortcut()}>
				{(key) => (
					<kbd class="filter-table-search-shortcut">
						{props.state.labels.quickSearchShortcut ?? key()}
					</kbd>
				)}
			</Show>
		</div>
	)
}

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
