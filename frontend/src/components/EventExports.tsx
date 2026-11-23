import { useState } from 'react'
import { api } from '../api.ts'
import type { EventDetail } from '../types.ts'
import { Eye, FileDown, Presentation, Printer } from 'lucide-react'
import Modal from './Modal.tsx'
import SlideDeckPreview from './SlideDeckPreview.tsx'

type Props = {
  event: EventDetail
  /** Inside the mobile "Print & export" modal the modal supplies the heading. */
  showHeading?: boolean
}

type ChordEntry = { position: number; label: string | null; title: string }
type ChordCheck = { included: ChordEntry[]; missing: ChordEntry[] }

/** Export buttons and slide preview for an event (admin only). */
export default function EventExports({ event, showHeading = true }: Props) {
  const [showSlides, setShowSlides] = useState(false)
  const [chordCheck, setChordCheck] = useState<ChordCheck | null>(null)
  const [chordError, setChordError] = useState('')
  const empty = event.lineup.length === 0
  const base = `/api/admin/events/${event.id}/export`
  const chordsUrl = `${base}/chords.pdf`

  function downloadChords() {
    const a = document.createElement('a')
    a.href = chordsUrl
    a.download = ''
    document.body.appendChild(a)
    a.click()
    a.remove()
    setChordCheck(null)
  }

  async function startChordPacket() {
    setChordError('')
    setChordCheck(null)
    try {
      const check = await api<ChordCheck>(`${base}/chords/check`)
      if (check.included.length === 0) {
        setChordError('None of the songs in this lineup has a chord sheet yet.')
      } else if (check.missing.length > 0) {
        setChordCheck(check) // show the warning first
      } else {
        downloadChords()
      }
    } catch (err) {
      setChordError(err instanceof Error ? err.message : 'Could not check chord sheets')
    }
  }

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
        <button type="button" disabled={empty} onClick={startChordPacket} data-testid="chord-packet">
          <FileDown size={18} aria-hidden="true" /> Download chord packet
        </button>
        <button type="button" disabled={empty} onClick={() => setShowSlides(true)}>
          <Eye size={18} aria-hidden="true" /> Preview slides
        </button>
      </div>

      {chordError && <p className="error notice" style={{ margin: 0 }}>{chordError}</p>}
      {chordCheck && (
        <div className="notice stack" style={{ gap: '0.5rem' }} data-testid="chord-warning">
          <span>These songs have no chord sheet and will be left out:</span>
          <ul style={{ margin: 0 }}>
            {chordCheck.missing.map((m) => (
              <li key={m.position}>{m.position}. {m.label ? `${m.label}: ` : ''}{m.title}</li>
            ))}
          </ul>
          <div className="row">
            <button type="button" className="primary" onClick={downloadChords}>
              Download anyway ({chordCheck.included.length} song{chordCheck.included.length === 1 ? '' : 's'})
            </button>
            <button type="button" onClick={() => setChordCheck(null)}>Cancel</button>
          </div>
        </div>
      )}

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
