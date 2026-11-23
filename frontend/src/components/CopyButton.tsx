import { useState } from 'react'
import Modal from './Modal.tsx'

/** Copies text to the clipboard, or shows it in a popup to copy by hand when the browser blocks that. */
export default function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard is blocked (e.g. plain http on a LAN address): let the user copy it by hand.
      setManual(true)
    }
  }
  return (
    <>
      <button type="button" onClick={copy}>{copied ? 'Copied ✓' : 'Copy'}</button>
      {manual && (
        <Modal
          title="Copy this link"
          onClose={() => setManual(false)}
          footer={<button type="button" className="primary" onClick={() => setManual(false)}>Done</button>}
        >
          <p className="muted small">Your browser didn't allow automatic copying. Select the link and copy it.</p>
          <input readOnly value={text} aria-label="Team link" autoFocus onFocus={(e) => e.currentTarget.select()} />
        </Modal>
      )}
    </>
  )
}
