import { useEffect, useState } from 'react'
import ReportForm from '../components/ReportForm'
import ReportList from '../components/ReportList'
import { fetchReports } from '../services/api'

function CommunityReportsPage({ onReportCreated }) {
  const [reports, setReports] = useState([])
  const [filterType, setFilterType] = useState('')
  const [reloadCount, setReloadCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false

    fetchReports({ reportType: filterType })
      .then((items) => {
        if (!ignore) {
          setReports(items)
          setError('')
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.message || 'Failed to load reports.')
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
  }, [filterType, reloadCount])

  function handleFilterTypeChange(nextType) {
    if (nextType === filterType) {
      return
    }
    setIsLoading(true)
    setError('')
    setFilterType(nextType)
  }

  function handleRetry() {
    setIsLoading(true)
    setError('')
    setReloadCount((count) => count + 1)
  }

  function handleReportSubmitted() {
    if (onReportCreated) {
      onReportCreated()
    }
    setIsLoading(true)
    setError('')
    if (filterType !== '') {
      setFilterType('')
      return
    }
    setReloadCount((count) => count + 1)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Community Reports
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Report local heat, waterlogging, or flooding and review observations
          from your neighborhood.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <ReportForm onReportSubmitted={handleReportSubmitted} />
        </div>
        <div className="lg:col-span-7">
          <ReportList
            reports={reports}
            isLoading={isLoading}
            error={error}
            onRetry={handleRetry}
            filterType={filterType}
            onFilterTypeChange={handleFilterTypeChange}
          />
        </div>
      </div>
    </div>
  )
}

export default CommunityReportsPage
