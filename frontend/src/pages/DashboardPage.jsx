import { useEffect, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Flame,
  MessageSquareText,
  RefreshCw,
  Waves,
} from 'lucide-react'
import ReportCard from '../components/ReportCard'
import SummaryCard from '../components/SummaryCard'
import { fetchDashboardSummary } from '../services/api'

function formatRiskFooter(latestRisk) {
  if (!latestRisk) {
    return 'Latest risk: No assessment yet'
  }
  const level = latestRisk.risk_level
    ? latestRisk.risk_level.charAt(0).toUpperCase() + latestRisk.risk_level.slice(1)
    : 'Unknown'
  return `Latest risk: ${level} (${latestRisk.risk_score}/100)`
}

function DashboardPage({ onNavigateToReports, refreshTrigger = 0 }) {
  const [summary, setSummary] = useState(null)
  const [reloadCount, setReloadCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false

    fetchDashboardSummary()
      .then((data) => {
        if (!ignore) {
          setSummary(data)
          setError('')
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.message || 'Failed to load dashboard summary.')
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false)
        }
      })

    return () => {
      ignore = true
    }
  }, [reloadCount, refreshTrigger])

  function handleRefresh() {
    setIsLoading(true)
    setError('')
    setReloadCount((count) => count + 1)
  }

  const flood = summary?.flood || {
    total_reports: 0,
    flood_reports: 0,
    waterlogging_reports: 0,
    high_severity_reports: 0,
    latest_risk: null,
  }
  const heat = summary?.heat || {
    total_reports: 0,
    high_severity_reports: 0,
    latest_risk: null,
  }
  const community = summary?.community_reports || {
    total: 0,
    unverified: 0,
    verified: 0,
    resolved: 0,
  }
  const recentReports = summary?.recent_reports || []

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Climate Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Overview of hyperlocal flood, heat, and community climate reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {onNavigateToReports && (
            <button
              type="button"
              onClick={onNavigateToReports}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-teal-800"
            >
              Submit Report
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-14 text-center text-sm text-slate-500">
          Loading dashboard summary...
        </div>
      )}

      {!isLoading && error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">Could not load dashboard data</p>
              <p className="mt-1 text-rose-700">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRefresh}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-rose-800 shadow-sm hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      )}

      {!isLoading && !error && summary && (
        <>
          <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <SummaryCard
              title="Flood & Waterlogging"
              value={flood.total_reports}
              subtitle={`${flood.flood_reports} flood · ${flood.waterlogging_reports} waterlogging`}
              badgeText={`${flood.high_severity_reports} high severity`}
              footer={formatRiskFooter(flood.latest_risk)}
              accent="sky"
              icon={Waves}
            />

            <SummaryCard
              title="Extreme Heat"
              value={heat.total_reports}
              subtitle="Reported heat events"
              badgeText={`${heat.high_severity_reports} high severity`}
              footer={formatRiskFooter(heat.latest_risk)}
              accent="orange"
              icon={Flame}
            />

            <SummaryCard
              title="Community Reports"
              value={community.total}
              subtitle={`${community.unverified} unverified · ${community.verified} verified`}
              badgeText={`${community.resolved} resolved`}
              footer={`${summary.alerts_count ?? 0} alerts logged`}
              accent="teal"
              icon={MessageSquareText}
            />
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Recent Community Reports
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Latest observations submitted by community members.
                </p>
              </div>

              {onNavigateToReports && (
                <button
                  type="button"
                  onClick={onNavigateToReports}
                  className="inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:text-teal-800"
                >
                  View all &amp; submit
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {recentReports.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No community reports submitted yet.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Submit a report to see live flood and heat activity here.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {recentReports.map((report) => (
                  <ReportCard key={report.id} report={report} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default DashboardPage
