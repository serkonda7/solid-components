/** True inside the phone-sized iframe of the mobile view. */
export const inMobileFrame = window.frameElement !== null

/** The window whose URL hash selects the page: the frame follows the outer one. */
export const hostWindow: Window = inMobileFrame ? window.parent : window

/** An iframe gives real viewport media queries and units, but keeps the desktop's
 * pointer, so touch styles have to be switched on by hand. */
function applyTouchStyles() {
	for (const sheet of document.styleSheets) {
		for (const rule of sheet.cssRules) {
			if (
				rule instanceof CSSMediaRule &&
				rule.media.mediaText.includes('(pointer: coarse)')
			) {
				rule.media.mediaText = 'all'
			}
		}
	}
}

export function setupMobileFrame() {
	document.documentElement.classList.add('in-mobile-frame')

	applyTouchStyles()
	// Vite's dev server replaces the styles on hot updates.
	new MutationObserver(applyTouchStyles).observe(document.head, {
		childList: true,
		subtree: true,
	})

	// Page links navigate the outer window, which keeps its sidebar and history right.
	document.addEventListener('click', (e) => {
		if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return
		const link = e.target instanceof Element ? e.target.closest('a') : null
		const href = link?.getAttribute('href')
		if (!href?.startsWith('#')) return
		e.preventDefault()
		hostWindow.location.hash = href
	})
}
