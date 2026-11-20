import { useState } from 'react'
import type { EventDetail } from '../types.ts'
import SlideDeckPreview from './SlideDeckPreview.tsx'

type Props = { event: EventDetail; dirty: boolean }

/** Export buttons and slide preview for a saved event (admin only). */
export default function EventExports({ event, dirty }: Props) {
  const [showSlides, setShowSlides] = useState(false)
  const empty = event.lineup.length === 0
  const blocked = dirty || empty
  const reason = empty ? 'Add songs to the lineup first.' : 'Save your changes first.'
  const base = `/api/admin/events/${event.id}/export`

  return (
    <section className="card stack" data-testid="exports">
      <h2 style={{ margin: 0 }}>Print &amp; export</h2>
      {blocked && <p className="muted small" style={{ margin: 0 }}>{reason}</p>}
      <div className="row">
        {blocked ? (
          <button type="button" disabled>Download PowerPoint</button>
        ) : (
          <a className="button" href={`${base}/slides.pptx`} download data-testid="download-pptx">
            Download PowerPoint
          </a>
        )}
        {blocked ? (
          <button type="button" disabled>Print lyrics</button>
        ) : (
          <a className="button" href={`/admin/events/${event.id}/print`} target="_blank" rel="noreferrer" data-testid="print-lyrics">
            Print lyrics
          </a>
        )}
        <button type="button" className="link" onClick={() => setShowSlides((s) => !s)} disabled={empty}>
          {showSlides ? 'Hide slide preview' : 'Preview slides'}
        </button>
      </div>
      {showSlides && !empty && (
        <>
          {dirty && <p className="muted small">Preview shows the last saved lineup.</p>}
          <SlideDeckPreview lineup={event.lineup} />
        </>
      )}
    </section>
  )
}
