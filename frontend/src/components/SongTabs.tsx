import { useSearchParams } from 'react-router'
import ChordSheetView from './ChordSheetView.tsx'
import { chunkLyrics } from '../lyrics.ts'
import type { SongSummary } from '../types.ts'

/** Team view of one song: Lyrics / Chords tabs (kept in ?view=) and its YouTube link. */
export default function SongTabs({ song, videoUrl, token }: { song: SongSummary; videoUrl: string | null; token: string }) {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'chords' ? 'chords' : 'lyrics'
  return (
    <>
      <div className="row" style={{ margin: '0.9rem 0' }}>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={view === 'lyrics'} className={view === 'lyrics' ? 'on' : ''} onClick={() => setParams({})}>
            Lyrics
          </button>
          <button role="tab" aria-selected={view === 'chords'} className={view === 'chords' ? 'on' : ''} onClick={() => setParams({ view: 'chords' })}>
            Chords
          </button>
        </div>
        {videoUrl && (
          <a className="button" href={videoUrl} target="_blank" rel="noreferrer" data-testid="video-link">
            ▶ YouTube
          </a>
        )}
      </div>

      {view === 'lyrics' ? (
        <div className="team-lyrics" data-testid="team-lyrics">
          {chunkLyrics(song.lyrics).map((stanza, i) => <p key={i}>{stanza}</p>)}
          {!song.lyrics.trim() && <p className="muted">No lyrics for this song yet.</p>}
        </div>
      ) : song.chord_file ? (
        <ChordSheetView src={`/api/team/${token}/songs/${song.id}/chord-file`} file={song.chord_file} />
      ) : (
        <p className="muted">No chord sheet for this song yet.</p>
      )}
    </>
  )
}
