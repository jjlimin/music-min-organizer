import type { ChordFile } from '../types.ts'

type Props = { src: string; file: ChordFile }

/** Shows an uploaded chord sheet: images inline, PDFs embedded with an "Open PDF" link. */
export default function ChordSheetView({ src, file }: Props) {
  if (file.mime.startsWith('image/')) {
    return (
      <a href={src} target="_blank" rel="noreferrer" className="chord-image">
        <img src={src} alt={`Chord sheet: ${file.name}`} />
      </a>
    )
  }
  return (
    <div className="chord-pdf">
      <a className="button" href={src} target="_blank" rel="noreferrer">
        Open PDF: {file.name}
      </a>
      <object data={src} type="application/pdf" aria-label={file.name}>
        <p className="muted small">This browser can't show the PDF here. Use the button above.</p>
      </object>
    </div>
  )
}
