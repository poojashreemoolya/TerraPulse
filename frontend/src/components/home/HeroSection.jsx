import { ArrowRight, LayoutDashboard } from 'lucide-react'
import { routeHref } from '../../navigation'
import { HeroVisual } from './HeroVisual'

export const OVERVIEW_SECTION_ID = 'dashboard-overview'

function scrollToOverview(event) {
  const target = document.getElementById(OVERVIEW_SECTION_ID)
  if (!target) return
  event.preventDefault()
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  target.focus({ preventScroll: true })
}

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-border bg-gradient-to-b from-primary-soft/60 via-background to-background"
    >
      <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:py-24">
        <div className="hero-reveal flex flex-col items-start gap-6 lg:col-span-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-surface/80 px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-strong shadow-sm shadow-primary/5">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            Hyperlocal climate intelligence
          </p>

          <h1
            id="hero-heading"
            className="font-display text-4xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-5xl lg:text-6xl"
          >
            Understand Your Climate.{' '}
            <span className="text-primary">Stay Ahead of Its Risks.</span>
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-muted-foreground text-pretty sm:text-lg">
            TerraPulse turns weather observations and climate context into heat-risk and
            flood-readiness assessments for the exact coordinate you care about, then pairs
            them with verified reports from the community on the ground.
          </p>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <a
              href={routeHref('heat')}
              className="group inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:bg-primary-strong"
            >
              Explore Climate Intelligence
              <ArrowRight
                className="size-4 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </a>
            <a
              href={routeHref('dashboard')}
              onClick={scrollToOverview}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold text-foreground shadow-sm shadow-foreground/5 transition hover:border-primary/40 hover:text-primary-strong"
            >
              <LayoutDashboard className="size-4" aria-hidden="true" />
              View Dashboard
            </a>
          </div>
        </div>

        <div className="hero-reveal hero-reveal-delay lg:col-span-6">
          <HeroVisual />
        </div>
      </div>
    </section>
  )
}
