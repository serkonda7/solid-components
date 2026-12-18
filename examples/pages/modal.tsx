import { createSignal } from 'solid-js'
import { Modal } from '../../src'

export function ModalExample() {
	const [open, setOpen] = createSignal(false)
	const [name, setName] = createSignal('Aurora Lamp')
	const [dirty, setDirty] = createSignal(false)
	const [discardOpen, setDiscardOpen] = createSignal(false)

	let answerDiscard: (discard: boolean) => void = () => {}

	function confirmDiscard(): boolean | Promise<boolean> {
		if (!dirty()) return true
		setDiscardOpen(true)
		return new Promise((resolve) => {
			answerDiscard = (discard) => {
				setDiscardOpen(false)
				resolve(discard)
			}
		})
	}

	function closeRename(): void {
		setOpen(false)
		setDirty(false)
	}

	return (
		<>
			<h1>Modal example</h1>
			<p>
				Close with Escape, a backdrop click, the close button, or the form buttons. With
				unsaved changes, <code>onBeforeClose</code> asks first.
			</p>

			<section class="modal-demo">
				<button type="button" onClick={() => setOpen(true)}>
					Rename product
				</button>
				<p>
					Name: <code>{name()}</code>
				</p>
				<Modal
					open={open()}
					onBeforeClose={confirmDiscard}
					onClose={closeRename}
					title="Rename product"
					resizable
					footer={
						<>
							<button
								type="button"
								onClick={async () => {
									// Skips onBeforeClose when closed directly, so ask here too.
									if (await confirmDiscard()) closeRename()
								}}
							>
								Cancel
							</button>
							<button type="submit" form="rename-form">
								Save
							</button>
						</>
					}
				>
					<form
						id="rename-form"
						class="modal-demo-form"
						onSubmit={(e) => {
							e.preventDefault()
							setName(String(new FormData(e.currentTarget).get('name')))
							closeRename()
						}}
					>
						<label for="rename-input">Name</label>
						<input
							id="rename-input"
							name="name"
							value={name()}
							autofocus
							onInput={(e) => {
								setDirty(e.currentTarget.value !== name())
							}}
						/>
					</form>
				</Modal>
				<Modal
					open={discardOpen()}
					onClose={() => answerDiscard(false)}
					title="Discard changes?"
					hideCloseButton
					footer={
						<>
							<button type="button" onClick={() => answerDiscard(false)}>
								Keep editing
							</button>
							<button type="button" onClick={() => answerDiscard(true)}>
								Discard
							</button>
						</>
					}
				>
					Your new name hasn't been saved.
				</Modal>
			</section>
		</>
	)
}
