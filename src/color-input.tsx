import type { JSX } from 'solid-js'
import { createSignal, Show } from 'solid-js'
import { cx } from './utils'

export interface ColorInputProps {
	/** Hex color, `#rrggbb` or `#rgb`. */
	value: string
	/** Receives valid colors only, normalized to lowercase `#rrggbb`. */
	onInput: (value: string) => void
	/** Accessible name of the hex input. Defaults to `Color`, or to the label when `id` is set. */
	ariaLabel?: string
	/** Accessible name of the color picker. Defaults to `Pick color`. */
	pickerLabel?: string
	/** Id of the hex input, for pairing with an external `<label for>`. */
	id?: string
	/** Submits the color with forms under this name, as `#rrggbb` (`''` if `value` is invalid). */
	name?: string
	/** Marks the hex input as invalid; link the error text with `describedBy`. */
	invalid?: boolean
	/** Id of an element describing the hex input, for `aria-describedby`. */
	describedBy?: string
	disabled?: boolean
	class?: string
}

/** Lowercase `#rrggbb` form of a hex color, with or without `#`; `undefined` if invalid. */
function normalizeHex(text: string): string | undefined {
	const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim())?.[1]?.toLowerCase()
	if (!hex) return undefined
	return `#${hex.length === 3 ? hex.replace(/./g, '$&$&') : hex}`
}

/**
 * Hex text input with a native color picker swatch. Text that isn't a valid color
 * yet is kept while typing and reverts to `value` on blur.
 */
export function ColorInput(props: ColorInputProps): JSX.Element {
	const [draft, setDraft] = createSignal<string>()

	return (
		<div class={cx('color-input', props.invalid && 'color-input-invalid', props.class)}>
			<input
				type="color"
				class="color-input-picker"
				value={normalizeHex(props.value) ?? '#000000'}
				aria-label={props.pickerLabel ?? 'Pick color'}
				disabled={props.disabled}
				onInput={(e) => props.onInput(e.currentTarget.value)}
			/>
			<input
				id={props.id}
				class="color-input-text"
				value={draft() ?? props.value}
				// With an `id`, an external label names the input; aria-label would override it.
				aria-label={props.ariaLabel ?? (props.id === undefined ? 'Color' : undefined)}
				aria-describedby={props.describedBy}
				aria-invalid={props.invalid || undefined}
				autocomplete="off"
				spellcheck={false}
				disabled={props.disabled}
				onInput={(e) => {
					const text = e.currentTarget.value
					setDraft(text)
					const color = normalizeHex(text)
					if (color) props.onInput(color)
				}}
				onBlur={() => setDraft(undefined)}
			/>
			<Show when={props.name}>
				{(name) => (
					<input
						type="hidden"
						name={name()}
						value={normalizeHex(props.value) ?? ''}
						disabled={props.disabled}
					/>
				)}
			</Show>
		</div>
	)
}
