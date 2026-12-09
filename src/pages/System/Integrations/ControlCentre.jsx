import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { SYS, dlq, queuedFor, stOf, sysM } from './services/integrations.js'
import { ConnButtons, IP, stTone, useMe } from './components/shared.jsx'

const SCREEN = { oms: 'oms', wms: 'wms', app: 'offline-sync', pay: 'finance', erp: 'finance', hrms: 'crew', mer: 'merchant-systems', gps: 'api-monitoring', sms: 'api-monitoring' }

/* ---------- Integration control centre ---------- */
const TOOLS = [['API monitoring', 'Latency, errors and availability per endpoint', 'api-monitoring'], ['OMS event log', 'Every OMS event and its outcome', 'oms-event-log'], ['Event replay & webhooks', 'Message history, response codes, replay', 'event-replay-and-webhooks'], ['Failed transactions', 'Error, attempts, retry or discard; duplicates blocked', 'failed-transactions'], ['Data reconciliation', 'OMS, WMS, finance and DMS compared', 'data-reconciliation'], ['Offline sync', 'Crew phones waiting to sync', 'offline-sync'], ['Integration credentials', 'Keys, rotation and expiry', 'integration-credentials'], ['Event schema versions', 'Versions accepted and migration', 'event-schema-versions'], ['Integration audit log', 'Who changed what', 'integration-audit-log']]

export default function ControlCentre({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const admin = role === 'super_admin'
  const n = (s) => SYS.filter((x) => stOf(x[0]) === s).length
  return (
    <>
      <PageHead title="Integration control centre" sub="Live status of every system DMS exchanges data with. Open a system to see its integration screen." />
      <Kpis items={[{ v: n('Connected'), l: 'Connected', tone: 'g' }, { v: n('Degraded'), l: 'Degraded', tone: 'y' }, { v: n('Disconnected'), l: 'Disconnected', tone: 'r' }, { v: dlq().filter((d) => d.st === 'Failed').length, l: 'Failed transactions', tone: 'r', to: `${IP}failed-transactions` }]} />
      <Card title="Systems">
        <Table cols={['System', 'Carries', 'Health', 'Status', '']}>
          {SYS.map(([k, n2, c]) => {
            const m = sysM(k, queuedFor(k))
            return (
              <tr key={k} className={m.st === 'Connected' ? '' : 'bg-accent/5'}>
                <Td><Link className="font-semibold underline" to={`${IP}${SCREEN[k]}`}>{n2}</Link></Td>
                <Td>{c}</Td>
                <Td className="text-[13.5px]">{m.st === 'Disconnected' ? 'No response' : `p95 ${m.p95} ms · ${m.err}% errors · ${m.rpm}/min`}</Td>
                <Td><Badge tone={stTone(m.st)}>{m.st}</Badge></Td>
                <Td>{admin && !readOnly ? <ConnButtons k={k} by={by} toast={toast} /> : <small className="text-muted">Admin only</small>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">A disconnected system stops replays and retries for it, and shows as down in the header status, Security › Business continuity and Offline › Backup communication.</p>
      </Card>
      <Card title="Failure and recovery tools">
        <Table cols={['Screen', 'What it does', '']}>
          {TOOLS.map(([a, b, s]) => <tr key={s}><Td>{a}</Td><Td>{b}</Td><Td><Link className="font-semibold underline" to={`${IP}${s}`}>Open</Link></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
