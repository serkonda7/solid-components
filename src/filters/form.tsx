import { IconDeviceFloppy, IconRotate, IconSearch, IconTrash } from '@tabler/icons-solidjs'
import type { JSX } from 'solid-js'
import {
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	For,
	on,
	Show,
	untrack,
} from 'solid-js'
import { Combobox, MultiCombobox } from '../combobox'
import { focusOnMount } from '../utils'
import {
	asText,
	EXCLUDE_PREFIX,
	FILTER_TABLE_EMPTY,
	type FilterTableFilter,
	type FilterTableValue,
	filterPresets,
	formatRange,
	parseFilterTableRange,
	resolveFilterTableDate,
} from './model'
import { ChangedNote, DeleteSavedFilterDialog } from './saved'
import type { FilterGroup, FilterState } from './state'

export interface FilterFormProps<TRow> {
	state: FilterState<TRow>
	/** Names of layouts the save form offers to store with a saved filter. */
	layouts?: string[]
	/** Called after the form applied its values. */
	onApply?: () => void
	/** Called after the reset button cleared the filters. */
	onReset?: () => void
	/**
	 * Called after a saved filter was deleted, to move the focus off the removed
	 * button; not if it was deleted from the picker's list and others are left, as
	 * the picker then keeps the focus. Defaults to focusing the submit button, in `live` mode the reset one.
	 */
	onSavedFilterDeleted?: () => void
}

