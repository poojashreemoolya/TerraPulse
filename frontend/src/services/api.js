import { apiUrl } from './apiBase'
async function requestJson(url, options = {}) {
  let response
  try {
    response = await fetch(url, options)
  } catch {
    throw new Error(
      'Unable to reach the backend server. Make sure Flask is running on port 5000.',
    )
  }

  let data
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok || (data && data.success === false)) {
    const message =
      data?.error ||
      `Request failed with status ${response.status}. Make sure the backend server is running.`
    throw new Error(message)
  }

  return data
}

export async function fetchReports({ reportType = '', severity = '' } = {}) {
  const params = new URLSearchParams()
  if (reportType) {
    params.set('report_type', reportType)
  }
  if (severity) {
    params.set('severity', severity)
  }

  const query = params.toString()
  const url = query
  ? apiUrl(`/api/reports?${query}`)
  : apiUrl('/api/reports')
  const data = await requestJson(url)
  return data.reports || []
}

export async function submitReport(reportData) {
  const data = await requestJson(apiUrl('/api/reports'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(reportData),
  })
  return data.report
}

export async function fetchDashboardSummary() {
  const data = await requestJson(apiUrl('/api/dashboard'))
  return data.summary
}
