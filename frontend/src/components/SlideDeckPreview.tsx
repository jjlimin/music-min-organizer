import { Fragment } from 'react'
import { slideFontCqw, toSlides } from '../lyrics.ts'
import type { LineupItem } from '../types.ts'

/** The whole event's slides, in the same order as the PowerPoint export. */
export default function SlideDeckPreview({ lineup }: { lineup: LineupItem[] }) {
  let n = 0
  return (
    <div className="slides grid" data-testid="deck-preview">
      {lineup.map((item) => (
        <Fragment key={item.id}>
          <div className="slide slide-title" data-testid="deck-slide">
            <div className="slide-text">
              {item.label && <div className="slide-label">{item.label}</div>}
              <div className="slide-song">{item.song.title}</div>
            </div>
            <span className="slide-num">{++n}</span>
          </div>
          {toSlides(item.song.lyrics).map((lines, i) => (
            <div className="slide" data-testid="deck-slide" key={i}>
              <div className="slide-text" style={{ fontSize: `${slideFontCqw(lines)}cqw` }}>
                {lines.map((line, j) => <div className="slide-line" key={j}>{line}</div>)}
              </div>
              <span className="slide-num">{++n}</span>
            </div>
          ))}
        </Fragment>
      ))}
    </div>
  )
}
