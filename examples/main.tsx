import { render } from 'solid-js/web'
import App from './App'
import { inMobileFrame, setupMobileFrame } from './mobile-frame'

const root = document.getElementById('root')

if (inMobileFrame) setupMobileFrame()
if (root) render(() => <App />, root)
