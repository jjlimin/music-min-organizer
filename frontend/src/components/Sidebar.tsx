import { useState, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { PanelLeftClose, PanelLeftOpen, type LucideIcon } from 'lucide-react'

export type NavEntry = { to: string; label: string; icon: LucideIcon; end?: boolean }

const STORAGE_KEY = 'sidebar-expanded'

function readExpanded(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * The app shell shared by the admin and the team view: a left sidebar on desktop that can be
 * expanded (icon + label) or collapsed (icons only), and a bottom tab bar on phones.
 */
export default function Shell({ nav, footer, children }: { nav: NavEntry[]; footer?: ReactNode; children: ReactNode }) {
  const [expanded, setExpanded] = useState(readExpanded)

  function toggle() {
    setExpanded((open) => {
      try {
        localStorage.setItem(STORAGE_KEY, open ? '0' : '1')
      } catch {
        /* storage blocked: the choice just isn't remembered */
      }
      return !open
    })
  }

  const ToggleIcon = expanded ? PanelLeftClose : PanelLeftOpen
  return (
    <div className={`shell${expanded ? ' expanded' : ''}`}>
      {/* Same markup on every screen size; CSS turns it into a bottom tab bar on phones. */}
      <nav className="sidebar" aria-label="Main">
        <div className="sidebar-top">
          <span className="sidebar-brand" aria-hidden="true">♪</span>
          <button
            type="button"
            className="sidebar-toggle"
            onClick={toggle}
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
          >
            <ToggleIcon size={20} aria-hidden="true" />
          </button>
        </div>
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="nav-item">
            <Icon size={22} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
        {footer}
      </nav>
      {children}
    </div>
  )
}
