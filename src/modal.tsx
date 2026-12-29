import { IconX } from '@tabler/icons-solidjs'
import type { JSX } from 'solid-js'
import { createUniqueId, onCleanup, onMount, Show } from 'solid-js'
import { cx } from './utils'

export interface ModalProps {
	/** Whether the modal is shown. The content is mounted only while open. */
	open: boolean
	/** Called on Escape, a backdrop click or the close button; set `open` to false here. */
	onClose: () => void
	/**
	 * Called before Escape, a backdrop click or the close button call `onClose`;
	 * return `false` (or resolve to it) to keep the modal open. Further requests
	 * are ignored while a returned promise is pending.
	 */
	onBeforeClose?: () => boolean | Promise<boolean>
	/** Heading in the modal header; also its accessible name. */
	title?: JSX.Element
	/** Accessible name when there is no `title`. */
	ariaLabel?: string
	/**
	 * `alertdialog` for a confirmation or error that needs an answer, so assistive
	 * technology announces it as urgent. Defaults to `dialog`.
	 */
	role?: 'dialog' | 'alertdialog'
	/** Id of an element describing the modal, for `aria-describedby`. */
	describedBy?: string
	/** Rendered below the body, e.g. action buttons. */
	footer?: JSX.Element
	/** Accessible name of the close button. Defaults to `Close`. */
	closeLabel?: string
	/** Hides the header close button. Escape and the backdrop still close. */
	hideCloseButton?: boolean
	/** Defaults to `true`. */
	closeOnEscape?: boolean
	/** Close on a click on the backdrop. Defaults to `true`. */
	closeOnBackdrop?: boolean
	/**
	 * `center` (default), or a full-height drawer at the `start` (left in LTR) or
	 * `end` edge, e.g. for a mobile `NavSidebar`.
	 */
	placement?: 'center' | 'start' | 'end'
	/**
	 * Adds a corner grip that resizes a centered modal. A resized modal gets the
	 * class `modal-resized`; the size lasts until it closes.
	 */
	resizable?: boolean
	/** Id of the `<dialog>`, e.g. for the opener's `aria-controls`. */
	id?: string
	class?: string
	children?: JSX.Element
}

/**
 * Modal dialog on top of a native `<dialog>` opened with `showModal()`: it sits
 * in the top layer and the rest of the page is inert, so focus stays inside.
 * Opening focuses the first `autofocus` element, else the first focusable one;
 * closing returns focus to the element that had it before. Controlled through
 * `open`/`onClose`.
 */
export function Modal(props: ModalProps): JSX.Element {
	return (
		<Show when={props.open}>
			<ModalDialog {...props} />
		</Show>
	)
}

function ModalDialog(props: ModalProps): JSX.Element {
	let dialog: HTMLDialogElement | undefined
	const titleId = createUniqueId()
	// Only a press that also started on the backdrop closes, so dragging a text
	// selection out of the panel doesn't.
	let pressedBackdrop = false
	let closing = false
	let confirming = false
	const isResizable = (): boolean =>
		props.resizable === true && (props.placement ?? 'center') === 'center'

	onMount(() => {
		if (!dialog) return
		const previous = document.activeElement
		dialog.showModal()
		onCleanup(() => {
			closing = true
			dialog?.close()
			if (previous instanceof HTMLElement && previous.isConnected) {
				previous.focus()
			}
		})
	})

	function requestClose(): void {
		if (confirming) return
		const allowed = props.onBeforeClose?.()
		if (allowed instanceof Promise) {
			confirming = true
			allowed
				.then((ok) => {
					if (ok !== false && !closing) props.onClose()
				})
				.finally(() => {
					confirming = false
				})
		} else if (allowed !== false) {
			props.onClose()
		}
	}

	function startResize(e: PointerEvent & { currentTarget: HTMLElement }): void {
		if (!dialog || e.button !== 0) return
		e.preventDefault()
		const grip = e.currentTarget
		grip.setPointerCapture(e.pointerId)
		const el = dialog
		const start = el.getBoundingClientRect()
		const { clientX, clientY } = e
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
		const clamp = (size: number, viewport: number): number =>
			Math.max(Math.min(12 * rem, viewport), Math.min(size, viewport - 2 * rem))
		// Centered, so each edge moves by the drag distance: twice that in size.
		const move = (ev: PointerEvent): void => {
			const width = start.width + 2 * (ev.clientX - clientX)
			const height = start.height + 2 * (ev.clientY - clientY)
			el.style.width = `${clamp(width, window.innerWidth)}px`
			el.style.height = `${clamp(height, window.innerHeight)}px`
			el.classList.add('modal-resized')
		}
		const end = (): void => {
			grip.removeEventListener('pointermove', move)
			grip.removeEventListener('pointerup', end)
			grip.removeEventListener('pointercancel', end)
		}
		grip.addEventListener('pointermove', move)
		grip.addEventListener('pointerup', end)
		grip.addEventListener('pointercancel', end)
	}

	/** Escape and other cancel requests (e.g. the Android back gesture). */
	function requestEscapeClose(): void {
		if (props.closeOnEscape !== false) requestClose()
	}

	function onKeyDown(e: KeyboardEvent): void {
		// While composing, Escape cancels the input method's text.
		if (e.key !== 'Escape' || e.isComposing) return
		// Also suppresses the native cancel, so the dialog only closes through `open`.
		e.preventDefault()
		e.stopPropagation()
		requestEscapeClose()
	}

	return (
		<dialog
			ref={dialog}
			id={props.id}
			role={props.role}
			class={cx(
				'modal',
				props.placement !== undefined &&
					props.placement !== 'center' &&
					`modal-drawer modal-${props.placement}`,
				isResizable() && 'modal-resizable',
				props.class,
			)}
			aria-labelledby={props.title === undefined ? undefined : titleId}
			aria-label={props.title === undefined ? props.ariaLabel : undefined}
			aria-describedby={props.describedBy}
			onKeyDown={onKeyDown}
			// Other close requests (e.g. the Android back gesture) arrive as `cancel`.
			onCancel={(e) => {
				e.preventDefault()
				requestEscapeClose()
			}}
			// Closed natively anyway (e.g. `<form method="dialog">`): too late to veto, report it.
			onClose={() => {
				if (!closing) props.onClose()
			}}
			onPointerDown={(e) => {
				pressedBackdrop = e.target === dialog
			}}
			onClick={(e) => {
				// The dialog has no padding, so only backdrop clicks target it directly.
				if (pressedBackdrop && e.target === dialog && props.closeOnBackdrop !== false) {
					requestClose()
				}
				pressedBackdrop = false
			}}
		>
			<div class="modal-panel">
				<Show when={props.title !== undefined || !props.hideCloseButton}>
					<div class="modal-header">
						<Show when={props.title !== undefined}>
							<h2 id={titleId} class="modal-title">
								{props.title}
							</h2>
						</Show>
						<Show when={!props.hideCloseButton}>
							<button
								type="button"
								class="modal-close"
								aria-label={props.closeLabel ?? 'Close'}
								onClick={requestClose}
							>
								<IconX size={18} aria-hidden="true" />
							</button>
						</Show>
					</div>
				</Show>
				<div class="modal-body">{props.children}</div>
				<Show when={props.footer !== undefined}>
					<div class="modal-footer">{props.footer}</div>
				</Show>
			</div>
			<Show when={isResizable()}>
				<div class="modal-resize" aria-hidden="true" onPointerDown={startResize} />
			</Show>
		</dialog>
	)
}
