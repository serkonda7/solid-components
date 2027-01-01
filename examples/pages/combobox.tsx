import { IconDoor, IconMapPin, IconStarFilled } from '@tabler/icons-solidjs'
import { createSignal, Show } from 'solid-js'
import { Combobox, type ComboboxOption, MultiCombobox } from '../../src'
import { productOptions } from '../products'

const roomOptions: ComboboxOption[] = [
	['Reception', '', 'Berlin'],
	['Server room', 'Building A > Basement', 'Berlin'],
	['Goods in', 'Hall 4', 'Munich'],
	['Office 2.14', 'Hall 4 > Floor 2', 'Munich'],
].map(([label, chain, site], i) => ({
	value: i + 1,
	label,
	detail: [chain, { text: site, icon: IconMapPin }],
	icon: IconDoor,
	disabled: label === 'Goods in',
}))

export function ComboboxExample() {
	const [product, setProduct] = createSignal('')
	const [added, setAdded] = createSignal<string>()
	const [room, setRoom] = createSignal('')
	const [productSet, setProductSet] = createSignal<string[]>([])
	const [remote, setRemote] = createSignal('')
	const [results, setResults] = createSignal<ComboboxOption[]>([])
	const [loading, setLoading] = createSignal(false)
	let timer: ReturnType<typeof setTimeout> | undefined
	/** Stands in for a server that takes a moment. */
	function searchProducts(query: string) {
		clearTimeout(timer)
		setResults([])
		setLoading(query !== '')
		if (query === '') return
		timer = setTimeout(() => {
			const text = query.toLowerCase()
			setResults(productOptions.filter((o) => o.label.toLowerCase().includes(text)))
			setLoading(false)
		}, 500)
	}
	const [ranking, setRanking] = createSignal<string[]>(['1', '2', '3'])

	return (
		<>
			<h1>Combobox example</h1>
			<p>
				Type to filter the options.
				<span class="desktop-hint">
					{' '}
					Use the arrow keys to move, Enter to pick and Escape to close. Tab moves to the
					next field.
				</span>
			</p>

			<section class="combobox-demo">
				<label for="product-combobox">Product</label>
				<Combobox
					id="product-combobox"
					value={product()}
					onChange={setProduct}
					options={productOptions}
					emptyLabel="No product"
					onAdd={(query) => setAdded(query)}
					addLabel="Add product"
				/>
				<label for="quantity-input">Quantity</label>
				<input id="quantity-input" type="number" min="1" value="1" />
				<p>
					Selected value: <code>{product() || '(none)'}</code>
					<Show when={added() !== undefined}>
						{' '}
						· Add requested with name <code>{added() || '(empty)'}</code>
					</Show>
				</p>
			</section>

			<h2>Detail columns</h2>
			<p>
				Muted columns after the label, here the path and site of each room. Goods in is
				<code>disabled</code>.
			</p>
			<section class="combobox-demo">
				<label for="room-combobox">Room</label>
				<Combobox
					id="room-combobox"
					value={room()}
					onChange={setRoom}
					options={roomOptions}
					emptyLabel="No room"
				/>
			</section>

			<h2>Searching on a server</h2>
			<p>
				<code>onSearch</code> receives the typed text once typing pauses.
			</p>
			<section class="combobox-demo">
				<label for="remote-combobox">Product</label>
				<Combobox
					id="remote-combobox"
					value={remote()}
					onChange={setRemote}
					onSearch={searchProducts}
					minSearchLength={2}
					options={results()}
					loading={loading()}
				/>
			</section>

			<h2>MultiCombobox</h2>
			<p>
				Picked products show as chips and leave the list, which stays open for the next
				pick. Backspace in the empty search removes the last chip.
			</p>

			<section class="combobox-demo">
				<label for="products-combobox">Products</label>
				<MultiCombobox
					id="products-combobox"
					values={productSet()}
					onChange={setProductSet}
					options={productOptions}
					placeholder="Any product"
				/>
				<p>
					Selected values: <code>{JSON.stringify(productSet())}</code>
				</p>
			</section>

			<h3>Sortable</h3>
			<p>
				With <code>sortable</code>, chips can be dragged into a new order.{' '}
				<code>chipStart</code> marks the first one as the favorite.
			</p>

			<section class="combobox-demo">
				<label for="ranking-combobox">Ranking</label>
				<MultiCombobox
					id="ranking-combobox"
					values={ranking()}
					onChange={setRanking}
					options={productOptions}
					sortable
					chipStart={(_value, index) => (
						<Show when={index === 0}>
							<span
								class="chip-favorite"
								role="img"
								title="Favorite"
								aria-label="Favorite"
							>
								<IconStarFilled size={12} aria-hidden="true" />
							</span>
						</Show>
					)}
				/>
				<p>
					Order: <code>{JSON.stringify(ranking())}</code>
				</p>
			</section>
		</>
	)
}
