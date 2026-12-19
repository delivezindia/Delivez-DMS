import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Card, PageHead, Table, Td, useToast } from '@/components/ui'
import { ICC, iccSt, iccToggle, sysM } from './services/integrations.js'
import { IP, isAdmin, say, useMe } from './components/shared.jsx'

/* ---------- Integration control centre ---------- */
const TOOLS = [['API monitoring', 'Latency, error rate, endpoint availability', 'api-monitoring'], ['Webhook history', 'Event source, destination, delivery result', 'event-replay-and-webhooks'], ['Failed events', 'Error reason, attempts, next retry', 'failed-transactions'], ['Event replay', 'Authorised replay with duplicate protection', 'event-replay-and-webhooks'], ['Dead-letter queue', 'Unresolved processing failures', 'failed-transactions'], ['Reconciliation', 'Compare OMS, WMS and DMS records', 'data-reconciliation'], ['Offline synchronisation', 'Buffered events, conflicts, resolution', 'offline-sync'], ['Integration credentials', 'Secure configuration and key rotation', 'integration-credentials'], ['Event schema versions', 'Compatibility and migration status', 'event-schema-versions'], ['OMS event log', 'Event ID, payload, processing, retries', 'oms-event-log'], ['WMS–DMS handover', 'Package reconciliation and custody acceptance', '/hub-operations/warehouse-handover']]
const PILL = { g: 'bg-ok/10 text-ok', y: 'bg-brand-soft text-ink', r: 'bg-accent/10 text-accent' }

export default function ControlCentre({ readOnly }) {
  useNetwork()
  const { by, role } = useMe()
  const toast = useToast()
  const ad = isAdmin(role) && !readOnly
  return (
    <>
      <PageHead title="Integration control centre" sub="Live status of every system DMS exchanges data with. Select a system to open its integration screen." />
      <section data-card className="mb-4 rounded-lg bg-shell p-[18px] text-white">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="font-display text-[19px] font-bold">Integration Control Centre</h2>
          <span aria-hidden="true">🔌</span>
        </div>
        <p className="mb-1.5 text-[13.5px] text-[#bbb]">Simulated integration status · refreshed every 15 minutes</p>
        <div>
          {ICC.map(([k, ic, n, d, to]) => {
            const [st, c] = iccSt(k)
            const m = sysM(k)
            return (
              <div key={k} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-shell-line py-2.5">
                <Link to={to} className="min-w-0 flex-[1_1_240px] hover:underline">
                  <b className="block">{ic} {n}</b>
                  <small className="block text-[#bbb]">{d}</small>
                  <small className="block font-mono text-[12px] text-[#bbb]">p95 {m.p95} ms · {m.err}% errors · {m.rpm}/min</small>
                </Link>
                <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ${PILL[c]}`}>{st}</span>
                {ad && <button className="text-[13.5px] font-semibold text-brand hover:underline" onClick={() => say(toast, iccToggle(k, by))}>{st === 'Disconnected' ? 'Reconnect' : 'Simulate outage'}</button>}
              </div>
            )
          })}
        </div>
      </section>
      <Card title="Failure and recovery tools">
        <Table cols={['Screen', 'Functions', '']}>
          {TOOLS.map(([a, b, s]) => <tr key={a}><Td className="font-semibold">{a}</Td><Td className="text-[13.5px]">{b}</Td><Td><Link className="font-semibold text-info hover:underline" to={s.startsWith('/') ? s : `${IP}${s}`}>Open</Link></Td></tr>)}
        </Table>
      </Card>
    </>
  )
}
