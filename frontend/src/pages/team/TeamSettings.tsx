import { useParams } from 'react-router'
import CopyButton from '../../components/CopyButton.tsx'

/** Team settings: the share link to pass on to others. Only the admin can make a new one. */
export default function TeamSettings() {
  const { token = '' } = useParams()
  const url = `${window.location.origin}/t/${token}`
  return (
    <main className="team-page">
      <h1>Settings</h1>
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Team link</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Share this link with other singers and musicians. Anyone with it can view events, lyrics and chord
          sheets, but can't change anything.
        </p>
        <div className="row link-row">
          <code data-testid="team-link">{url}</code>
          <CopyButton text={url} />
        </div>
      </section>
    </main>
  )
}
