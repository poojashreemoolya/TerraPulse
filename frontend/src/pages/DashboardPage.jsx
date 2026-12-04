import { ArrowRight } from 'lucide-react'
import { HeroSection, OVERVIEW_SECTION_ID } from '../components/home/HeroSection'
import { Card, PageContainer } from '../components/layout/PageContainer'
import { StatusBadge } from '../components/ui/StatusBadge'
import { NAV_ITEMS, routeHref } from '../navigation'
import { MODULES, RISK_LEVELS } from '../modules'

const MODULE_IDS = ['heat', 'flood', 'reports']

export function DashboardPage() {
  const overview = MODULES.dashboard

  return (
    <>
      <HeroSection />
      <div id={OVERVIEW_SECTION_ID} tabIndex={-1} className="scroll-mt-20 outline-none">
        <OverviewContent overview={overview} />
      </div>
    </>
  )
}

function OverviewContent({ overview }) {
  return (
    <PageContainer
      eyebrow={overview.eyebrow}
      title={overview.title}
      description={overview.description}
      headingLevel="h2"
    >
      <div className="grid gap-6 md:grid-cols-3">
        {MODULE_IDS.map((id) => {
          const module = MODULES[id]
          const Icon = NAV_ITEMS.find((item) => item.id === id).icon
          const live = module.endpoints.some((endpoint) => endpoint.status === 'implemented')
          return (
            <a
              key={id}
              href={routeHref(id)}
              className="group flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-6 shadow-sm shadow-foreground/5 transition hover:border-primary/40 hover:shadow-md hover:shadow-primary/10"
            >
              <div className="flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <StatusBadge tone={live ? 'success' : 'warning'}>
                  {live ? 'API implemented' : 'API planned'}
                </StatusBadge>
              </div>
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-lg font-semibold text-foreground">
                  {module.title}
                </h2>
                <p className="text-sm text-muted-foreground text-pretty">{module.description}</p>
              </div>
              <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary-strong">
                Open module
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </a>
          )
        })}
      </div>

      <Card
        title="Risk scale"
        description="Shared 0–100 scoring used across heat and flood assessments. Categories are application conventions, not validated hazard thresholds."
      >
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {RISK_LEVELS.map((level) => (
            <li
              key={level.id}
              className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3"
            >
              <StatusBadge tone={level.tone}>{level.label}</StatusBadge>
              <span className="font-mono text-sm text-muted-foreground">{level.range}</span>
            </li>
          ))}
        </ul>
      </Card>
    </PageContainer>
  )
}
