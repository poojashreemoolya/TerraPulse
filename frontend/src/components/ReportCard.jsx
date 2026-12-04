import {
  Clock,
  Droplets,
  ExternalLink,
  Flame,
  MapPin,
  Waves,
} from 'lucide-react'

const TYPE_STYLES = {
  flood: {
    label: 'Flood',
    badgeClass: 'bg-sky-100 text-sky-800',
    Icon: Waves,
  },
  waterlogging: {
    label: 'Waterlogging',
    badgeClass: 'bg-indigo-100 text-indigo-800',
    Icon: Droplets,
  },
  heat: {
    label: 'Extreme Heat',
    badgeClass: 'bg-orange-100 text-orange-800',
    Icon: Flame,
  },
}

const SEVERITY_STYLES = {
  low: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-amber-100 text-amber-800',
  high: 'bg-rose-100 text-rose-800',
}

function formatLabel(value) {
  if (!value) return ''
  return value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function formatDate(timestamp) {
  if (!timestamp) return 'Just now'
  const normalized = timestamp.includes('T')
    ? timestamp
    : `${timestamp.replace(' ', 'T')}Z`
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return timestamp
  return date.toLocaleString()
}

function isSafeHttpUrl(url) {
  if (!url) return false
  return url.startsWith('http://') || url.startsWith('https://')
}

function ReportCard({ report }) {
  const typeInfo = TYPE_STYLES[report.report_type] || TYPE_STYLES.flood
  const TypeIcon = typeInfo.Icon
  const severityBadge =
    SEVERITY_STYLES[report.severity] || 'bg-slate-100 text-slate-800'

  return (
    <li className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${typeInfo.badgeClass}`}
          >
            <TypeIcon className="h-3.5 w-3.5" />
            {typeInfo.label}
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${severityBadge}`}
          >
            {formatLabel(report.severity)} severity
          </span>
        </div>

        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          {formatLabel(report.verification_status)}
        </span>
      </div>

      <p className="mt-2.5 break-words text-sm text-slate-800">
        {report.description || (
          <span className="italic text-slate-400">No description provided.</span>
        )}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-slate-400" />
          {Number(report.latitude).toFixed(4)},{' '}
          {Number(report.longitude).toFixed(4)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 text-slate-400" />
          {formatDate(report.created_at)}
        </span>
        {isSafeHttpUrl(report.photo_url) && (
          <a
            href={report.photo_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View photo
          </a>
        )}
      </div>
    </li>
  )
}

export default ReportCard
