import { IconSearch, IconX } from '@tabler/icons-solidjs'
import type { JSX } from 'solid-js'
import { onMount, Show } from 'solid-js'
import { cx, listenOnDocument } from './utils'

export interface SearchBarProps {
	value: string
	onInput: (value: string) => void
	/** Accessible name of the input. Defaults to `Search`. */
	ariaLabel?: string
	/** Defaults to `Search…`. */
	placeholder?: string
	/** Accessible name of the clear button. Defaults to `Clear search`. */
	clearLabel?: string
	/**
	 * Key that focuses the input together with Ctrl/Cmd, from anywhere on the page.
	 * Defaults to `k`; `false` disables the shortcut and its hint.
	 */
	shortcutKey?: string | false
	/** Text of the shortcut hint shown while empty. Defaults to `Ctrl <KEY>`. */
	shortcutLabel?: string
	class?: string
}

/**
 * Search input with a leading icon, a clear button while filled, and a global
 * Ctrl/Cmd+K shortcut that focuses and selects it. While the input is empty a
 * `<kbd>` hint shows the shortcut (hidden on touch devices). Escape clears it.
 */
export function SearchBar(props: SearchBarProps): JSX.Element {
	let input: HTMLInputElement | undefined
	const shortcutKey = (): string | false => props.shortcutKey ?? 'k'
	const keyLabel = (): string => String(shortcutKey()).toUpperCase()
	const hint = (): string => props.shortcutLabel ?? `Ctrl ${keyLabel()}`

	function onKeyDown(e: KeyboardEvent): void {
		const key = shortcutKey()
		if (key === false || !input) return
		if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
		if (e.key.toLowerCase() !== key.toLowerCase()) return
		e.preventDefault()
		input.focus()
		input.select()
	}

	function clear(): void {
		props.onInput('')
		// The clear button unmounts with the text; don't lose focus to the page.
		input?.focus()
	}

	/** Escape clears first; only in an empty input does it reach e.g. an enclosing dialog. */
	function onInputKeyDown(e: KeyboardEvent): void {
		if (e.key !== 'Escape' || e.isComposing || !props.value) return
		e.preventDefault()
		e.stopPropagation()
		clear()
	}

	onMount(() => listenOnDocument('keydown', onKeyDown))

	return (
		<div class={cx('search-bar', props.class)}>
			<IconSearch size={17} class="search-bar-icon" aria-hidden="true" />
			<input
				ref={input}
				class="search-bar-input"
				value={props.value}
				placeholder={props.placeholder ?? 'Search…'}
				aria-label={props.ariaLabel ?? 'Search'}
				aria-keyshortcuts={
					shortcutKey() === false ? undefined : `Control+${keyLabel()} Meta+${keyLabel()}`
				}
				onInput={(e) => props.onInput(e.currentTarget.value)}
				onKeyDown={onInputKeyDown}
			/>
			<Show when={!props.value && shortcutKey() !== false}>
				<kbd class="search-bar-shortcut">{hint()}</kbd>
			</Show>
			<Show when={props.value}>
				<button
					type="button"
					class="search-bar-clear"
					aria-label={props.clearLabel ?? 'Clear search'}
					onClick={clear}
				>
					<IconX size={15} aria-hidden="true" />
				</button>
			</Show>
		</div>
	)
}
