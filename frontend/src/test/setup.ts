// Runs before every component test file (see `setupFiles` in vite.config.ts).
import '@testing-library/jest-dom/vitest' // adds matchers such as toBeInTheDocument, toBeDisabled
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Testing Library only unmounts rendered components by itself when test globals are on.
// They are off here, so unmount after each test to keep tests independent. Also undo any
// faked globals (fetch from test/fakeApi.ts) so one test's fake server can't leak into the next.
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks() // undo vi.spyOn, e.g. on window.print
  localStorage.clear() // the sidebar and print page remember choices there
})

// jsdom has no <dialog> behaviour yet. Our Modal calls showModal(), so give jsdom a minimal
// version: it only toggles the `open` attribute (no inert page, no top layer). Esc is tested
// by firing the dialog's "cancel" event, which is what a real browser sends.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}
