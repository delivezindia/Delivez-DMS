import { STATIONS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { Badge, Button, Card, Chip, Empty, Kpis, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { ALERTS, appAlert, appOf, appSync, day0, hm } from './services/crew.js'
import { CrewLink, say, useCrew } from './components/parts.jsx'

/* ---------- Crew app sync ---------- */
export default function CrewAppSync({ readOnly }) {
  const { C, orders } = useCrew()
  const toast = useToast()
  const R = C.filter((c) => c.r === 'Rider').map((c) => ({ c, a: appOf(c) }))
  return (
    <>
      <PageHead title="Crew app sync" sub="What each rider's app has received and sent: tasks, route, scans, proof of delivery and alerts." actions={!readOnly && <Button variant="yellow" onClick={() => { appAlert(); toast('Alert sent to all riders') }}>Send alert to all riders</Button>} />
      <Kpis items={[{ v: R.filter((x) => !x.a.stale).length, l: 'Synced in last 30 min' }, { v: R.filter((x) => x.a.stale).length, l: 'Out of sync', tone: 'r' }, { v: R.reduce((a, x) => a + x.a.pend, 0), l: 'Uploads waiting' }, { v: R.filter((x) => x.a.ver !== '3.8.2').length, l: 'Old app version' }]} />
      <Card title="Devices">
        <Table cols={['Rider', 'App version', 'Last sync', 'Tasks#', 'Route', 'POD today#', 'Pending uploads#', '']}>
          {R.map(({ c, a }) => {
            const open = NETWORK.drs.some((d) => d.st === 'Open' && d.rider === c.n && d.stn === c.stn)
            const pod = orders.filter((o) => o.rider === c.n && o.st === 'DEL' && o.pod?.t > day0()).length
            return (
              <tr key={c.id} className={a.stale ? '[&>td]:bg-[#fdeff0]' : ''}>
                <Td><CrewLink c={c} /><br /><small className="text-muted">{STATIONS[c.stn].name}</small></Td>
                <Td>{a.ver} {a.ver !== '3.8.2' && <Chip>Update</Chip>}</Td><Td>{hm(a.last)}</Td>
                <Td num>{orders.filter((o) => o.st === 'OFD' && o.rider === c.n && o.stn === c.stn).length}</Td>
                <Td>{open ? <Badge tone="g">Pushed</Badge> : '—'}</Td><Td num>{pod}</Td><Td num>{a.pend}</Td>
                <Td>{!readOnly && <Button small onClick={() => say(toast, appSync(c))}>Force sync</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
      <Card title="Alerts sent">
        {ALERTS.length ? <Table cols={['Time', 'Message', 'Riders#']}>{ALERTS.map((x) => <tr key={x.t}><Td>{fT(x.t)}</Td><Td>{x.m}</Td><Td num>{x.n}</Td></tr>)}</Table> : <Empty>No alerts sent today</Empty>}
      </Card>
    </>
  )
}
