import type { Component, JSX } from 'solid-js'
import {
	createEffect,
	createMemo,
	createSignal,
	createUniqueId,
	Index,
	Match,
	onCleanup,
	Show,
	splitProps,
	Switch,
} from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { cx, wrapIndex } from './utils'

/** One action of a `DropdownMenu`. */
export interface DropdownMenuItem {
	label: string
	/** Glyph shown before the label, e.g. one from `@tabler/icons-solidjs`. */
	icon?: Component<{ size?: number }>
	/** Muted content at the end of the row. */
	detail?: JSX.Element
	/** Called once the menu has closed and focus is back on the trigger. */
	onSelect: () => void
	/** Shows the item in the danger color, e.g. for deleting. */
	danger?: boolean
	/** Lists the item without letting it be picked; arrow keys skip it. */
	disabled?: boolean
	class?: string
}

/** Caption above the items that follow it. */
export interface DropdownMenuHeading {
	heading: string
}

/**
 * An item, a heading or a dividing line. Falsy entries are skipped, for
 * conditional items: `canDelete() && { label: 'Delete', … }`.
 */
export type DropdownMenuEntry =
	DropdownMenuItem | DropdownMenuHeading | 'separator' | false | null | undefined

type TriggerAttributes = Omit<
	JSX.ButtonHTMLAttributes<HTMLButtonElement>,
	| 'aria-controls'
	| 'aria-expanded'
	| 'aria-haspopup'
	| 'aria-label'
	| 'children'
	| 'class'
	| 'onClick'
	| 'onKeyDown'
	| 'popovertarget'
	| 'type'
>

/** Other button attributes (`title`, `disabled`, `data-*`, …) go to the trigger. */
export interface DropdownMenuProps extends TriggerAttributes {
	/** Nothing renders, not even the trigger, while there is no item. */
	items: readonly DropdownMenuEntry[]
	/** Content of the trigger button. */
	children: JSX.Element
	/** Accessible name of the trigger and menu; needed when the trigger has no text. */
	ariaLabel?: string
	/** Trigger edge the menu lines up with. Defaults to `end` (right in LTR). */
	align?: 'start' | 'end'
	/** Added to the trigger, which has no styles of its own. */
	class?: string
	/** Added to the menu. */
	menuClass?: string
}

type Entry = Exclude<DropdownMenuEntry, false | null | undefined>

/** Space between the trigger and the menu (px). */
const MENU_GAP = 4
const VIEWPORT_MARGIN = 8

function isItem(entry: Entry): entry is DropdownMenuItem {
	return entry !== 'separator' && 'onSelect' in entry
}

/** The entries to show: no falsy ones, and separators only between others. */
function visibleEntries(items: readonly DropdownMenuEntry[]): Entry[] {
	const entries: Entry[] = []
	let separate = false
	for (const entry of items) {
		if (!entry) continue
		if (entry === 'separator') {
			separate = entries.length > 0
			continue
		}
		if (separate) entries.push('separator')
		separate = false
		entries.push(entry)
	}
	return entries
}

/**
 * Button that opens a menu of actions. The menu is a native popover in the top
 * layer, so no ancestor's overflow clips it and it works inside a `Modal`.
 */
export function DropdownMenu(props: DropdownMenuProps): JSX.Element {
	const entries = createMemo(() => visibleEntries(props.items))
	return (
		<Show when={entries().some(isItem)}>
			<MenuButton {...props} entries={entries()} />
		</Show>
	)
}

