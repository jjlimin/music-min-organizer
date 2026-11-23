import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  title: string
  onClose: () => void
  children: ReactNode
  /** Buttons at the bottom. When `onSubmit` is set, a `<button>` without a type submits the form. */
  footer?: ReactNode
  /** Makes the modal a form; Enter in a field submits it. */
  onSubmit?: (e: FormEvent) => void
  /** True when the user has typed something; closing then asks "Discard changes?" first. */
  dirty?: boolean
  /** small: confirmations; large: wide content such as the slide preview. */
  size?: 'small' | 'normal' | 'large'
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The app's one modal. Uses the native <dialog> (rest of the page becomes inert), keeps Tab
 * focus inside, closes on Esc / backdrop click / Cancel, and is rendered into <body> so its
 * form is never nested in a page form.
 */
export default function Modal({ title, onClose, children, footer, onSubmit, dirty = false, size = 'normal' }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [askDiscard, setAskDiscard] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function requestClose() {
    if (dirty) setAskDiscard(true)
    else onClose()
  }

  function keepFocusInside(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key !== 'Tab' || !ref.current) return
    e.stopPropagation() // a nested modal handles its own Tab; don't let the outer one see it
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null,
    )
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    // React events bubble through portals; don't let this reach a surrounding page form.
    e.stopPropagation()
    onSubmit?.(e)
  }

  const body = (
    <>
      <h2 id={titleId} className="modal-title">{title}</h2>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </>
  )

  return createPortal(
    <dialog
      ref={ref}
      className={`dialog modal ${size}`}
      aria-labelledby={titleId}
      // Esc: the browser fires "cancel"; we decide whether to close.
      onCancel={(e) => {
        // React bubbles a nested modal's "cancel" up here too; only handle our own.
        if (e.target !== ref.current) return
        e.preventDefault()
        if (!askDiscard) requestClose()
      }}
      // A click on the <dialog> element itself (not its content) is a click on the backdrop.
      onClick={(e) => {
        if (e.target === ref.current) requestClose()
      }}
      onKeyDown={keepFocusInside}
    >
      {onSubmit ? (
        <form onSubmit={submit} className="modal-content" noValidate>{body}</form>
      ) : (
        <div className="modal-content">{body}</div>
      )}
      {askDiscard && (
        <Modal title="Discard changes?" size="small" onClose={() => setAskDiscard(false)}
          footer={
            <>
              <button type="button" onClick={() => setAskDiscard(false)} autoFocus>Keep editing</button>
              <button type="button" className="danger" onClick={onClose}>Discard</button>
            </>
          }
        >
          <p>What you typed will be lost.</p>
        </Modal>
      )}
    </dialog>,
    document.body,
  )
}
