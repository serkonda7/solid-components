import {
	IconChevronDown,
	IconCopy,
	IconDots,
	IconFileExport,
	IconPencil,
	IconTrash,
} from '@tabler/icons-solidjs'
import { createSignal } from 'solid-js'
import { DropdownMenu } from '../../src'

const roles = ['Admin', 'Member', 'Guest']

export function DropdownMenuExample() {
	const [last, setLast] = createSignal('none')
	const [canDelete, setCanDelete] = createSignal(true)
	const [role, setRole] = createSignal('Member')

	return (
		<>
			<h1>DropdownMenu example</h1>
			<p>
				Select a button to open its menu.
				<span class="desktop-hint">
					{' '}
					You can also focus it and press an arrow key. Letters jump to an item.
				</span>
			</p>

			<div class="actions">
				<DropdownMenu
					ariaLabel="More actions"
					title="More actions"
					class="dropdown-menu-demo-trigger"
					align="start"
					items={[
						{ label: 'Edit', icon: IconPencil, onSelect: () => setLast('Edit') },
						{ label: 'Clone', icon: IconCopy, onSelect: () => setLast('Clone') },
						{
							label: 'Export',
							icon: IconFileExport,
							disabled: true,
							onSelect: () => setLast('Export'),
						},
						'separator',
						canDelete() && {
							label: 'Delete',
							icon: IconTrash,
							danger: true,
							onSelect: () => setLast('Delete'),
						},
					]}
				>
					<IconDots size={16} aria-hidden="true" />
				</DropdownMenu>
				<DropdownMenu
					class="dropdown-menu-demo-trigger"
					align="start"
					items={[
						{ heading: 'Role' },
						...roles.map((name) => ({
							label: name,
							detail: name === role() ? 'current' : undefined,
							disabled: name === role(),
							onSelect: () => setRole(name),
						})),
					]}
				>
					{role()}
					<IconChevronDown size={14} aria-hidden="true" />
				</DropdownMenu>
			</div>
			<label>
				<input
					type="checkbox"
					checked={canDelete()}
					onChange={(e) => setCanDelete(e.currentTarget.checked)}
				/>{' '}
				Offer “Delete”
			</label>
			<p>
				Last action: <code>{last()}</code>
			</p>
		</>
	)
}
