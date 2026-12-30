import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { PKWIN, SCHEDULES, todayIdx } from '@/data/pickups.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Td } from '@/components/ui'
import { fmtN, plural } from '@/utils/format.js'
import { VCOL, VST, pkScope, vcNext } from './services/transport.js'
import { HT, Sub, lk, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveFirstMile } from './components/LiveTransport.jsx'

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function FirstMile(props) {
  return USE_API ? <LiveFirstMile /> : <SampleFirstMile {...props} />
}

const originFC = (k) => Object.keys(FCS).find((f) => FCS[f].city === STATIONS[k].city)

function SampleFirstMile({ readOnly }) {
  const { stations, cityOK } = useTM()
  const all = pkScope(stations)
  // Pickup schedule today / collection points (artifact tm-fm wrapper)
  const P = all.filter((p) => ['Requested', 'Assigned', 'Picked'].includes(p.st))
  const g = {}
  P.forEach((p) => (g[`${p.mer}|${p.stn}`] ??= []).push(p))
  const wd = todayIdx()
  const sch = SCHEDULES.filter((x) => x.on && stations.includes(x.stn))
  const W = PKWIN.map((w) => [w, P.filter((p) => p.win === w)]).filter((x) => x[1].length)
  // Legacy first-mile tiles and tables (artifact tm-fm base)
  const VC = VCOL.filter((v) => cityOK(FCS[v.fc].city))

  return (
    <>
      <PageHead title="First-mile operations" sub="Merchant pickups to stations and vendor collections into fulfilment centres." />
      <Card title="Pickup schedule today">
        <Sub>{plural(sch.filter((x) => x.days[wd]).length, 'recurring schedule')} run today. <Link className={lk} to="/pickup-management/scheduled-pickups">Scheduled pickups</Link></Sub>
        {W.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-2">
            {W.map(([w, L]) => (
              <div key={w} className="grid gap-0.5 rounded-[10px] border border-line px-2.5 py-2">
                <b>{w}</b>
                <small className="text-muted">{plural(L.length, 'pickup')} · {L.reduce((a, p) => a + p.pk, 0)} packages</small>
                <small className="text-muted">{L.filter((p) => p.st === 'Picked').length} done, {L.filter((p) => p.st === 'Assigned').length} on the way, {L.filter((p) => p.st === 'Requested').length} unassigned</small>
              </div>
            ))}
          </div>
        ) : <Empty>No pickups today</Empty>}
      </Card>
      <Card title="Collection points and origin hub">
        <Sub>Parcels collected at each point go to the city’s fulfilment centre, which is the origin hub for the rest of the journey.</Sub>
        <HT cols={['Collection point', 'Station', 'Windows', 'Packages#', 'Crew', 'Origin hub']}>
          {Object.entries(g).map(([k, L]) => {
            const [m, stn] = k.split('|')
            const fc = originFC(stn)
            const h = STATIONS[stn].city
            return (
              <tr key={k}>
                <Td><b>{m}</b><br /><small>{L[0].addr}</small></Td>
                <Td>{STATIONS[stn].name}</Td>
                <Td><small>{[...new Set(L.map((p) => p.win))].join(', ')}</small></Td>
                <Td num>{L.reduce((a, p) => a + p.pk, 0)}</Td>
                <Td><small>{[...new Set(L.map((p) => p.r).filter(Boolean))].join(', ') || '—'}</small></Td>
                <Td>{fc ? FCS[fc].name : HUBS[h].name}<br /><small>{HUBS[h].name}</small></Td>
              </tr>
            )
          })}
        </HT>
      </Card>
      <Kpis items={[
        { v: all.filter((p) => p.st === 'Requested').length, l: 'Pickups to assign' },
        { v: all.filter((p) => p.st === 'Assigned').length, l: 'Pickups on the way' },
        { v: all.filter((p) => p.st === 'Picked').length, l: 'Picked today', tone: 'g' },
        { v: VC.filter((v) => v.st !== 'Received at FC').length, l: 'Vendor collections open' },
      ]} />
      <Card title="Merchant pickups">
        <Sub><Link className={lk} to="/pickup-management/pickup-requests">Assign and close pickups in Pickup Management</Link></Sub>
        <HT cols={['Request', 'Merchant', 'Station', 'Slot', 'Parcels#', 'Status']}>
          {all.map((p) => (
            <tr key={p.id}><Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td>{STATIONS[p.stn].name}</Td><Td>{p.slot}</Td><Td num>{p.pk}</Td><Td>{p.st}</Td></tr>
          ))}
        </HT>
      </Card>
      <Card title="Vendor collections">
        <Sub>Inbound stock from suppliers. Receipt at the FC posts a GRN to WMS.</Sub>
        <HT cols={['Ref', 'Vendor', 'PO', 'To FC', 'Slot', 'Load', 'Status', '']}>
          {VC.map((v) => (
            <tr key={v.id}>
              <Td className="font-mono">{v.id}</Td><Td>{v.v}</Td><Td className="font-mono">{v.po}</Td><Td>{FCS[v.fc].name}</Td><Td>{v.slot}</Td>
              <Td>{v.pk} cartons · {fmtN(v.wt)} kg · {v.veh}</Td>
              <Td><Badge tone={v.st === 'Received at FC' ? 'g' : 'y'}>{v.st}</Badge></Td>
              <Td>{v.st !== 'Received at FC' && !readOnly && <Button small onClick={() => vcNext(v)}>{VST[VST.indexOf(v.st) + 1]}</Button>}</Td>
            </tr>
          ))}
        </HT>
      </Card>
    </>
  )
}