function MenuButton(props: DropdownMenuProps & { entries: Entry[] }): JSX.Element {
	const [local, rest] = splitProps(props, [
		'items',
		'entries',
		'children',
		'ariaLabel',
		'align',
		'class',
		'menuClass',
		'id',
		'ref',
	])
	const generatedId = createUniqueId()
	const triggerId = (): string => local.id ?? `dropdown-menu-trigger-${generatedId}`
	const menuId = `dropdown-menu-${generatedId}`
	const [open, setOpen] = createSignal(false)
	let trigger!: HTMLButtonElement
	let menu!: HTMLDivElement

	const enabledItems = (): HTMLElement[] => [
		...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'),
	]

	/** Puts the menu below the trigger, or above it when it only fits better there. */
	function place(): void {
		const rect = trigger.getBoundingClientRect()
		const below = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_MARGIN
		const above = rect.top - MENU_GAP - VIEWPORT_MARGIN
		// The full height, also while `max-height` limits it.
		const height = menu.scrollHeight + menu.offsetHeight - menu.clientHeight
		const up = height > below && above > below
		const width = menu.offsetWidth
		const rtl = getComputedStyle(trigger).direction === 'rtl'
		const alignLeft = (local.align === 'start') !== rtl
		const left = alignLeft ? rect.left : rect.right - width
		const maxLeft = window.innerWidth - width - VIEWPORT_MARGIN
		menu.style.left = `${Math.max(VIEWPORT_MARGIN, Math.min(left, maxLeft))}px`
		menu.style.top = up ? 'auto' : `${rect.bottom + MENU_GAP}px`
		menu.style.bottom = up ? `${window.innerHeight - rect.top + MENU_GAP}px` : 'auto'
		menu.style.maxHeight = `${Math.max(up ? above : below, 0)}px`
	}

	function show(edge: 'first' | 'last'): void {
		setOpen(true)
		// The popover returns focus to what had it before; Safari doesn't focus clicked buttons.
		trigger.focus({ preventScroll: true })
		menu.showPopover()
		place()
		const target = enabledItems().at(edge === 'first' ? 0 : -1) ?? menu
		target.focus()
	}

	function hide(): void {
		menu.hidePopover()
	}

	createEffect(() => {
		if (!open()) return
		// Follow the trigger while anything around it scrolls or the window resizes;
		// the menu's own scrolling doesn't move it.
		const onScroll = (e: Event): void => {
			if (!(e.target instanceof Node && menu.contains(e.target))) place()
		}
		window.addEventListener('scroll', onScroll, { capture: true, passive: true })
		window.addEventListener('resize', place)
		onCleanup(() => {
			window.removeEventListener('scroll', onScroll, { capture: true })
			window.removeEventListener('resize', place)
		})
	})

	createEffect(() => {
		// Items that change while open change the menu's size.
		if (local.entries && open()) place()
	})

	function onTriggerKeyDown(e: KeyboardEvent): void {
		if (e.key === 'Escape' && open()) {
			e.preventDefault()
			e.stopPropagation()
			hide()
		} else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault()
			if (menu.matches(':popover-open')) hide()
			show(e.key === 'ArrowDown' ? 'first' : 'last')
		}
	}

	/** The item a key moves focus to, if it is a navigation key. */
	function keyTarget(e: KeyboardEvent): HTMLElement | undefined {
		const items = enabledItems()
		const current = items.indexOf(document.activeElement as HTMLElement)
		switch (e.key) {
			case 'ArrowDown':
				return items[wrapIndex(current + 1, items.length)]
			case 'ArrowUp':
				return items[
					current === -1 ? items.length - 1 : wrapIndex(current - 1, items.length)
				]
			case 'Home':
				return items[0]
			case 'End':
				return items.at(-1)
		}
		if (e.key.length !== 1 || e.key === ' ' || e.ctrlKey || e.metaKey || e.altKey) return
		// A letter goes to the next item starting with it.
		const letter = e.key.toLowerCase()
		return [...items.slice(current + 1), ...items.slice(0, current + 1)].find((item) =>
			item
				.querySelector('.dropdown-menu-label')
				?.textContent?.trim()
				.toLowerCase()
				.startsWith(letter),
		)
	}

	function onMenuKeyDown(e: KeyboardEvent): void {
		if (e.key === 'Escape') {
			// Keeps an enclosing dialog open.
			e.preventDefault()
			e.stopPropagation()
			hide()
			return
		}
		if (e.key === 'Tab') {
			// Focus is back on the trigger before the browser moves it on from there.
			hide()
			return
		}
		const target = keyTarget(e)
		if (!target) return
		e.preventDefault()
		target.focus()
	}

	return (
		<>
			<button
				{...rest}
				ref={(el) => {
					trigger = el
					if (typeof local.ref === 'function') local.ref(el)
				}}
				type="button"
				id={triggerId()}
				class={cx('dropdown-menu-trigger', local.class)}
				// Ties the button to the popover, so pressing it isn't an outside press that
				// closes the menu right before the click opens it again.
				popovertarget={menuId}
				aria-haspopup="menu"
				aria-expanded={open()}
				aria-controls={menuId}
				aria-label={local.ariaLabel}
				onClick={(e) => {
					// Opened by hand instead, to place the menu before it paints.
					e.preventDefault()
					if (menu.matches(':popover-open')) hide()
					else show('first')
				}}
				onKeyDown={onTriggerKeyDown}
			>
				{local.children}
			</button>
			<div
				ref={menu}
				id={menuId}
				popover="auto"
				role="menu"
				tabIndex={-1}
				class={cx('dropdown-menu', local.menuClass)}
				aria-labelledby={triggerId()}
				onToggle={() => setOpen(menu.matches(':popover-open'))}
				onKeyDown={onMenuKeyDown}
			>
				<Show when={open()}>
					{/* By index: callers build new objects on every change, and rows must keep focus. */}
					<Index each={local.entries}>
						{(entry) => (
							<Switch fallback={<hr class="dropdown-menu-separator" />}>
								<Match when={asItem(entry())}>
									{(item) => <MenuItem item={item()} onHide={hide} />}
								</Match>
								<Match when={asHeading(entry())}>
									{(heading) => (
										<div class="dropdown-menu-heading" role="presentation">
											{heading().heading}
										</div>
									)}
								</Match>
							</Switch>
						)}
					</Index>
				</Show>
			</div>
		</>
	)
}

function asItem(entry: Entry): DropdownMenuItem | undefined {
	return isItem(entry) ? entry : undefined
}

function asHeading(entry: Entry): DropdownMenuHeading | undefined {
	return entry !== 'separator' && 'heading' in entry ? entry : undefined
}

function MenuItem(props: { item: DropdownMenuItem; onHide: () => void }): JSX.Element {
	return (
		<button
			type="button"
			role="menuitem"
			tabIndex={-1}
			class={cx(
				'dropdown-menu-item',
				props.item.danger && 'dropdown-menu-item-danger',
				props.item.class,
			)}
			disabled={props.item.disabled}
			onClick={() => {
				const { onSelect } = props.item
				props.onHide()
				onSelect()
			}}
		>
			<Show when={props.item.icon}>
				{(icon) => (
					<span class="dropdown-menu-icon" aria-hidden="true">
						<Dynamic component={icon()} size={16} />
					</span>
				)}
			</Show>
			<span class="dropdown-menu-label">{props.item.label}</span>
			<Show when={props.item.detail}>
				{(detail) => <span class="dropdown-menu-detail">{detail()}</span>}
			</Show>
		</button>
	)
}
