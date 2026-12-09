import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { rowsOf } from '@/pages/System/MasterData/services/masterData.js'
import { Badge, Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { NCH, NT, escAfter, setNt, smsAtRisk } from './services/admin.js'
import { say, useMe } from './components/shared.jsx'

/* ---------- Notification settings ---------- */
export default function NotificationSettings({ readOnly }) {
  useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const risk = smsAtRisk()
  return (
    <>
      <PageHead title="Notification settings" sub="Channels used for each notification category. If nobody acknowledges, the notification escalates to the next level." />
      {risk.length > 0 && (
        <Card><p className="text-[14.5px]"><Badge tone="y">SMS gateway degraded</Badge> {risk.join(', ')} use SMS and may arrive late. <Link className="font-semibold underline" to="/integrations/integration-control-centre">Check Integrations</Link></p></Card>
      )}
      <Card title="Channels">
        <Table cols={['Category', ...NCH.map((c) => (c === 'App' ? 'In app' : c)), 'Escalate if unacknowledged']}>
          {Object.keys(NT).map((c) => (
            <tr key={c}>
              <Td><b>{c}</b></Td>
              {NCH.map((ch) => <Td key={ch}><input type="checkbox" aria-label={`${c} by ${ch}`} disabled={readOnly || ch === 'App'} checked={NT[c].includes(ch)} onChange={(e) => say(toast, setNt(c, ch, e.target.checked, by))} /></Td>)}
              <Td>{escAfter(c)} min → next level</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">In-app notifications cannot be switched off.</p>
      </Card>
      <Card title="Templates">
        <Table cols={['Code', 'Trigger', 'Channel', 'Template · language']}>{rowsOf('ntf').map((r) => <tr key={r[0]}>{r.map((x, i) => <Td key={i} className={i ? '' : 'font-mono'}>{x}</Td>)}</tr>)}</Table>
        <p className="mt-2 text-[13.5px] text-muted">From the <Link className="font-semibold underline" to="/master-data/master-records">Notification master</Link>.</p>
      </Card>
    </>
  )
}
