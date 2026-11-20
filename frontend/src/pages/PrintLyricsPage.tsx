import { useState, type CSSProperties } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { api } from '../api.ts'
import { formatDate } from '../format.ts'
import { chunkLyrics } from '../lyrics.ts'
import type { EventDetail } from '../types.ts'

const FONT_SIZES = [9, 9.5, 10, 10.5, 11, 11.5, 12]

function readPref(key: string, fallback: number, allowed: number[]): number {
  try {
    const v = Number(localStorage.getItem(key))
    return allowed.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}

function savePref(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value))
  } catch {
    /* private mode etc. */
  }
}

/** Condensed lyrics packet for singers: whole lineup in as few pages as possible. Admin only. */
export default function PrintLyricsPage() {
  const { id } = useParams()
  const event = useQuery({ queryKey: ['event', id], queryFn: () => api<EventDetail>(`/api/admin/events/${id}`) })
  const [cols, setCols] = useState(() => readPref('print.cols', 2, [1, 2, 3]))
  const [size, setSize] = useState(() => readPref('print.size', 10.5, FONT_SIZES))

  if (event.isPending) return <p className="muted">Loading…</p>
  if (event.isError) return <p className="error">{event.error.message}</p>
  const e = event.data
  const seen = new Set<number>()

  return (
    <div className="print-page">
      <div className="print-controls row">
        <Link to={`/admin/events/${e.id}`}>← Back to event</Link>
        <label className="row" style={{ flexDirection: 'row', alignItems: 'center' }}>
          Columns
          <select
            value={cols}
            aria-label="Columns"
            onChange={(ev) => { const v = Number(ev.target.value); setCols(v); savePref('print.cols', v) }}
          >
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="row" style={{ flexDirection: 'row', alignItems: 'center' }}>
          Font size
          <select
            value={size}
            aria-label="Font size"
            onChange={(ev) => { const v = Number(ev.target.value); setSize(v); savePref('print.size', v) }}
          >
            {FONT_SIZES.map((n) => <option key={n} value={n}>{n} pt</option>)}
          </select>
        </label>
        <button className="primary" onClick={() => window.print()}>Print…</button>
        <span className="muted small">Tip: choose "Save as PDF" in the print dialog to keep a copy.</span>
      </div>

      <article
        className="print-sheet"
        data-testid="print-sheet"
        style={{ '--cols': cols, '--font': `${size}pt` } as CSSProperties}
      >
        <header className="print-head">
          <h1>{e.name}</h1>
          <div className="print-meta">
            {formatDate(e.date)}
            {e.time && ` · ${e.time}`}
            {e.location && ` · ${e.location}`}
          </div>
          <ol className="print-lineup">
            {e.lineup.map((item) => (
              <li key={item.id}>
                {item.label && <b>{item.label}:</b>} {item.song.title}
              </li>
            ))}
          </ol>
        </header>

        <div className="print-songs">
          {e.lineup.map((item) => {
            const repeat = seen.has(item.song.id)
            seen.add(item.song.id)
            const stanzas = repeat ? [] : chunkLyrics(item.song.lyrics)
            const heading = (
              <h2>
                {item.label && <span className="print-label">{item.label} — </span>}
                {item.song.title}
              </h2>
            )
            return (
              <section className="print-song" key={item.id} data-testid="print-song">
                {/* Keep the heading together with the first stanza. */}
                <div className="stanza">
                  {heading}
                  {repeat ? (
                    <p className="print-note">(lyrics above)</p>
                  ) : stanzas.length === 0 ? (
                    <p className="print-note">(no lyrics)</p>
                  ) : (
                    <p>{stanzas[0]}</p>
                  )}
                </div>
                {stanzas.slice(1).map((s, i) => (
                  <div className="stanza" key={i}><p>{s}</p></div>
                ))}
              </section>
            )
          })}
        </div>
      </article>
    </div>
  )
}
