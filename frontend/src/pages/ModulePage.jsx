import { Card, PageContainer } from '../components/layout/PageContainer'
import { StatusBadge } from '../components/ui/StatusBadge'
import { NAV_ITEMS } from '../navigation'
import { MODULES } from '../modules'

const ENDPOINT_STATUS = {
  implemented: { tone: 'success', label: 'Implemented' },
  external: { tone: 'primary', label: 'External' },
  planned: { tone: 'warning', label: 'Planned' },
}

export function EndpointList({ endpoints }) {
  return (
    <ul className="flex flex-col divide-y divide-border rounded-xl border border-border bg-background">
      {endpoints.map((endpoint) => (
        <li
          key={endpoint.path}
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
        >
          <code className="font-mono text-sm text-foreground">{endpoint.path}</code>
          <StatusBadge tone={ENDPOINT_STATUS[endpoint.status].tone}>
            {ENDPOINT_STATUS[endpoint.status].label}
          </StatusBadge>
        </li>
      ))}
    </ul>
  )
}

export function ModulePage({ moduleId }) {
  const module = MODULES[moduleId]
  const Icon = NAV_ITEMS.find((item) => item.id === moduleId).icon
  const ready = module.endpoints.some((endpoint) => endpoint.status === 'implemented')

  return (
    <PageContainer eyebrow={module.eyebrow} title={module.title} description={module.description}>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-border bg-background px-6 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <Icon className="size-7" aria-hidden="true" />
            </span>
            <div className="flex max-w-md flex-col gap-2">
              <h2 className="font-display text-xl font-semibold text-foreground">
                {ready ? 'Module workspace ready' : 'Module in development'}
              </h2>
              <p className="text-sm text-muted-foreground text-pretty">
                {ready
                  ? 'Backend routes for this module are implemented in the Flask API. Module views mount here inside the shared TerraPulse layout.'
                  : 'The backend contract for this module is defined but not yet implemented. Views will appear here once the API is live.'}
              </p>
            </div>
          </div>
        </Card>
        <Card title="Data sources" description="Backend endpoints this module relies on.">
          <EndpointList endpoints={module.endpoints} />
          <p className="text-xs leading-relaxed text-muted-foreground text-pretty">
            Implemented means the route exists in the Flask backend. If the header shows API
            offline in the cloud preview, the backend is likely not deployed or not reachable
            from that environment. It does not mean these routes are missing.
          </p>
        </Card>
      </div>
    </PageContainer>
  )
}
