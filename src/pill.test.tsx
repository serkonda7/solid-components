import type { JSX } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, expect, test, vi } from 'vitest'
import { Pill } from '.'
import './styles.css'

let dispose: (() => void) | undefined
afterEach(() => {
	dispose?.()
	document.body.innerHTML = ''
})

function mount(pill: () => JSX.Element): HTMLElement {
	const container = document.createElement('div')
	document.body.append(container)
	dispose = render(pill, container)
	const root = container.querySelector<HTMLElement>('.pill')
	if (!root) throw new Error('Missing pill')
	return root
}

/** Resolves `aria-labelledby` the way the accessible name does, including self-references. */
function labelledByText(el: Element): string {
	return (el.getAttribute('aria-labelledby') ?? '')
		.split(' ')
		.map((id) => {
			const ref = document.getElementById(id)
			return ref === el ? el.getAttribute('aria-label') : ref?.textContent
		})
		.join(' ')
}

test('renders static content without buttons', () => {
	const pill = mount(() => <Pill>Draft</Pill>)
	expect(pill.textContent).toBe('Draft')
	expect(pill.querySelector('button')).toBeNull()
	expect(pill.classList.contains('pill-neutral')).toBe(false)
})

test('neutral variant, icon, title and class', () => {
	const Icon = () => <svg class="test-icon" />
	const pill = mount(() => (
		<Pill variant="neutral" icon={Icon} title="Status" class="custom">
			Archived
		</Pill>
	))
	expect(pill.classList.contains('pill-neutral')).toBe(true)
	expect(pill.classList.contains('custom')).toBe(true)
	expect(pill.title).toBe('Status')
	expect(pill.querySelector('.pill-icon .test-icon')).not.toBeNull()
})

test('onClick makes the content a button', () => {
	const onClick = vi.fn()
	const pill = mount(() => <Pill onClick={onClick}>Open</Pill>)
	const button = pill.querySelector<HTMLButtonElement>('.pill-action')
	expect(button?.textContent).toBe('Open')
	button?.click()
	expect(onClick).toHaveBeenCalledOnce()
})

test('remove button is named after the content', () => {
	const onRemove = vi.fn()
	const pill = mount(() => (
		<Pill onRemove={onRemove}>
			<strong>Lighting</strong>
		</Pill>
	))
	const remove = pill.querySelector<HTMLButtonElement>('.pill-remove')
	if (!remove) throw new Error('Missing remove button')
	expect(labelledByText(remove)).toBe('Remove Lighting')
	remove.click()
	expect(onRemove).toHaveBeenCalledOnce()
})

test('removeLabel replaces the name prefix', () => {
	const pill = mount(() => (
		<Pill onRemove={() => {}} removeLabel="Entfernen">
			Licht
		</Pill>
	))
	const remove = pill.querySelector('.pill-remove')
	if (!remove) throw new Error('Missing remove button')
	expect(labelledByText(remove)).toBe('Entfernen Licht')
})

test('clickable and removable pills keep separate buttons', () => {
	const onClick = vi.fn()
	const onRemove = vi.fn()
	const pill = mount(() => (
		<Pill onClick={onClick} onRemove={onRemove}>
			Tag
		</Pill>
	))
	pill.querySelector<HTMLButtonElement>('.pill-remove')?.click()
	expect(onRemove).toHaveBeenCalledOnce()
	expect(onClick).not.toHaveBeenCalled()
	expect(pill.querySelector('button button')).toBeNull()
})

test('disabled pills do not emit', () => {
	const onClick = vi.fn()
	const onRemove = vi.fn()
	const pill = mount(() => (
		<Pill disabled onClick={onClick} onRemove={onRemove}>
			Tag
		</Pill>
	))
	for (const button of pill.querySelectorAll('button')) {
		expect(button.disabled).toBe(true)
		button.click()
	}
	expect(onClick).not.toHaveBeenCalled()
	expect(onRemove).not.toHaveBeenCalled()
})

test('long content truncates within a narrow container', () => {
	const container = document.createElement('div')
	container.style.width = '80px'
	document.body.append(container)
	dispose = render(
		() => <Pill onRemove={() => {}}>A very long tag name that cannot fit</Pill>,
		container,
	)
	const pill = container.querySelector<HTMLElement>('.pill')
	const label = container.querySelector<HTMLElement>('.pill-label')
	if (!pill || !label) throw new Error('Missing pill')
	expect(pill.getBoundingClientRect().width).toBeLessThanOrEqual(80)
	expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
	expect(container.querySelector('.pill-remove')?.getBoundingClientRect().width).toBeGreaterThan(
		0,
	)
})
