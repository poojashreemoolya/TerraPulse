export function PageContainer({
  eyebrow,
  title,
  description,
  actions,
  headingLevel: Heading = 'h1',
  children,
}) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex max-w-2xl flex-col gap-2">
          {eyebrow && (
            <p className="text-sm font-medium uppercase tracking-wider text-primary">{eyebrow}</p>
          )}
          <Heading className="font-display text-3xl font-semibold tracking-tight text-foreground text-balance sm:text-4xl">
            {title}
          </Heading>
          {description && (
            <p className="text-base text-muted-foreground text-pretty">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
      {children}
    </div>
  )
}

export function Card({ title, description, children, className = '' }) {
  return (
    <section
      className={`flex flex-col gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 shadow-sm shadow-foreground/5 sm:p-6 ${className}`}
    >
      {(title || description) && (
        <div className="flex flex-col gap-1">
          {title && (
            <h2 className="font-display text-lg font-semibold text-foreground">{title}</h2>
          )}
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      )}
      {children}
    </section>
  )
}
