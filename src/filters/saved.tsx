import { IconTrash, IconX } from '@tabler/icons-solidjs'
import type { JSX } from 'solid-js'
import { createUniqueId, Show } from 'solid-js'
import { Combobox } from '../combobox'
import { Modal } from '../modal'
import type { FilterState } from './state'

export interface SavedFilterPickerProps<TRow> {
	state: FilterState<TRow>
}

/** Applies a saved filter, and clears it; renders nothing without saved filters. */
export function SavedFilterPicker<TRow>(props: SavedFilterPickerProps<TRow>): JSX.Element {
	const id = createUniqueId()
	const saved = () => props.state.saved
	const changed = () => (saved().current() ? undefined : saved().origin()?.name)
	return (
		<Show when={(saved().entries()?.length ?? 0) > 0}>
			<div class="filter-table-saved">
				<Combobox
					value={saved().origin()?.name ?? ''}
					onChange={(name) => saved().apply(name)}
					// Picking a changed filter again restores it.
					onReselect={() => saved().apply(saved().origin()?.name ?? '')}
					options={saved().options(changed())}
					ariaLabel={props.state.labels.savedFilters}
					placeholder={props.state.labels.savedFilters}
					describedBy={changed() === undefined ? undefined : `${id}-changed`}
				/>
				<ChangedNote id={`${id}-changed`} text={props.state.labels.changed} />
				<Show when={saved().origin()}>
					{(current) => (
						<button
							type="button"
							class="filter-table-chip-remove"
							aria-label={`${props.state.labels.clearSavedFilter} ${current().name}`}
							onClick={() => props.state.clear()}
						>
							<IconX size={14} aria-hidden="true" />
						</button>
					)}
				</Show>
			</div>
		</Show>
	)
}

/** Describes a picker as changed: its visible mark is hidden from assistive technology. */
export function ChangedNote(props: { id: string; text: string }): JSX.Element {
	return (
		<span id={props.id} hidden>
			{props.text}
		</span>
	)
}

/** Asks before deleting the saved filter called `name`; open while it is set. */
export function DeleteSavedFilterDialog<TRow>(props: {
	state: FilterState<TRow>
	name: string | undefined
	onClose: () => void
	/** Called after deleting; move the focus, as the delete button is gone. */
	onDeleted: (name: string) => void
}): JSX.Element {
	const id = createUniqueId()
	const labels = () => props.state.labels

	function confirm(): void {
		const name = props.name
		if (name === undefined) return
		props.onClose()
		props.state.saved.remove(name)
		props.onDeleted(name)
	}

	return (
		<Modal
			open={props.name !== undefined}
			onClose={props.onClose}
			role="alertdialog"
			ariaLabel={`${labels().deleteSavedFilter} ${props.name ?? ''}`}
			describedBy={`${id}-delete-question`}
			hideCloseButton
			footer={
				<>
					<button
						type="button"
						class="filter-table-button"
						onClick={() => props.onClose()}
					>
						{labels().cancel}
					</button>
					<button
						type="button"
						class="filter-table-button filter-table-button-danger"
						disabled={props.state.saved.busy()}
						onClick={confirm}
					>
						<IconTrash size={16} aria-hidden="true" />
						{labels().delete}
					</button>
				</>
			}
		>
			<p id={`${id}-delete-question`} class="filter-table-delete-question">
				{labels().deleteSavedFilterQuestion(props.name ?? '')}
			</p>
		</Modal>
	)
}
