import { useState } from 'react'
import { api } from '../api.ts'
import type { EventDetail } from '../types.ts'
import SlideDeckPreview from './SlideDeckPreview.tsx'

type Props = { event: EventDetail; dirty: boolean }

type ChordEntry = { position: number; label: string | null; title: string }
type ChordCheck = { included: ChordEntry[]; missing: ChordEntry[] }

/** Export buttons and slide preview for a saved event (admin only). */
export default function EventExports({ event, dirty }: Props) {
  const [showSlides, setShowSlides] = useState(false)
  const [chordCheck, setChordCheck] = useState<ChordCheck | null>(null)
  const [chordError, setChordError] = useState('')
  const empty = event.lineup.length === 0
  const blocked = dirty || empty
  const reason = empty ? 'Add songs to the lineup first.' : 'Save your changes first.'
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
        <button type="button" disabled={blocked} onClick={startChordPacket} data-testid="chord-packet">
          Download chord packet
        </button>
        <button type="button" className="link" onClick={() => setShowSlides((s) => !s)} disabled={empty}>
          {showSlides ? 'Hide slide preview' : 'Preview slides'}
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
        <>
          {dirty && <p className="muted small">Preview shows the last saved lineup.</p>}
          <SlideDeckPreview lineup={event.lineup} />
        </>
      )}
    </section>
  )
}
