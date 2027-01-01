/** Every text of the filter UI; all optional, with English defaults. */
export interface FilterLabels {
	/** Name and placeholder of the quick search. */
	quickSearch?: string
	/** Text of the quick search's shortcut hint. Defaults to the key. */
	quickSearchShortcut?: string
	/** `FilterTable`'s results tab. */
	results?: string
	/** `FilterTable`'s filter form tab, and `FilterDialog`'s button and title. */
	filters?: string
	/** The form's submit button. */
	apply?: string
	/** The form's button that clears all filters. */
	reset?: string
	/** The pill that clears all filters. */
	clearAll?: string
	/** `select`/`boolean` choice that does not filter. */
	any?: string
	/** `boolean` choice for `true`. */
	yes?: string
	/** `boolean` choice for `false`. */
	no?: string
	/** Lower bound of a range. */
	from?: string
	/** Upper bound of a range. */
	to?: string
	/** Name of the saved filter pickers. */
	savedFilters?: string
	/** Saves the form's values under a name. */
	save?: string
	/** Updates the loaded saved filter. */
	saveChanges?: string
	/** Replaces `save` while a saved filter is loaded. */
	saveNew?: string
	/** Marks a saved filter whose values were changed since. */
	changed?: string
	/** Name field of the save form. */
	saveName?: string
	/** Hint while the typed name is taken. */
	replaceSavedFilterHint?: string
	/** Name of the save form's saved layout picker. */
	saveLayoutChoice?: string
	/** The layout picker's entry for saving without a layout. */
	noLayout?: string
	/** Cancels saving or deleting. */
	cancel?: string
	/** Prefix of the name of the button that clears the picked saved filter. */
	clearSavedFilter?: string
	/** Prefix of the delete button's name. */
	deleteSavedFilter?: string
	/** Asked before deleting. */
	deleteSavedFilterQuestion?: (name: string) => string
	/** Confirms deleting a saved filter. */
	delete?: string
	/** Prefix of a selected chip's remove button name in `select` filters. */
	remove?: string
	/** `select` operator matching the picked values. */
	is?: string
	/** `select` operator excluding the picked values. */
	isNot?: string
	/** Name suffix of the operator and condition pickers. */
	condition?: string
	/** Choice for rows without a value (`empty` filters). */
	none?: string
	/** The date presets picker's entry for a typed range. */
	custom?: string
	/** Prefix of a pill's button name. */
	removeFilter?: string
	/** Name of the pill list. */
	appliedFilters?: string
	/** `FilterDialog`'s footer button in `live` mode with a result count. */
	showResults?: (count: number) => string
	/** Closes `FilterDialog`. */
	close?: string
}

/** `FilterLabels` with the defaults filled in. */
export type ResolvedFilterLabels = Required<Omit<FilterLabels, 'quickSearchShortcut'>> &
	Pick<FilterLabels, 'quickSearchShortcut'>

const DEFAULT_LABELS: ResolvedFilterLabels = {
	quickSearch: 'Quick search',
	quickSearchShortcut: undefined,
	results: 'Results',
	filters: 'Filters',
	apply: 'Search',
	reset: 'Reset',
	clearAll: 'Clear all',
	any: 'Any',
	yes: 'Yes',
	no: 'No',
	from: 'From',
	to: 'To',
	savedFilters: 'Saved filters',
	save: 'Save',
	saveChanges: 'Save changes',
	saveNew: 'Save as new',
	changed: 'changed',
	saveName: 'Filter name',
	replaceSavedFilterHint: 'Replaces the saved filter with this name.',
	saveLayoutChoice: 'Layout',
	noLayout: 'No layout',
	cancel: 'Cancel',
	clearSavedFilter: 'Clear saved filter',
	deleteSavedFilter: 'Delete saved filter',
	deleteSavedFilterQuestion: (name) => `Delete the saved filter “${name}”?`,
	delete: 'Delete',
	remove: 'Remove',
	is: 'is',
	isNot: 'is not',
	condition: 'condition',
	none: 'None',
	custom: 'Custom range',
	removeFilter: 'Remove filter',
	appliedFilters: 'Applied filters',
	showResults: (count) => `Show ${count} ${count === 1 ? 'result' : 'results'}`,
	close: 'Close',
}

/** Labels that read `labels` on every access, so translations stay reactive. */
export function resolveFilterLabels(labels: () => FilterLabels | undefined): ResolvedFilterLabels {
	const resolved = {}
	for (const key of Object.keys(DEFAULT_LABELS) as (keyof ResolvedFilterLabels)[]) {
		Object.defineProperty(resolved, key, {
			enumerable: true,
			get: () => labels()?.[key] ?? DEFAULT_LABELS[key],
		})
	}
	return resolved as ResolvedFilterLabels
}
