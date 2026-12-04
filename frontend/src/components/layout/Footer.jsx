import { NAV_ITEMS, routeHref } from '../../navigation'

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-start md:justify-between lg:px-8">
        <div className="flex max-w-md flex-col gap-2">
          <p className="font-display text-base font-semibold text-foreground">TerraPulse</p>
          <p className="text-sm text-muted-foreground text-pretty">
            Hyperlocal climate intelligence for heat-risk assessment, flood readiness and
            community environmental awareness. Risk categories are application conventions, not
            validated hazard thresholds.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  href={routeHref(item.id)}
                  className="text-muted-foreground transition-colors hover:text-primary-strong"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          {`© ${new Date().getFullYear()} TerraPulse. Climate data provided through the TerraPulse API.`}
        </p>
      </div>
    </footer>
  )
}
