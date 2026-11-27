import { useState } from 'react'
import { FileDown } from 'lucide-react'
import { api } from '../api.ts'

type ChordEntry = { position: number; label: string | null; title: string }
type ChordCheck = { included: ChordEntry[]; missing: ChordEntry[] }

/**
 * "Download chord packet" button plus its notices. Clicking checks the lineup first and
 * warns about songs without a chord sheet before downloading.
 *
 * Returned separately so the caller can put the button in a row of actions and the
 * full-width error/warning below it.
 *
 * @param base URL prefix serving `/chords/check` and `/chords.pdf` (admin export route or team route)
 */
export function useChordPacket(base: string, disabled = false) {
  const [chordCheck, setChordCheck] = useState<ChordCheck | null>(null)
  const [chordError, setChordError] = useState('')

  function downloadChords() {
    const a = document.createElement('a')
    a.href = `${base}/chords.pdf`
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

  const button = (
    <button type="button" disabled={disabled} onClick={startChordPacket} data-testid="chord-packet">
      <FileDown size={18} aria-hidden="true" /> Download chord packet
    </button>
  )

  const notices = (
    <>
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
    </>
  )

  return { button, notices }
}
