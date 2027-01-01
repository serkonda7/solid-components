import { createSignal } from 'solid-js'
import { SearchBar } from '../../src'

export function SearchBarExample() {
	const [search, setSearch] = createSignal('')

	return (
		<>
			<h1>SearchBar example</h1>
			<p class="desktop-hint">Press Ctrl/Cmd+K anywhere to focus the search.</p>

			<section class="search-bar-demo">
				<SearchBar value={search()} onInput={setSearch} />
				<p>
					Query: <code>{search() || '(empty)'}</code>
				</p>
			</section>
		</>
	)
}
