import { useSyncExternalStore } from 'react'
import { LayoutDashboard, MessageSquareText, Thermometer, Waves } from 'lucide-react'

export const NAV_ITEMS = [
  { id: 'heat', label: 'Heat Intelligence', icon: Thermometer },
  { id: 'flood', label: 'Flood Intelligence', icon: Waves },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'reports', label: 'Community Reports', icon: MessageSquareText },
]

export const DEFAULT_ROUTE = 'dashboard'

const ROUTE_IDS = new Set(NAV_ITEMS.map((item) => item.id))

function readRoute() {
  const id = window.location.hash.replace(/^#\/?/, '')
  return ROUTE_IDS.has(id) ? id : DEFAULT_ROUTE
}

function subscribe(onChange) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute() {
  return useSyncExternalStore(subscribe, readRoute, () => DEFAULT_ROUTE)
}

export function routeHref(id) {
  return `#/${id}`
}
