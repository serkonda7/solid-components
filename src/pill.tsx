import { IconX } from '@tabler/icons-solidjs'
import type { Component, JSX } from 'solid-js'
import { createUniqueId, Show } from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { cx } from './utils'

export interface PillProps {
	/** The pill's text or content. */
	children: JSX.Element
	/** Glyph shown before the content, e.g. one from `@tabler/icons-solidjs`. */
	icon?: Component<{ size?: number }>
	/**
	 * Color scheme: `accent` (default) tints with the primary color, `neutral` is
	 * grey. Override either via `--pill-bg`, `--pill-color` and `--pill-border`.
	 */
	variant?: 'accent' | 'neutral'
	/** Makes the content a button. */
	onClick?: (event: MouseEvent) => void
	/** Adds a trailing remove button. */
	onRemove?: () => void
	/**
	 * Accessible name prefix of the remove button, followed by the pill's text.
	 * Defaults to `Remove`.
	 */
	removeLabel?: string
	/** Disables the content and remove buttons. */
	disabled?: boolean
	title?: string
	class?: string
}

/**
 * Small rounded label for tags, statuses or applied filters. Static by default;
 * `onClick` makes it a button and `onRemove` adds a remove button.
 */
export function Pill(props: PillProps): JSX.Element {
	const id = createUniqueId()
	const labelId = `pill-label-${id}`
	const removeId = `pill-remove-${id}`

	const content = (): JSX.Element => (
		<>
			<Show when={props.icon}>
				{(icon) => (
					<span class="pill-icon" aria-hidden="true">
						<Dynamic component={icon()} size={12} />
					</span>
				)}
			</Show>
			<span id={labelId} class="pill-label">
				{props.children}
			</span>
		</>
	)

	return (
		<span
			class={cx(
				'pill',
				props.variant === 'neutral' && 'pill-neutral',
				props.onClick && 'pill-clickable',
				props.disabled && 'pill-disabled',
				props.class,
			)}
			title={props.title}
		>
			<Show when={props.onClick} fallback={content()}>
				<button
					type="button"
					class="pill-action"
					disabled={props.disabled}
					onClick={(e) => props.onClick?.(e)}
				>
					{content()}
				</button>
			</Show>
			<Show when={props.onRemove}>
				<button
					type="button"
					id={removeId}
					class="pill-remove"
					// Reads as "Remove <pill text>" whatever the content is.
					aria-label={props.removeLabel ?? 'Remove'}
					aria-labelledby={`${removeId} ${labelId}`}
					disabled={props.disabled}
					onClick={() => props.onRemove?.()}
				>
					<IconX size={12} aria-hidden="true" />
				</button>
			</Show>
		</span>
	)
}
