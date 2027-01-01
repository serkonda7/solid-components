import { IconFilter } from '@tabler/icons-solidjs'
import type { Accessor, JSX } from 'solid-js'
import { createSignal, onMount, Show } from 'solid-js'
import { Modal } from '../modal'
import { cx, read } from '../utils'
import { FilterForm } from './form'
import type { FilterState } from './state'

export interface FilterDialogProps<TRow> {
	state: FilterState<TRow>
	/** Rows matching the applied filters, named by the `live` mode's footer button. */
	resultCount?: number | Accessor<number | undefined>
	/** Names of layouts the save form offers to store with a saved filter. */
	layouts?: string[]
	/** Added to the button. */
	class?: string
	/** Hides the button's label on narrow screens; its accessible name stays. */
	iconOnlyOnNarrow?: boolean
}

/** A button that opens the filter form in a modal, for filters without a table. */
export function FilterDialog<TRow>(props: FilterDialogProps<TRow>): JSX.Element {
	const labels = () => props.state.labels
	const live = () => props.state.mode() === 'live'
	const [open, setOpen] = createSignal(false)
	let content: HTMLDivElement | undefined

	function show(button: HTMLButtonElement): void {
		// A search applied later would reset the draft while it is edited.
		props.state.search.flush()
		props.state.resetDraft()
		// Not every browser focuses a clicked button, and closing returns the focus.
		button.focus()
		setOpen(true)
	}

	function close(): void {
		props.state.saved.setNaming(false)
		setOpen(false)
	}

	/** The modal itself would focus its close button. */
	function focusFirstField(el: HTMLDivElement): void {
		content = el
		// Runs after the modal's own `onMount`, which opens the dialog.
		onMount(() => el.querySelector<HTMLInputElement>('input:enabled')?.focus())
	}

	/**
	 * Escape unmounts a field without the `change` event that applies it in `live`
	 * mode; blurring fires it.
	 */
	function commitField(): boolean {
		const focused = document.activeElement
		if (focused instanceof HTMLInputElement && content?.contains(focused)) focused.blur()
		return true
	}

	/** Escape in the save form only closes that, not the dialog too. */
	function keepOpen(event: KeyboardEvent): void {
		if (event.key !== 'Escape' || !(event.target instanceof Element)) return
		if (!event.target.closest('.filter-table-save')) return
		event.preventDefault()
		event.stopPropagation()
	}

	function accessibleName(): string {
		const count = props.state.count()
		return count > 0 ? `${labels().filters} (${count})` : labels().filters
	}

	function footerButton(): JSX.Element {
		const count = () => read(props.resultCount)
		return (
			<button
				type="button"
				class="filter-table-button filter-table-button-primary"
				onClick={() => {
					commitField()
					// An invalid entry would be lost unnoticed.
					if (props.state.commitDraft() === undefined) close()
				}}
			>
				{count() === undefined ? labels().close : labels().showResults(count() ?? 0)}
			</button>
		)
	}

	return (
		<>
			<button
				type="button"
				class={cx(
					'filter-table-button filter-table-dialog-button',
					props.iconOnlyOnNarrow && 'filter-table-dialog-button-compact',
					props.class,
				)}
				aria-haspopup="dialog"
				aria-label={accessibleName()}
				title={props.iconOnlyOnNarrow ? labels().filters : undefined}
				onClick={(e) => show(e.currentTarget)}
			>
				<IconFilter size={16} aria-hidden="true" />
				<span class="filter-table-dialog-label">{labels().filters}</span>
				<Show when={props.state.count() > 0}>
					<span class="filter-table-badge">{props.state.count()}</span>
				</Show>
			</button>
			<Modal
				open={open()}
				onClose={close}
				onBeforeClose={commitField}
				title={labels().filters}
				closeLabel={labels().close}
				class="filter-table-dialog"
				footer={live() ? footerButton() : undefined}
			>
				<div ref={focusFirstField} role="presentation" onKeyDown={keepOpen}>
					<FilterForm
						state={props.state}
						layouts={props.layouts}
						onApply={() => {
							if (!live()) close()
						}}
						onReset={() => {
							if (!live()) close()
						}}
						onSavedFilterDeleted={
							// Without an apply button, `live` mode moves the focus to the footer's.
							live()
								? () =>
										content
											?.closest('dialog')
											?.querySelector<HTMLElement>(
												':scope > .modal-panel > .modal-footer button',
											)
											?.focus()
								: undefined
						}
					/>
				</div>
			</Modal>
		</>
	)
}
