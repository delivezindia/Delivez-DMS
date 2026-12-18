import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS } from '@/data/network.js'
import { Badge, Button, Card, Chip, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { lcAgo } from '@/pages/OrderToDelivery/CourierBags/components/parts.jsx'
import { ALERTS, appAlert, appOf, appSync, day0 } from './services/crew.js'
import { say, useCrew } from './components/parts.jsx'

/* ---------- Crew app sync ---------- */
export default function CrewAppSync({ readOnly }) {
  const { stations } = useCrew()
  const toast = useToast()
  const rows = stations.flatMap((k) => RIDERS[k].map((r) => ({
    r, k, ...appOf(r),
    ofd: NETWORK.orders.filter((o) => o.st === 'OFD' && o.rider === r).length,
    pod: NETWORK.orders.filter((o) => o.pod && o.pod.rider === r && o.pod.t > day0()).length,
    route: NETWORK.drs.some((d) => d.rider === r && d.st === 'Open'),
  })))
  return (
    <>
      <PageHead title="Crew app sync" sub="What each rider's app has received and sent: tasks, route, scans, proof of delivery and alerts." actions={!readOnly && <Button onClick={() => { appAlert(); toast('Alert sent to all riders') }}>Send alert to all riders</Button>} />
      <Kpis items={[{ v: rows.filter((x) => !x.stale).length, l: 'Synced in last 30 min', tone: 'g' }, { v: rows.filter((x) => x.stale).length, l: 'Out of sync', tone: 'r' }, { v: rows.reduce((a, x) => a + x.pend, 0), l: 'Uploads waiting' }, { v: rows.filter((x) => x.ver !== '3.8.2').length, l: 'Old app version' }]} />
      <Card title="Devices">
        <Table empty cols={['Rider', 'App', 'Last sync', 'Tasks#', 'Route', 'POD today#', 'Pending uploads#', '']}>
          {rows.map((x) => (
            <tr key={`${x.k}|${x.r}`} className={x.stale ? '[&>td]:bg-[#fde8ea]' : ''}>
              <Td><b>{x.r}</b><br /><small className="text-muted">{STATIONS[x.k].name}</small></Td>
              <Td>{x.ver}{x.ver !== '3.8.2' && <> <Chip tone="er">Update</Chip></>}</Td><Td>{lcAgo(x.last)} ago</Td>
              <Td num>{x.ofd}</Td>
              <Td>{x.route ? <Badge tone="g">Pushed</Badge> : '—'}</Td><Td num>{x.pod}</Td><Td num>{x.pend}</Td>
              <Td>{!readOnly && <Button small onClick={() => say(toast, appSync(x.r))}>Force sync</Button>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Alerts sent">
        <Table empty cols={['Time', 'Message', 'Riders#']}>{ALERTS.slice(-10).reverse().map((x) => <tr key={x.t}><Td>{fT(x.t)}</Td><Td>{x.m}</Td><Td num>{x.n}</Td></tr>)}</Table>
      </Card>
    </>
  )
}
