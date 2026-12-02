import { createSignal } from 'solid-js'
import { ColorInput } from '../../src'

export function ColorInputExample() {
	const [color, setColor] = createSignal('#3b82f6')

	return (
		<>
			<h1>ColorInput example</h1>
			<p>Type a hex value or use the color picker.</p>

			<section class="color-input-demo">
				<ColorInput value={color()} onInput={setColor} />
				<p>
					Value: <code>{color()}</code>
				</p>
			</section>
		</>
	)
}
