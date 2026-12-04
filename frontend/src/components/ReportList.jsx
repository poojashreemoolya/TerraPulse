import { AlertCircle, RefreshCw } from 'lucide-react'
import ReportCard from './ReportCard'

const FILTER_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'flood', label: 'Flood' },
  { value: 'waterlogging', label: 'Waterlogging' },
  { value: 'heat', label: 'Heat' },
]

function ReportList({
  reports,
  isLoading,
  error,
  onRetry,
  filterType,
  onFilterTypeChange,
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Submitted Reports
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            {reports.length} {reports.length === 1 ? 'report' : 'reports'} shown
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((option) => {
            const active = filterType === option.value
            return (
              <button
                key={option.value || 'all'}
                type="button"
                onClick={() => onFilterTypeChange(option.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {isLoading && (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
          Loading community reports...
        </div>
      )}

      {!isLoading && error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">
              <p className="font-medium">Could not load reports</p>
              <p className="mt-1 text-rose-700">{error}</p>
            </div>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-rose-800 shadow-sm hover:bg-rose-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Try again
            </button>
          )}
        </div>
      )}

      {!isLoading && !error && reports.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No community reports yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Use the form to submit the first report for your area.
          </p>
        </div>
      )}

      {!isLoading && !error && reports.length > 0 && (
        <ul className="space-y-3">
          {reports.map((report) => (
            <ReportCard key={report.id} report={report} />
          ))}
        </ul>
      )}
    </section>
  )
}

export default ReportList
