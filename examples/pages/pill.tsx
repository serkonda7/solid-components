import { IconCircleCheck, IconTag } from '@tabler/icons-solidjs'
import { createSignal, For } from 'solid-js'
import { Pill } from '../../src'

const initialTags = ['Lighting', 'Outdoor', 'Smart home', 'Sale']

export function PillExample() {
	const [tags, setTags] = createSignal(initialTags)
	const [clicks, setClicks] = createSignal(0)

	return (
		<>
			<h1>Pill example</h1>
			<p>Static, clickable and removable pills.</p>

			<section class="pill-demo">
				<h2>Variants</h2>
				<div class="pill-demo-row">
					<Pill>Accent</Pill>
					<Pill variant="neutral">Neutral</Pill>
					<Pill icon={IconCircleCheck}>With icon</Pill>
					<Pill disabled onRemove={() => {}}>
						Disabled
					</Pill>
				</div>

				<h2>Removable</h2>
				<ul class="pill-demo-row" style={{ margin: 0, padding: 0, 'list-style': 'none' }}>
					<For each={tags()}>
						{(tag) => (
							<li>
								<Pill
									icon={IconTag}
									onRemove={() => setTags((all) => all.filter((t) => t !== tag))}
								>
									{tag}
								</Pill>
							</li>
						)}
					</For>
				</ul>
				<button type="button" onClick={() => setTags(initialTags)}>
					Reset tags
				</button>

				<h2>Clickable</h2>
				<div class="pill-demo-row">
					<Pill variant="neutral" onClick={() => setClicks((n) => n + 1)}>
						Clicked {clicks()} times
					</Pill>
				</div>

				<h2>Narrow container</h2>
				<p>Long content truncates. Drag the box's corner to resize it.</p>
				<div class="pill-demo-narrow">
					<Pill onRemove={() => {}}>A very long tag name that does not fit</Pill>
				</div>
			</section>
		</>
	)
}
