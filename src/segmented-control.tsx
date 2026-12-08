import type { Component, JSX } from 'solid-js'
import { createUniqueId, For, Show } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { cx } from './utils'

/** Accessible name of an icon-only segment: label plus badge. */
function iconOnlyName(option: SegmentedControlOption): string {
	return option.badge == null ? option.label : `${option.label} (${option.badge})`
}

/** True when `el` cuts its text off (ellipsis). */
function isTruncated(el: Element): boolean {
	return el.scrollWidth > el.clientWidth
}

/** One `SegmentedControl` segment. */
export interface SegmentedControlOption<T extends string = string> {
	value: T
	label: string
	/** Glyph shown before the label, e.g. one from `@tabler/icons-solidjs`. */
	icon?: Component<{ size?: number }>
	/** Shows only the icon; `label` stays the accessible name. Needs `icon`. */
	iconOnly?: boolean
	/** Small count or tag after the label, e.g. the number of matching items. */
	badge?: string | number
	disabled?: boolean
}

export interface SegmentedControlProps<T extends string = string> {
	options: readonly SegmentedControlOption<T>[]
	/** The selected option's value; none is selected when it matches no option. */
	value: T | undefined
	onChange: (value: T) => void
	/** Accessible name of the group. */
	ariaLabel?: string
	/** Id of an element labelling the group; takes precedence over `ariaLabel`. */
	labelledBy?: string
	/**
	 * What happens when the segments don't fit the container: `scroll` (default)
	 * scrolls them horizontally; `grid` fills the width with equal columns that wrap
	 * into rows, at least `--segmented-control-min-width` (default `6rem`) wide.
	 */
	layout?: 'scroll' | 'grid'
	/** Radio group name, for native form submission. Generated when omitted. */
	name?: string
	disabled?: boolean
	class?: string
}

/**
 * Single choice among a few options, shown as joined buttons. Built on native
 * radio inputs, so arrow keys move the selection and it submits with forms.
 */
export function SegmentedControl<T extends string = string>(
	props: SegmentedControlProps<T>,
): JSX.Element {
	const generatedName = createUniqueId()
	const name = (): string => props.name ?? `segmented-control-${generatedName}`
	let group: HTMLDivElement | undefined

	/** Keeps the inputs controlled when `onChange` doesn't update `value`. */
	function syncChecked(): void {
		for (const input of group?.querySelectorAll<HTMLInputElement>('input') ?? []) {
			input.checked = input.value === props.value
		}
	}

	return (
		<div
			ref={group}
			role="radiogroup"
			class={cx(
				'segmented-control',
				props.layout === 'grid' && 'segmented-control-grid',
				props.class,
			)}
			aria-label={props.labelledBy ? undefined : props.ariaLabel}
			aria-labelledby={props.labelledBy}
			aria-disabled={props.disabled || undefined}
		>
			<For each={props.options}>
				{(option) => (
					<label
						class="segmented-control-option"
						title={option.iconOnly && option.icon ? iconOnlyName(option) : undefined}
						// A label cut off by a narrow grid column shows its full text as tooltip.
						onMouseEnter={(e) => {
							const text = e.currentTarget.querySelector('.segmented-control-label')
							if (text) e.currentTarget.title = isTruncated(text) ? option.label : ''
						}}
					>
						<input
							type="radio"
							class="segmented-control-input"
							name={name()}
							value={option.value}
							checked={props.value === option.value}
							disabled={props.disabled || option.disabled}
							aria-label={
								option.iconOnly && option.icon ? iconOnlyName(option) : undefined
							}
							onChange={() => {
								props.onChange(option.value)
								syncChecked()
							}}
						/>
						<span class="segmented-control-segment">
							<Show when={option.icon}>
								{(icon) => <Dynamic component={icon()} size={16} />}
							</Show>
							<Show when={!(option.iconOnly && option.icon)}>
								<span class="segmented-control-label">{option.label}</span>
							</Show>
							<Show when={option.badge != null}>
								<span
									class="segmented-control-badge"
									aria-hidden={option.iconOnly && option.icon ? true : undefined}
								>
									{option.badge}
								</span>
							</Show>
						</span>
					</label>
				)}
			</For>
		</div>
	)
}