/** The grouped filter form, with the saved filter picker and the save form. */
export function FilterForm<TRow>(props: FilterFormProps<TRow>): JSX.Element {
	// Read once: a form stays bound to its state.
	const state = untrack(() => props.state)
	const { labels, saved } = state
	const layouts = () => props.layouts ?? []
	const findLayout = (name: string | undefined) => layouts().find((layout) => layout === name)
	const conditionName = (filter: FilterTableFilter<TRow>) => `${filter.label} ${labels.condition}`
	let applyButton: HTMLButtonElement | undefined
	let saveButton: HTMLButtonElement | undefined
	let resetButton: HTMLButtonElement | undefined
	let nameInput: HTMLInputElement | undefined
	const live = () => state.mode() === 'live'

	// Buttons disabled while the host stores the list lose the focus.
	createEffect(
		on(
			saved.busy,
			(busy) => {
				if (busy || document.activeElement !== document.body) return
				if (saved.naming()) nameInput?.focus()
				else saveButton?.focus()
			},
			{ defer: true },
		),
	)

	/** Applies a discrete control's change in `live` mode; a no-op otherwise. */
	function change(key: string, value: FilterTableValue): void {
		state.setDraftValue(key, value)
		state.commitDraft()
	}

	/** In `live` mode, Enter commits an input instead of submitting the form. */
	function commitOnEnter(event: KeyboardEvent): void {
		if (!live() || event.key !== 'Enter' || event.isComposing) return
		event.preventDefault()
		state.commitDraft()
	}

	const id = createUniqueId()
	const fieldId = (key: string) => `${id}-filter-${key}`
	const errorId = (key: string) => `${fieldId(key)}-error`
	const isInvalid = (key: string) => state.errors().has(key)
	const describedBy = (key: string) => (isInvalid(key) ? errorId(key) : undefined)

	/** Focuses the field of an invalid filter; true without one. */
	function passed(invalid: string | undefined): boolean {
		if (invalid === undefined) return true
		document.getElementById(fieldId(invalid))?.focus()
		return false
	}

	// The save form's layout choice; `''` saves without one.
	const [saveLayoutName, setSaveLayoutName] = createSignal('')

	function startSaving(): void {
		if (!passed(saved.startNaming())) return
		setSaveLayoutName(findLayout(saved.edited()?.layout) ?? '')
	}

	function saveChanges(): void {
		// The pressed button gets disabled.
		if (passed(saved.saveChanges())) document.getElementById(`${id}-saved`)?.focus()
	}

	function save(event: SubmitEvent): void {
		event.preventDefault()
		passed(saved.save(findLayout(saveLayoutName() || undefined)))
	}

	function apply(event: SubmitEvent): void {
		event.preventDefault()
		if (live()) state.commitDraft()
		else if (passed(state.apply())) props.onApply?.()
	}

	function reset(): void {
		state.clear()
		props.onReset?.()
	}

	/** Name of the saved filter to delete, once confirmed. */
	const [deleting, setDeleting] = createSignal<string>()
	/** Whether it is deleted from the picker's list, which keeps the focus then. */
	let deletingFromList = false

	function askToDelete(name: string, fromList: boolean): void {
		deletingFromList = fromList
		setDeleting(name)
	}

	function onDeleted(name: string): void {
		// With the last saved filter the picker goes too, maybe only once the host is done.
		const pickerStays = saved.entries()?.some((entry) => entry.name !== name) === true
		if (deletingFromList && pickerStays) document.getElementById(`${id}-saved`)?.focus()
		else if (props.onSavedFilterDeleted) props.onSavedFilterDeleted()
		else (applyButton ?? resetButton)?.focus()
	}

	function singleField(filter: FilterTableFilter<TRow>): JSX.Element {
		const selected = () => {
			const value = state.draft()[filter.key]
			return asText(Array.isArray(value) ? value[0] : value)
		}
		return (
			<Combobox
				id={fieldId(filter.key)}
				value={selected()}
				onChange={(value) => change(filter.key, value)}
				disabled={state.isDisabled(filter.key)}
				emptyLabel={labels.any}
				placeholder={filter.placeholder ?? ''}
				options={state.options(filter)}
				invalid={isInvalid(filter.key)}
				describedBy={describedBy(filter.key)}
			/>
		)
	}

	function multiField(filter: FilterTableFilter<TRow>): JSX.Element {
		const selected = () => {
			const value = state.draft()[filter.key]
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
			change(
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
				disabled={state.isDisabled(filter.key)}
				options={state.options(filter)}
				placeholder={filter.placeholder}
				invalid={isInvalid(filter.key)}
				describedBy={describedBy(filter.key)}
				removeLabel={(label) => `${labels.remove} ${label}`}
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
							{ value: 'is', label: labels.is },
							{ value: 'not', label: labels.isNot },
						]}
						ariaLabel={conditionName(filter)}
						disabled={state.isDisabled(filter.key)}
					/>
				</div>
				{combobox}
			</div>
		)
	}

	/** A `date-range` field with its presets picker in front, when it has presets. */
	function presetField(filter: FilterTableFilter<TRow>, inputs: JSX.Element): JSX.Element {
		const choices = filterPresets(filter).map((p) => ({ value: p.value, label: p.label }))
		if (choices.length === 0) return inputs
		const preset = () => {
			const value = asText(state.draft()[filter.key])
			return choices.some((choice) => choice.value === value) ? value : ''
		}
		function choose(value: string): void {
			if (value !== '') {
				change(filter.key, value)
				return
			}
			// Leaving a preset keeps its days, now absolute, to edit.
			const { min, max } = parseFilterTableRange(asText(state.draft()[filter.key]))
			change(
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
						emptyLabel={labels.custom}
						options={choices}
						ariaLabel={conditionName(filter)}
						disabled={state.isDisabled(filter.key)}
					/>
				</div>
				{inputs}
			</div>
		)
	}

	function rangeField(filter: FilterTableFilter<TRow>): JSX.Element {
		const isDate = filter.type === 'date-range'
		const type = isDate ? 'date' : 'number'
		const range = () => parseFilterTableRange(asText(state.draft()[filter.key]))
		// Memos: rewriting a number input's value would wipe a partial entry like `-`.
		const min = createMemo(() => range().min)
		const max = createMemo(() => range().max)
		// Date inputs show relative bounds as the days they stand for.
		const shown = (bound: string) => (isDate ? resolveFilterTableDate(bound) : bound)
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
					aria-label={`${filter.label} ${labels.from}`}
					title={labels.from}
					placeholder={labels.from}
					value={shown(min())}
					disabled={state.isDisabled(filter.key)}
					onInput={(e) =>
						state.setDraftValue(filter.key, formatRange(e.currentTarget.value, max()))
					}
					onChange={() => state.commitDraft()}
					onKeyDown={commitOnEnter}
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
					aria-label={`${filter.label} ${labels.to}`}
					title={labels.to}
					placeholder={labels.to}
					value={shown(max())}
					disabled={state.isDisabled(filter.key)}
					onInput={(e) =>
						state.setDraftValue(filter.key, formatRange(min(), e.currentTarget.value))
					}
					onChange={() => state.commitDraft()}
					onKeyDown={commitOnEnter}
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
					value={asText(state.draft()[filter.key])}
					disabled={state.isDisabled(filter.key)}
					onInput={(e) => state.setDraftValue(filter.key, e.currentTarget.value)}
					onChange={() => state.commitDraft()}
					onKeyDown={commitOnEnter}
				/>
			)
		}
		if (filter.type === 'boolean') {
			return (
				<Combobox
					id={fieldId(filter.key)}
					value={asText(state.draft()[filter.key])}
					onChange={(value) => change(filter.key, value)}
					disabled={state.isDisabled(filter.key)}
					emptyLabel={labels.any}
					placeholder={filter.placeholder ?? ''}
					invalid={isInvalid(filter.key)}
					describedBy={describedBy(filter.key)}
					options={[
						{ value: 'true', label: labels.yes },
						{ value: 'false', label: labels.no },
						...(filter.empty
							? [{ value: FILTER_TABLE_EMPTY, label: labels.none }]
							: []),
					]}
				/>
			)
		}
		return filter.multiple === false ? singleField(filter) : multiField(filter)
	}

	function saveForm(): JSX.Element {
		// Not while saving: an optimistic host already lists the new name.
		const replaces = () =>
			!saved.busy() &&
			saved.entries()?.some((entry) => entry.name === saved.name().trim()) === true
		return (
			<form
				class="filter-table-save"
				onSubmit={save}
				onKeyDown={(e) => {
					if (e.key === 'Escape') saved.setNaming(false)
				}}
			>
				<input
					ref={(el) => {
						nameInput = el
						focusOnMount(el)
					}}
					type="text"
					class="filter-table-input"
					aria-label={labels.saveName}
					aria-describedby={`${id}-replaces`}
					placeholder={labels.saveName}
					maxLength={saved.nameMaxLength()}
					value={saved.name()}
					onInput={(e) => saved.setName(e.currentTarget.value)}
				/>
				<Show when={layouts().length > 0}>
					<div class="filter-table-save-layout">
						<Combobox
							value={saveLayoutName()}
							onChange={setSaveLayoutName}
							emptyLabel={labels.noLayout}
							options={layouts().map((name) => ({ value: name, label: name }))}
							ariaLabel={labels.saveLayoutChoice}
						/>
					</div>
				</Show>
				<button
					type="submit"
					class="filter-table-button filter-table-button-primary"
					disabled={!saved.canSave() || saved.busy()}
				>
					<IconDeviceFloppy size={16} aria-hidden="true" />
					{labels.save}
				</button>
				<button
					type="button"
					class="filter-table-button"
					onClick={() => saved.setNaming(false)}
				>
					{labels.cancel}
				</button>
				<p id={`${id}-replaces`} class="filter-table-save-hint" role="status">
					{replaces() ? labels.replaceSavedFilterHint : ''}
				</p>
			</form>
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
					<Show when={state.errors().get(filter.key)}>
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

	function fieldset(group: FilterGroup<TRow>) {
		return (
			<fieldset class="filter-table-fieldset">
				<Show when={group.name}>
					<legend class="filter-table-legend">{group.name}</legend>
				</Show>
				<For each={group.filters}>{fieldRow}</For>
			</fieldset>
		)
	}

	/** The form's picker that loads a saved filter for editing, with its save and delete buttons. */
	function savedField(): JSX.Element {
		return (
			<div class="filter-table-fieldset">
				<div class="filter-table-field">
					<label class="filter-table-label" for={`${id}-saved`}>
						{labels.savedFilters}
					</label>
					<div class="filter-table-saved-field">
						<Combobox
							id={`${id}-saved`}
							value={saved.edited()?.name ?? ''}
							onChange={(name) => saved.load(name)}
							onReselect={() => saved.load(saved.edited()?.name ?? '')}
							options={saved.options(
								state.draftChanged() ? saved.edited()?.name : undefined,
							)}
							describedBy={state.draftChanged() ? `${id}-draft-changed` : undefined}
							// Any filter, without loading it first.
							onDeleteOption={(name) => askToDelete(name, true)}
							deleteOptionLabel={(name) => `${labels.deleteSavedFilter} ${name}`}
						/>
						<ChangedNote id={`${id}-draft-changed`} text={labels.changed} />
						<Show when={saved.edited()}>
							{(entry) => {
								const saveLabel = () => `${labels.saveChanges}: ${entry().name}`
								const deleteLabel = () =>
									`${labels.deleteSavedFilter} ${entry().name}`
								return (
									<>
										{/* Disabled, not hidden: the picker keeps its width. */}
										<button
											type="button"
											class="filter-table-button filter-table-form-save-changes"
											aria-label={saveLabel()}
											title={saveLabel()}
											disabled={
												!state.draftChanged() ||
												!saved.canSave() ||
												saved.busy()
											}
											onClick={saveChanges}
										>
											<IconDeviceFloppy size={16} aria-hidden="true" />
										</button>
										<button
											type="button"
											class="filter-table-button"
											aria-label={deleteLabel()}
											title={deleteLabel()}
											onClick={() => askToDelete(entry().name, false)}
										>
											<IconTrash size={16} aria-hidden="true" />
										</button>
									</>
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
				<For each={state.groups()}>{fieldset}</For>
				<div class="filter-table-form-actions">
					<Show when={!live()}>
						<button
							ref={applyButton}
							type="submit"
							class="filter-table-button filter-table-button-primary"
						>
							<IconSearch size={16} aria-hidden="true" />
							{labels.apply}
						</button>
					</Show>
					<Show when={saved.entries() !== undefined && !saved.naming()}>
						<button
							ref={saveButton}
							type="button"
							class="filter-table-button filter-table-form-save"
							disabled={!saved.canSave() || saved.busy()}
							onClick={startSaving}
						>
							<IconDeviceFloppy size={16} aria-hidden="true" />
							{saved.edited() ? labels.saveNew : labels.save}
						</button>
					</Show>
					<button
						ref={resetButton}
						type="button"
						class="filter-table-button"
						aria-label={labels.reset}
						title={labels.reset}
						onClick={reset}
					>
						<IconRotate size={16} aria-hidden="true" />
						{/* Hidden on narrow screens. */}
						<span class="filter-table-reset-label">{labels.reset}</span>
					</button>
				</div>
			</form>
		)
	}

	return (
		<>
			<div class="filter-table-form">
				{filterForm()}
				{/* A sibling: forms cannot nest. */}
				<Show when={saved.naming()}>{saveForm()}</Show>
			</div>
			<DeleteSavedFilterDialog
				state={state}
				name={deleting()}
				onClose={() => setDeleting(undefined)}
				onDeleted={onDeleted}
			/>
		</>
	)
}
