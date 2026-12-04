import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { NAV_ITEMS, routeHref } from '../../navigation'
import { useBackendHealth } from '../../hooks/useBackendHealth'
import { BrandMark } from './BrandMark'
import { StatusBadge } from '../ui/StatusBadge'

const HEALTH_LABELS = {
  checking: { tone: 'neutral', label: 'Checking API' },
  online: { tone: 'success', label: 'API online' },
  degraded: { tone: 'warning', label: 'API degraded' },
  offline: { tone: 'warning', label: 'API offline' },
}

function NavLink({ item, active, onNavigate, variant }) {
  const Icon = item.icon
  const base =
    variant === 'mobile'
      ? 'flex items-center gap-3 rounded-xl px-4 py-3 text-base'
      : 'flex items-center gap-2 rounded-full px-4 py-2 text-sm'
  const state = active
    ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25'
    : 'text-muted-foreground hover:bg-primary-soft hover:text-primary-strong'

  return (
    <a
      href={routeHref(item.id)}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`${base} ${state} font-medium transition-colors`}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      {item.label}
    </a>
  )
}

export function Header({ activeRoute }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const health = HEALTH_LABELS[useBackendHealth()]
  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="sticky top-0 z-[1000] border-b border-border bg-surface/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <BrandMark onNavigate={closeMenu} />

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1 rounded-full border border-border bg-background p-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <NavLink item={item} active={item.id === activeRoute} variant="desktop" />
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-flex" role="status">
            <StatusBadge tone={health.tone}>{health.label}</StatusBadge>
          </span>
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-xl border border-border text-foreground hover:bg-primary-soft lg:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
            <span className="sr-only">{menuOpen ? 'Close navigation' : 'Open navigation'}</span>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Primary mobile"
          className="border-t border-border bg-surface px-4 pb-4 pt-2 sm:px-6 lg:hidden"
        >
          <ul className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <NavLink
                  item={item}
                  active={item.id === activeRoute}
                  onNavigate={closeMenu}
                  variant="mobile"
                />
              </li>
            ))}
          </ul>
          <div className="flex pt-3 sm:hidden" role="status">
            <StatusBadge tone={health.tone}>{health.label}</StatusBadge>
          </div>
        </nav>
      )}
    </header>
  )
}
