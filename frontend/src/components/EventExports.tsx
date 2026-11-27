import { useState } from 'react'
import type { EventDetail } from '../types.ts'
import { Eye, Presentation, Printer } from 'lucide-react'
import Modal from './Modal.tsx'
import SlideDeckPreview from './SlideDeckPreview.tsx'
import { useChordPacket } from './useChordPacket.tsx'

type Props = {
  event: EventDetail
  /** Inside the mobile "Print & export" modal the modal supplies the heading. */
  showHeading?: boolean
}

/** Export buttons and slide preview for an event (admin only). */
export default function EventExports({ event, showHeading = true }: Props) {
  const [showSlides, setShowSlides] = useState(false)
  const empty = event.lineup.length === 0
  const base = `/api/admin/events/${event.id}/export`
  const chords = useChordPacket(base, empty)

  return (
    <div className="exports stack" data-testid="exports">
      {showHeading && <h2 className="exports-title">Print &amp; export</h2>}
      {empty && <p className="muted small" style={{ margin: 0 }}>Add songs to the lineup first.</p>}
      <div className="export-actions">
        {empty ? (
          <button type="button" disabled><Presentation size={18} aria-hidden="true" /> Download PowerPoint</button>
        ) : (
          <a className="button" href={`${base}/slides.pptx`} download data-testid="download-pptx">
            <Presentation size={18} aria-hidden="true" /> Download PowerPoint
          </a>
        )}
        {empty ? (
          <button type="button" disabled><Printer size={18} aria-hidden="true" /> Print lyrics</button>
        ) : (
          <a className="button" href={`/admin/events/${event.id}/print`} target="_blank" rel="noreferrer" data-testid="print-lyrics">
            <Printer size={18} aria-hidden="true" /> Print lyrics
          </a>
        )}
        {chords.button}
        <button type="button" disabled={empty} onClick={() => setShowSlides(true)}>
          <Eye size={18} aria-hidden="true" /> Preview slides
        </button>
      </div>

      {chords.notices}

      {showSlides && !empty && (
        <Modal
          title="Slide preview"
          size="large"
          onClose={() => setShowSlides(false)}
          footer={<button type="button" className="primary" onClick={() => setShowSlides(false)}>Close</button>}
        >
          <SlideDeckPreview lineup={event.lineup} />
        </Modal>
      )}
    </div>
  )
}
