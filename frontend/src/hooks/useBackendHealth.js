import { useEffect, useState } from 'react'

const HEALTH_POLL_MS = 60_000

export function useBackendHealth() {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    let controller

    async function check() {
      controller?.abort()
      controller = new AbortController()
      try {
        const response = await fetch('/api/health', { signal: controller.signal })
        if (response.ok) setStatus('online')
        else setStatus(response.status >= 502 && response.status <= 504 ? 'offline' : 'degraded')
      } catch (error) {
        if (error.name !== 'AbortError') setStatus('offline')
      }
    }

    check()
    const interval = setInterval(check, HEALTH_POLL_MS)
    return () => {
      clearInterval(interval)
      controller?.abort()
    }
  }, [])

  return status
}
