import { Activity } from 'lucide-react'
import { routeHref, DEFAULT_ROUTE } from '../../navigation'

export function BrandMark({ onNavigate }) {
  return (
    <a
      href={routeHref(DEFAULT_ROUTE)}
      onClick={onNavigate}
      className="flex items-center gap-3 rounded-xl"
      aria-label="TerraPulse home"
    >
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm shadow-primary/30">
        <Activity className="size-5" aria-hidden="true" strokeWidth={2.25} />
      </span>
      <span className="flex flex-col leading-tight">
        <span className="font-display text-lg font-semibold tracking-tight text-foreground">
          TerraPulse
        </span>
        <span className="text-xs text-muted-foreground">Hyperlocal climate intelligence</span>
      </span>
    </a>
  )
}
