import {
	IconBuilding,
	IconDownload,
	IconHome,
	IconPlus,
	IconServer,
	IconSettings,
	IconUsers,
} from '@tabler/icons-solidjs'
import { createSignal } from 'solid-js'
import { Modal, NavSidebar, type NavSidebarGroup, NavSidebarToggle } from '../../src'

export function NavSidebarExample() {
	const [current, setCurrent] = createSignal('/home')
	const [collapsed, setCollapsed] = createSignal(false)
	const [drawerOpen, setDrawerOpen] = createSignal(false)

	const groups = (): NavSidebarGroup[] => {
		const item = (href: string, label: string, icon: typeof IconHome) => ({
			href,
			label,
			icon,
			active: current() === href,
		})
		return [
			{ items: [item('/home', 'Home', IconHome)] },
			{
				label: 'Inventory',
				items: [
					{
						...item('/devices', 'Devices', IconServer),
						actions: [
							{ label: 'Add device', icon: IconPlus, href: '/devices/add' },
							{
								label: 'Import devices',
								icon: IconDownload,
								href: '/devices/import',
							},
						],
					},
					{
						...item('/sites', 'Sites', IconBuilding),
						actions: [{ label: 'Add site (coming soon)', icon: IconPlus }],
					},
				],
			},
			{
				label: 'Administration',
				items: [
					item('/users', 'Users', IconUsers),
					item('/settings', 'Settings', IconSettings),
				],
			},
		]
	}

	const onNavigate = (e: MouseEvent, href: string) => {
		e.preventDefault()
		setCurrent(href)
		setDrawerOpen(false)
	}

	return (
		<>
			<h1>NavSidebar example</h1>
			<p>
				Fold a group with its heading (saved in local storage), switch to the icon rail with
				the round toggle<span class="desktop-hint"> (hover the rail to peek)</span>, or open
				the same nav as a drawer.
			</p>

			<section class="nav-sidebar-demo">
				<NavSidebar
					groups={groups()}
					collapsed={collapsed()}
					expandOnHover
					onNavigate={onNavigate}
					storageKey="example-nav-sidebar"
					ariaLabel="Example navigation"
					footer={collapsed() ? 'v1' : 'v1.0.0 · built today'}
				/>
				<div class="nav-sidebar-demo-content">
					<NavSidebarToggle collapsed={collapsed()} onCollapsedChange={setCollapsed} />
					<p>
						Current page: <code>{current()}</code>
					</p>
					<button type="button" onClick={() => setDrawerOpen(true)}>
						Open as drawer
					</button>
				</div>
			</section>

			<Modal
				open={drawerOpen()}
				onClose={() => setDrawerOpen(false)}
				title="Navigation"
				placement="start"
			>
				<NavSidebar
					groups={groups()}
					onNavigate={onNavigate}
					storageKey="example-nav-sidebar"
				/>
			</Modal>
		</>
	)
}
