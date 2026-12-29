import {
	IconChevronDown,
	IconChevronRight,
	IconChevronsLeft,
	IconChevronsRight,
} from '@tabler/icons-solidjs'
import type { Component, JSX } from 'solid-js'
import {
	createEffect,
	createSignal,
	createUniqueId,
	For,
	on,
	onCleanup,
	Show,
	untrack,
} from 'solid-js'
import { Dynamic } from 'solid-js/web'
import { cx, isStringArray, loadJson, saveJson } from './utils'

type NavSidebarIcon = Component<{ size?: number }>

/** Small button shown next to a `NavSidebar` item on hover, e.g. "Add". */
export interface NavSidebarAction {
	/** Accessible name and tooltip. */
	label: string
	icon: NavSidebarIcon
	/** Target passed to `onNavigate`; without it the action shows disabled. */
	href?: string
	class?: string
}

/** One `NavSidebar` link. */
export interface NavSidebarItem {
	href: string
	label: string
	/** Glyph before the label; the only thing shown in the icon rail. */
	icon?: NavSidebarIcon
	/** Highlights the item and sets `aria-current="page"`. */
	active?: boolean
	/** Hover actions after the label; hidden in the icon rail. */
	actions?: readonly NavSidebarAction[]
}

/** Items under a heading; without `label` they show without one and don't fold. */
export interface NavSidebarGroup {
	/** Key for folding and `storageKey`; defaults to `label`. */
	id?: string
	label?: string
	items: readonly NavSidebarItem[]
}

export interface NavSidebarProps {
	/** Groups in display order; groups without items are left out. */
	groups: readonly NavSidebarGroup[]
	/** Shows the icon rail: icons only, labels as tooltips, headings as dividers. */
	collapsed?: boolean
	/**
	 * While collapsed, a hovering mouse expands the rail over the content next to
	 * it; it collapses again when the pointer leaves.
	 */
	expandOnHover?: boolean
	/**
	 * Called on an item or action click. Call `event.preventDefault()` to route
	 * in-app; without it links navigate natively and actions via `location.assign`.
	 * Also gets clicks with Ctrl, Cmd, Shift or Alt: return early for those to let
	 * the browser open a new tab or window.
	 */
	onNavigate?: (event: MouseEvent, href: string) => void
	/** Ids of folded groups; makes folding controlled. */
	foldedGroups?: readonly string[]
	/** Called with the new folded ids whenever a heading is toggled. */
	onFoldedGroupsChange?: (ids: string[]) => void
	/** Persists the folded groups in `localStorage` when uncontrolled. */
	storageKey?: string
	/** Accessible name of the `<aside>`. */
	ariaLabel?: string
	/** Rendered above the nav. */
	header?: JSX.Element
	/** Rendered below the nav, e.g. version info. */
	footer?: JSX.Element
	class?: string
}

/** Hover time before the rail expands, so passing over it doesn't flash it open. */
const PEEK_DELAY_MS = 150

function groupId(group: NavSidebarGroup): string | undefined {
	return group.id ?? group.label
}

/**
 * Sidebar navigation of grouped links. Headings fold their groups away; the
 * `collapsed` icon rail shows every group. Doesn't route: handle `onNavigate`.
 */
export function NavSidebar(props: NavSidebarProps): JSX.Element {
	const storageKey = untrack(() => props.storageKey)
	const [ownFolded, setOwnFolded] = createSignal<readonly string[]>(
		loadJson(storageKey, (value) => (isStringArray(value) ? value : undefined)) ?? [],
	)
	const folded = (): readonly string[] => props.foldedGroups ?? ownFolded()

	function toggleGroup(id: string): void {
		const current = folded()
		const next = current.includes(id) ? current.filter((key) => key !== id) : [...current, id]
		if (props.foldedGroups === undefined) {
			setOwnFolded(next)
			saveJson(storageKey, next)
		}
		props.onFoldedGroupsChange?.(next)
	}

	const [peek, setPeek] = createSignal(false)
	let peekTimer: ReturnType<typeof setTimeout> | undefined
	function endPeek(): void {
		clearTimeout(peekTimer)
		peekTimer = undefined
		setPeek(false)
	}
	onCleanup(endPeek)
	// Expanding or collapsing for good ends a peek.
	createEffect(on(() => props.collapsed, endPeek, { defer: true }))
	const peeking = (): boolean => props.collapsed === true && peek()
	const rail = (): boolean => props.collapsed === true && !peek()

	return (
		<aside
			class={cx(
				'nav-sidebar',
				rail() && 'nav-sidebar-collapsed',
				peeking() && 'nav-sidebar-peek',
				props.class,
			)}
			aria-label={props.ariaLabel}
			onPointerEnter={(e) => {
				if (!props.expandOnHover || !props.collapsed || e.pointerType !== 'mouse') return
				clearTimeout(peekTimer)
				peekTimer = setTimeout(() => setPeek(true), PEEK_DELAY_MS)
			}}
			onPointerLeave={endPeek}
		>
			<Show when={props.header !== undefined}>
				<div class="nav-sidebar-header">{props.header}</div>
			</Show>
			<nav class="nav-sidebar-nav">
				<For each={props.groups}>
					{(group) => (
						<Show when={group.items.length > 0}>
							<NavGroup
								group={group}
								collapsed={rail()}
								folded={(id) => folded().includes(id)}
								onToggle={toggleGroup}
								onNavigate={props.onNavigate}
							/>
						</Show>
					)}
				</For>
			</nav>
			<Show when={props.footer !== undefined}>
				<div class="nav-sidebar-footer">{props.footer}</div>
			</Show>
		</aside>
	)
}

