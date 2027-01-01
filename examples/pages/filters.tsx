import { createSignal, For, Show } from 'solid-js'
import {
	createFilters,
	FilterDialog,
	type FilterTableFilter,
	FilterPills,
	FilterSearch,
	type FilterTableSavedFilter,
	type FilterTableValues,
	SavedFilterPicker,
} from '../../src'

type Place = {
	name: string
	city: string
	kind: 'Café' | 'Library' | 'Museum' | 'Park'
	rating: number
	stepFree: boolean
	position: Position
}

type Position = [latitude: number, longitude: number]

const cities: Record<string, Position> = {
	Berlin: [52.52, 13.405],
	Potsdam: [52.4, 13.066],
	Leipzig: [51.34, 12.375],
	Hamburg: [53.551, 9.994],
}

const places: Place[] = [
	['Bean Counter', 'Berlin', 'Café', 4.6, true, 52.53, 13.41],
	['Old Town Library', 'Berlin', 'Library', 4.2, false, 52.5, 13.39],
	['Palace Gardens', 'Potsdam', 'Park', 4.8, true, 52.404, 13.038],
	['Film Museum', 'Potsdam', 'Museum', 4.4, true, 52.395, 13.056],
	['Corner Roastery', 'Leipzig', 'Café', 3.9, false, 51.335, 12.37],
	['Fine Arts Museum', 'Leipzig', 'Museum', 4.5, true, 51.341, 12.376],
	['Harbour Reading Room', 'Hamburg', 'Library', 4.1, true, 53.544, 9.988],
	['City Park', 'Hamburg', 'Park', 4.7, true, 53.596, 10.02],
].map(([name, city, kind, rating, stepFree, latitude, longitude]) => ({
	name,
	city,
	kind,
	rating,
	stepFree,
	position: [latitude, longitude],
})) as Place[]

const DEFAULT_RADIUS = '30'

/** Great-circle distance in kilometres. */
function distance([latA, lonA]: Position, [latB, lonB]: Position): number {
	const rad = Math.PI / 180
	const a =
		Math.sin(((latB - latA) * rad) / 2) ** 2 +
		Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin(((lonB - lonA) * rad) / 2) ** 2
	return 12742 * Math.asin(Math.sqrt(a))
}

const SAVED_KEY = 'solid-components-example-saved-place-filters'

export function FiltersExample() {
	const stored = localStorage.getItem(SAVED_KEY)
	const [savedFilters, setSavedFilters] = createSignal<FilterTableSavedFilter[]>(
		stored === null
			? [{ name: 'Around Berlin', values: { near: 'Berlin', radius: '40' } }]
			: JSON.parse(stored),
	)

	// Controlled, so `near` can read the radius while matching.
	const [values, setValues] = createSignal<FilterTableValues>({})

	const filters: FilterTableFilter<Place>[] = [
		{ key: 'kind', label: 'Kind', type: 'select' },
		{ key: 'rating', label: 'Rating', type: 'number-range' },
		{ key: 'stepFree', label: 'Step-free', type: 'boolean' },
		{
			key: 'near',
			label: 'Near',
			type: 'select',
			group: 'Location',
			multiple: false,
			options: Object.keys(cities).map((city) => ({ value: city, label: city })),
			// The radius lives in its own field, but both read as one pill.
			clearKeys: ['radius'],
			formatPill: (value, values) =>
				`Within ${values.radius ?? DEFAULT_RADIUS} km of ${value}`,
			match: (place, city) =>
				distance(cities[String(city)], place.position) <=
				Number(values().radius ?? DEFAULT_RADIUS),
		},
		{
			key: 'radius',
			label: 'Radius (km)',
			type: 'text',
			group: 'Location',
			inputMode: 'decimal',
			placeholder: DEFAULT_RADIUS,
			disabled: (values) => !values.near,
			formatPill: () => null,
			validate: (value) =>
				value === undefined || Number(value) > 0
					? undefined
					: 'Enter a distance above 0, e.g. 50.',
			// `near` reads the radius; on its own it excludes nothing.
			match: () => true,
		},
	]

	const state = createFilters<Place>({
		filters,
		values,
		onValuesChange: setValues,
		rows: places,
		mode: 'live',
		savedFilters,
		onSavedFiltersChange: (entries) => {
			localStorage.setItem(SAVED_KEY, JSON.stringify(entries))
			setSavedFilters(entries)
		},
	})

	return (
		<>
			<h1>Filters without a table</h1>
			<p>Filter places with quick search, a filter dialog, saved filters and pills.</p>
			<details class="demo-details">
				<summary>How the filters work</summary>
				<p>
					This list uses the same components as FilterTable. Edits apply as you make them
					(<code>mode: 'live'</code>). Pick a city under "Near" to enable the radius.
				</p>
			</details>

			<div class="filters-demo-toolbar">
				<FilterSearch state={state} />
				<SavedFilterPicker state={state} />
				<FilterDialog
					state={state}
					resultCount={() => state.filteredRows().length}
					iconOnlyOnNarrow
				/>
			</div>
			<FilterPills state={state} />

			<Show
				when={state.filteredRows().length > 0}
				fallback={<p>No places match the filters.</p>}
			>
				<ul class="filters-demo-list">
					<For each={state.filteredRows()}>
						{(place) => (
							<li class="filters-demo-card">
								<strong>{place.name}</strong>
								<span>
									{place.kind} · {place.city}
								</span>
								<span>
									★ {place.rating}
									{place.stepFree ? ' · Step-free' : ''}
								</span>
							</li>
						)}
					</For>
				</ul>
			</Show>
		</>
	)
}
