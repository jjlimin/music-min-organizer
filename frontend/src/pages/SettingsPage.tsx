import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../api.ts'
import ConfirmDialog from '../components/ConfirmDialog.tsx'
import Modal from '../components/Modal.tsx'

type TeamLink = { token: string; lan_addresses: string[] }

function CopyButton({ text }: { text: string }) {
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

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const link = useQuery({ queryKey: ['team-link'], queryFn: () => api<TeamLink>('/api/admin/team-link') })
  const [confirming, setConfirming] = useState(false)

  async function regenerate() {
    queryClient.setQueryData(['team-link'], await api<TeamLink>('/api/admin/team-link/regenerate', { method: 'POST' }))
    setConfirming(false)
  }

  const { protocol, hostname, port } = window.location
  const path = link.data ? `/t/${link.data.token}` : ''
  const mainUrl = `${window.location.origin}${path}`
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1'
  const lanUrls = (link.data?.lan_addresses ?? []).map((ip) => `${protocol}//${ip}${port ? `:${port}` : ''}${path}`)

  return (
    <>
      <h1>Settings</h1>
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Team link</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Share this link with singers, musicians and the music director. Anyone with it can view events,
          lyrics and chord sheets, but can't change anything.
        </p>
        {link.isError && <p className="error">{link.error.message}</p>}
        {link.data && (
          <>
            <div className="row link-row">
              <code data-testid="team-link">{mainUrl}</code>
              <CopyButton text={mainUrl} />
              <a className="button" href={path} target="_blank" rel="noreferrer">Open</a>
            </div>
            {isLocal && lanUrls.length > 0 && (
              <div className="notice small stack" style={{ gap: '0.4rem' }}>
                <span>
                  <strong>For phones on the same Wi-Fi</strong>, "localhost" won't work. Use your computer's
                  address instead (try each if there are several):
                </span>
                {lanUrls.map((u) => (
                  <div className="row link-row" key={u}>
                    <code>{u}</code>
                    <CopyButton text={u} />
                  </div>
                ))}
              </div>
            )}
            {isLocal && lanUrls.length === 0 && (
              <p className="notice small" style={{ margin: 0 }}>
                <strong>For phones on the same Wi-Fi</strong>, "localhost" won't work. Replace it with this
                computer's Wi-Fi address (on Windows run <code>ipconfig</code> and use the IPv4 address), for
                example <code>{`${protocol}//192.168.1.20${port ? `:${port}` : ''}${path}`}</code>. To show the
                right address here, set <code>LAN_ADDRESSES</code> in <code>.env</code>.
              </p>
            )}
            <div>
              <button type="button" className="danger" onClick={() => setConfirming(true)}>Make a new link…</button>
            </div>
          </>
        )}
      </section>
      {confirming && (
        <ConfirmDialog
          title="Make a new team link?"
          confirmLabel="Make new link"
          danger
          onConfirm={regenerate}
          onCancel={() => setConfirming(false)}
        >
          <p>The old link will stop working and you will need to share the new one.</p>
        </ConfirmDialog>
      )}
    </>
  )
}
