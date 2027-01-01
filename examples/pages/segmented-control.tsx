import { IconLayoutGrid, IconList, IconTable } from '@tabler/icons-solidjs'
import { createSignal } from 'solid-js'
import { SegmentedControl } from '../../src'

const weekdays = [
	{ value: 'mon', label: 'Monday' },
	{ value: 'tue', label: 'Tuesday' },
	{ value: 'wed', label: 'Wednesday' },
	{ value: 'thu', label: 'Thursday' },
	{ value: 'fri', label: 'Friday' },
	{ value: 'sat', label: 'Saturday' },
	{ value: 'sun', label: 'Sunday' },
]

export function SegmentedControlExample() {
	const [period, setPeriod] = createSignal<'day' | 'week' | 'month' | 'year'>('week')
	const [view, setView] = createSignal<'list' | 'grid' | 'table'>('list')
	const [weekday, setWeekday] = createSignal('wed')
	const [status, setStatus] = createSignal<'all' | 'open' | 'done'>('open')

	return (
		<>
			<h1>SegmentedControl example</h1>
			<p>
				Select a segment
				<span class="desktop-hint"> or focus the group and use the arrow keys</span>.
			</p>

			<section class="segmented-control-demo">
				<SegmentedControl
					ariaLabel="Period"
					options={[
						{ value: 'day', label: 'Day' },
						{ value: 'week', label: 'Week' },
						{ value: 'month', label: 'Month' },
						{ value: 'year', label: 'Year', disabled: true },
					]}
					value={period()}
					onChange={setPeriod}
				/>
				<SegmentedControl
					ariaLabel="View"
					options={[
						{ value: 'list', label: 'List', icon: IconList },
						{ value: 'grid', label: 'Grid', icon: IconLayoutGrid },
						{ value: 'table', label: 'Table', icon: IconTable, iconOnly: true },
					]}
					value={view()}
					onChange={setView}
				/>
				<SegmentedControl
					ariaLabel="Status"
					options={[
						{ value: 'all', label: 'All', badge: 12 },
						{ value: 'open', label: 'Open', badge: 5 },
						{ value: 'done', label: 'Done', badge: 7 },
					]}
					value={status()}
					onChange={setStatus}
				/>
				<p>
					Period: <code>{period()}</code>, view: <code>{view()}</code>, status:{' '}
					<code>{status()}</code>
				</p>

				<h2>Narrow container</h2>
				<p>
					By default a control wider than its container scrolls horizontally. Drag the
					boxes' corners to resize them.
				</p>
				<div class="segmented-control-narrow">
					<SegmentedControl
						ariaLabel="Weekday"
						options={weekdays}
						value={weekday()}
						onChange={setWeekday}
					/>
				</div>
				<p>
					With <code>layout="grid"</code>, segments fill the width in equal columns and
					wrap into rows.
				</p>
				<div class="segmented-control-narrow">
					<SegmentedControl
						layout="grid"
						ariaLabel="Weekday"
						options={weekdays}
						value={weekday()}
						onChange={setWeekday}
					/>
				</div>
				<p>
					Weekday: <code>{weekday()}</code>
				</p>
			</section>
		</>
	)
}