function NavGroup(props: {
	group: NavSidebarGroup
	collapsed: boolean
	folded: (id: string) => boolean
	onToggle: (id: string) => void
	onNavigate: NavSidebarProps['onNavigate']
}): JSX.Element {
	const itemsId = `nav-sidebar-group-${createUniqueId()}`
	const id = (): string | undefined => groupId(props.group)
	const isFolded = (): boolean => {
		const key = id()
		return !props.collapsed && key !== undefined && props.folded(key)
	}
	return (
		<div class="nav-sidebar-group">
			<Show when={props.group.label}>
				{(label) => (
					<Show when={!props.collapsed} fallback={<hr class="nav-sidebar-group-label" />}>
						<button
							type="button"
							class="nav-sidebar-group-label"
							aria-expanded={!isFolded()}
							aria-controls={itemsId}
							onClick={() => {
								const key = id()
								if (key !== undefined) props.onToggle(key)
							}}
						>
							<span class="nav-sidebar-group-text">{label()}</span>
							<span aria-hidden="true" class="nav-sidebar-group-chevron">
								<Show when={isFolded()} fallback={<IconChevronDown size={14} />}>
									<IconChevronRight size={14} />
								</Show>
							</span>
						</button>
					</Show>
				)}
			</Show>
			<div id={itemsId} class="nav-sidebar-group-items" hidden={isFolded()}>
				<For each={props.group.items}>
					{(item) => (
						<NavItem
							item={item}
							collapsed={props.collapsed}
							onNavigate={props.onNavigate}
						/>
					)}
				</For>
			</div>
		</div>
	)
}

function NavItem(props: {
	item: NavSidebarItem
	collapsed: boolean
	onNavigate: NavSidebarProps['onNavigate']
}): JSX.Element {
	return (
		<div class={cx('nav-sidebar-item', props.item.active && 'nav-sidebar-item-active')}>
			<a
				href={props.item.href}
				class="nav-sidebar-link"
				aria-current={props.item.active ? 'page' : undefined}
				aria-label={props.collapsed ? props.item.label : undefined}
				title={props.collapsed ? props.item.label : undefined}
				onClick={(e) => props.onNavigate?.(e, props.item.href)}
			>
				<Show when={props.item.icon}>
					{(icon) => (
						<span aria-hidden="true" class="nav-sidebar-icon">
							<Dynamic component={icon()} size={20} />
						</span>
					)}
				</Show>
				<span class="nav-sidebar-text">{props.item.label}</span>
			</a>
			<Show when={!props.collapsed}>
				<For each={props.item.actions}>
					{(action) => (
						<button
							type="button"
							class={cx('nav-sidebar-action', action.class)}
							disabled={action.href === undefined}
							aria-label={action.label}
							title={action.label}
							onClick={(e) => {
								e.stopPropagation()
								const href = action.href
								if (href === undefined) return
								props.onNavigate?.(e, href)
								if (!e.defaultPrevented) location.assign(href)
							}}
						>
							<span aria-hidden="true" class="nav-sidebar-action-icon">
								<Dynamic component={action.icon} size={14} />
							</span>
						</button>
					)}
				</For>
			</Show>
		</div>
	)
}

export interface NavSidebarToggleProps {
	/** Whether the sidebar shows the icon rail. */
	collapsed: boolean
	onCollapsedChange: (collapsed: boolean) => void
	/** Accessible name while collapsed. Defaults to `Expand sidebar`. */
	expandLabel?: string
	/** Accessible name while expanded. Defaults to `Collapse sidebar`. */
	collapseLabel?: string
	class?: string
}

/** Round button switching a `NavSidebar` between full width and the icon rail. */
export function NavSidebarToggle(props: NavSidebarToggleProps): JSX.Element {
	const label = (): string =>
		props.collapsed
			? (props.expandLabel ?? 'Expand sidebar')
			: (props.collapseLabel ?? 'Collapse sidebar')
	return (
		<button
			type="button"
			class={cx('nav-sidebar-toggle', props.class)}
			aria-expanded={!props.collapsed}
			aria-label={label()}
			title={label()}
			onClick={() => props.onCollapsedChange(!props.collapsed)}
		>
			<Show
				when={props.collapsed}
				fallback={<IconChevronsLeft size={14} aria-hidden="true" />}
			>
				<IconChevronsRight size={14} aria-hidden="true" />
			</Show>
		</button>
	)
}
