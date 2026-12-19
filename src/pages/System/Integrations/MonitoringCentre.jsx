import { Link } from 'react-router-dom'
import { useNetwork } from '@/hooks/useNetwork.js'
import { Badge, Card, Kpis, PageHead, Table, Td } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { INTDOWN, SYS, dlq, intDown, offl, recon, sysM } from './services/integrations.js'
import { Cap, IP, od, useMe } from './components/shared.jsx'

/* ---------- Integration monitoring centre ---------- */
export default function MonitoringCentre({ readOnly }) {
  const { orders, stations } = useNetwork()
  const { by } = useMe()
  const M = SYS.map((s) => [s, sysM(s[0])])
  const N = dlq().filter((d) => d.st === 'Failed')
  return (
    <>
      <PageHead title="Integration monitoring centre" sub="Health of every connection between DMS, OMS, WMS, the crew app, payments, messaging, HRMS and merchants." />
      <Kpis items={[{ v: `${M.filter((x) => x[1].hs === 'Healthy').length} / ${M.length}`, l: 'Healthy', tone: 'g' }, { v: N.length, l: 'Failed transactions', tone: 'r', to: `${IP}failed-transactions` }, { v: offl(stations).filter((x) => x.q).length, l: 'Devices offline with data', tone: 'r', to: `${IP}offline-sync` }, { v: recon(orders).mm.length, l: 'Records out of sync', tone: 'r', to: `${IP}data-reconciliation` }]} />
      {N.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-accent px-4 py-3 font-semibold text-white">
          <span>{plural(N.length, 'integration error')} need attention · the integration team has been notified by email and Slack</span>
          <Link className="inline-flex min-h-[34px] items-center rounded-lg border-[1.5px] border-line bg-white px-2.5 text-sm font-semibold text-ink" to={`${IP}failed-transactions`}>Open</Link>
        </div>
      )}
      <Card title="API monitoring">
        <Table cols={['System', 'Carries', 'Status', 'Uptime 24 h', 'p95 latency', 'Calls/min#', 'Error rate', 'Queue#', '']}>
          {M.map(([[k, n, d], m]) => (
            <tr key={k} className={od(m.hs !== 'Healthy')}>
              <Td className="font-semibold">{n}</Td>
              <Td className="text-[13.5px]">{d}</Td>
              <Td><Badge tone={m.hs === 'Healthy' ? 'g' : 'y'}>{m.hs}</Badge></Td>
              <Td>{m.up}%</Td>
              <Td className={m.p95 > 1000 ? 'font-semibold text-accent' : ''}>{m.p95} ms</Td>
              <Td num>{m.rpm}</Td>
              <Td className={m.err > 1 ? 'font-semibold text-accent' : ''}>{m.err}%</Td>
              <Td num>{m.q}</Td>
              <Td>{!readOnly && <button className="whitespace-nowrap font-semibold text-info hover:underline" onClick={() => intDown(k, by)}>{INTDOWN[k] ? 'Mark recovered' : 'Simulate outage'}</button>}</Td>
            </tr>
          ))}
        </Table>
        <Cap>Alerts fire when error rate passes 1%, p95 latency passes 1 s or a queue passes 100 messages.</Cap>
      </Card>
    </>
  )
}
