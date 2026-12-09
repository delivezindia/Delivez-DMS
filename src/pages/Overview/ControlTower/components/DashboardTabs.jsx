import Tabs from '@/components/ui/Tabs.jsx'

const base = '/control-tower'
export const DASHBOARD_TABS = [
  [`${base}/national-dashboard`, 'National'],
  [`${base}/regional-dashboard`, 'Regional'],
  [`${base}/city-dashboard`, 'City'],
  [`${base}/business-dashboard`, 'Business'],
  [`${base}/hub-dashboard`, 'Hub'],
  [`${base}/operations-war-room`, 'War room'],
]

export default function DashboardTabs() {
  return <Tabs items={DASHBOARD_TABS} />
}
