import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { phones } from '@/pages/InsightsGovernance/OfflineContinuity/services/offline.js'
import { SYS, dlq, queuedFor, recon, sysM } from './services/integrations.js'
import { ConnButtons, IP, stTone, useMe } from './components/shared.jsx'

/* ---------- Monitoring centre ---------- */
export default function MonitoringCentre({ readOnly }) {
  const { orders, stations } = useNetwork()
  const { by } = useMe()
  const toast = useToast()
  const M = SYS.map((s) => [s, sysM(s[0], queuedFor(s[0]))])
  const N = dlq().filter((d) => d.st === 'Failed')
  const P = phones(stations).filter((p) => p.q)
  const alert = (m) => m.err > 1 || m.p95 > 1000 || m.q > 100 || m.st === 'Disconnected'
  return (
    <>
      <PageHead title="Integration monitoring centre" sub="Health of every connection between DMS, OMS, WMS, the crew app, payments, messaging, HRMS, ERP and merchants." />
      <Kpis items={[{ v: `${M.filter((x) => x[1].st === 'Connected').length} / ${M.length}`, l: 'Healthy', tone: 'g' }, { v: N.length, l: 'Failed transactions', tone: 'r', to: `${IP}failed-transactions` }, { v: P.length, l: 'Crew phones with unsynced data', tone: 'y', to: `${IP}offline-sync` }, { v: recon(orders).M.length, l: 'Records out of sync', tone: 'r', to: `${IP}data-reconciliation` }]} />
      {N.length > 0 && <Card><div className="flex items-center justify-between gap-2"><p className="font-semibold text-accent">{N.length} integration error{N.length > 1 ? 's' : ''} need attention</p><Link className="font-semibold underline" to={`${IP}failed-transactions`}>Open</Link></div></Card>}
      <Card title="Connections">
        <Table cols={['System', 'Carries', 'Status', 'Uptime 24 h', 'p95 latency', 'Calls/min#', 'Error rate', 'Queue#', '']}>
          {M.map(([[k, n, c], m]) => (
            <tr key={k} className={alert(m) ? 'bg-accent/5' : ''}>
              <Td className="font-semibold">{n}</Td>
              <Td>{c}</Td>
              <Td><Badge tone={stTone(m.st)}>{m.st}</Badge></Td>
              <Td>{m.up}%</Td>
              <Td className={m.p95 > 1000 ? 'font-semibold text-accent' : ''}>{m.p95} ms</Td>
              <Td num>{m.rpm}</Td>
              <Td className={m.err > 1 ? 'font-semibold text-accent' : ''}>{m.err}%</Td>
              <Td num className={m.q > 100 ? 'font-semibold text-accent' : ''}>{m.q}</Td>
              <Td>{!readOnly && <ConnButtons k={k} by={by} toast={toast} />}</Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Highlighted when the error rate passes 1%, p95 latency passes 1 s, a queue passes 100 messages or the system is disconnected. Queue includes failed transactions waiting for that system.</p>
      </Card>
    </>
  )
}
