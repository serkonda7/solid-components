import { IconX } from '@tabler/icons-solidjs'
import type { JSX } from 'solid-js'
import { For, Show } from 'solid-js'
import type { FilterPill, FilterState } from './state'

export interface FilterPillsProps<TRow> {
	state: FilterState<TRow>
}

/** Removable pills for the applied filters; renders nothing without any. */
export function FilterPills<TRow>(props: FilterPillsProps<TRow>): JSX.Element {
	function pill(item: FilterPill<TRow>): JSX.Element {
		return (
			<li>
				<button
					type="button"
					class="filter-table-pill"
					aria-label={`${props.state.labels.removeFilter} ${item.text}`}
					onClick={() => props.state.removePill(item)}
				>
					{item.text}
					<IconX size={12} aria-hidden="true" />
				</button>
			</li>
		)
	}

	return (
		<Show when={props.state.pills().length > 0}>
			<ul class="filter-table-pills" aria-label={props.state.labels.appliedFilters}>
				<For each={props.state.pills()}>{pill}</For>
				<li>
					<button
						type="button"
						class="filter-table-pill filter-table-pill-clear"
						onClick={() => props.state.clear()}
					>
						{props.state.labels.clearAll}
					</button>
				</li>
			</ul>
		</Show>
	)
}
