const ACCENT_STYLES = {
  sky: {
    iconWrap: 'bg-sky-100 text-sky-700',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    borderTop: 'border-t-sky-500',
  },
  orange: {
    iconWrap: 'bg-orange-100 text-orange-700',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    borderTop: 'border-t-orange-500',
  },
  teal: {
    iconWrap: 'bg-teal-100 text-teal-700',
    badge: 'bg-teal-50 text-teal-800 border-teal-200',
    borderTop: 'border-t-teal-600',
  },
}

function SummaryCard({
  title,
  value,
  subtitle,
  badgeText,
  footer,
  accent = 'teal',
  icon: Icon,
}) {
  const styles = ACCENT_STYLES[accent] || ACCENT_STYLES.teal

  return (
    <article
      className={`rounded-2xl border border-slate-200 border-t-4 ${styles.borderTop} bg-white p-5 shadow-sm transition hover:shadow-md`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-600">{title}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
        </div>

        {Icon && (
          <div className={`rounded-xl p-2.5 ${styles.iconWrap}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      {subtitle && (
        <p className="mt-2 text-sm text-slate-600">{subtitle}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        {badgeText && (
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles.badge}`}
          >
            {badgeText}
          </span>
        )}
        {footer && <span className="text-xs text-slate-500">{footer}</span>}
      </div>
    </article>
  )
}

export default SummaryCard
