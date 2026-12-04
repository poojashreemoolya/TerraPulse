import { Activity, Info, Thermometer, Waves } from 'lucide-react'
import topography from '../../assets/hero-topography.png'
import { useBackendHealth } from '../../hooks/useBackendHealth'
import { MODULES, RISK_LEVELS } from '../../modules'
import { StatusBadge } from '../ui/StatusBadge'

const HEALTH = {
  checking: { tone: 'neutral', label: 'Checking' },
  online: { tone: 'success', label: 'Online' },
  degraded: { tone: 'warning', label: 'Degraded' },
  offline: { tone: 'warning', label: 'Unreachable' },
}

const RISK_BAR_COLORS = {
  low: 'bg-success',
  moderate: 'bg-primary',
  high: 'bg-warning/70',
  critical: 'bg-warning',
}

function implementedCount(moduleId) {
  return MODULES[moduleId].endpoints.filter((endpoint) => endpoint.status === 'implemented')
    .length
}

function InsightCard({ icon: Icon, label, children, className = '' }) {
  return (
    <div
      className={`flex flex-col gap-2 rounded-2xl border border-surface/70 bg-surface/90 p-3.5 shadow-lg shadow-foreground/10 backdrop-blur-md sm:p-4 ${className}`}
    >
      <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span className="flex size-6 items-center justify-center rounded-lg bg-primary-soft text-primary">
          <Icon className="size-3.5" aria-hidden="true" />
        </span>
        {label}
      </p>
      {children}
    </div>
  )
}

export function HeroVisual() {
  const health = HEALTH[useBackendHealth()]

  return (
    <figure className="relative overflow-hidden rounded-3xl border border-border bg-surface shadow-2xl shadow-primary/15">
      <img
        src={topography}
        alt=""
        className="absolute inset-0 size-full object-cover"
        width={1200}
        height={900}
      />
      <div
        className="absolute inset-0 bg-gradient-to-t from-foreground/25 via-transparent to-surface/30"
        aria-hidden="true"
      />

      <div className="relative flex min-h-96 flex-col justify-between gap-6 p-4 sm:min-h-[28rem] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <InsightCard icon={Activity} label="TerraPulse API">
            <StatusBadge tone={health.tone}>{health.label}</StatusBadge>
          </InsightCard>

          <div className="flex flex-col gap-3">
            <InsightCard icon={Thermometer} label="Heat Intelligence">
              <p className="text-sm font-semibold text-foreground">
                {implementedCount('heat')} endpoints implemented
              </p>
            </InsightCard>
            <InsightCard icon={Waves} label="Flood Intelligence" className="hidden sm:flex">
              <p className="text-sm font-semibold text-foreground">
                Weather + water-body context
              </p>
            </InsightCard>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <InsightCard icon={Info} label="Shared risk scale · 0–100" className="w-full sm:max-w-sm">
            <div className="flex gap-1" aria-hidden="true">
              {RISK_LEVELS.map((level) => (
                <span key={level.id} className={`h-1.5 flex-1 rounded-full ${RISK_BAR_COLORS[level.id]}`} />
              ))}
            </div>
            <ul className="grid grid-cols-4 gap-1 text-[11px] leading-tight text-muted-foreground">
              {RISK_LEVELS.map((level) => (
                <li key={level.id} className="flex flex-col">
                  <span className="font-medium text-foreground">{level.label}</span>
                  <span className="font-mono">{level.range}</span>
                </li>
              ))}
            </ul>
          </InsightCard>

          <figcaption className="self-start rounded-full bg-foreground/70 px-3 py-1 text-[11px] font-medium text-primary-foreground backdrop-blur">
            Illustrative terrain · not live data
          </figcaption>
        </div>
      </div>
    </figure>
  )
}
