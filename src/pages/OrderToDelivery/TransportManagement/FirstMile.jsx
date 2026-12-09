import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { HUBS } from '@/data/network.js'
import { SCHEDULES } from '@/data/pickups.js'
import { Badge, Button, Card, Empty, Kpis, PageHead, Table, Td } from '@/components/ui'
import { plural } from '@/utils/format.js'
import { VCOL, VST, day0, pkScope, vcNext } from './services/transport.js'
import { useTM } from './components/parts.jsx'

export default function FirstMile({ readOnly }) {
  const { stations, cityOK } = useTM()
  const P = pkScope(stations)
  const today = P.filter((p) => (p.date ?? day0()) >= day0())
  const wins = [...new Set(today.map((p) => p.win || p.slot))].sort()
  const dow = (new Date().getDay() + 6) % 7
  const sch = SCHEDULES.filter((s) => s.on && s.days[dow] && stations.includes(s.stn))
  const pts = {}
  P.forEach((p) => (pts[`${p.mer}|${p.stn}`] ??= []).push(p))
  const V = VCOL.filter((c) => cityOK(FCS[c.fc].city))
  const originFC = (k) => Object.keys(FCS).find((f) => FCS[f].city === STATIONS[k].city)

  return (
    <>
      <PageHead title="First-mile operations" sub="Merchant pickups to stations and vendor collections into fulfilment centres." />
      <Card title="Pickup schedule today">
        {wins.length ? (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-2">
            {wins.map((w) => {
              const L = today.filter((p) => (p.win || p.slot) === w)
              return (
                <div key={w} className="rounded-xl border border-line bg-panel-2 p-3">
                  <b className="font-mono">{w}</b>
                  <p className="text-[14px]">{plural(L.length, 'pickup')} · {L.reduce((a, p) => a + p.pk, 0)} packages</p>
                  <small className="text-muted">{L.filter((p) => p.st === 'Picked').length} done, {L.filter((p) => p.st === 'Assigned').length} on the way, {L.filter((p) => p.st === 'Requested').length} unassigned</small>
                </div>
              )
            })}
          </div>
        ) : <Empty>No pickups today</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">{plural(sch.length, 'recurring schedule')} run today. <Link className="font-semibold text-info" to="/pickup-management/scheduled-pickups">Scheduled pickups</Link></p>
      </Card>
      <Card title="Collection points and origin hub">
        <Table cols={['Collection point', 'Station', 'Windows', 'Packages#', 'Crew', 'Origin hub']}>
          {Object.values(pts).map((L) => {
            const p = L[0]
            const fc = originFC(p.stn)
            return (
              <tr key={p.mer + p.stn}>
                <Td><b>{p.mer}</b><br /><small className="text-muted">{p.addr}</small></Td>
                <Td>{STATIONS[p.stn].name}</Td>
                <Td className="font-mono text-[13px]">{[...new Set(L.map((x) => x.win || x.slot))].join(', ')}</Td>
                <Td num>{L.reduce((a, x) => a + x.pk, 0)}</Td>
                <Td>{[...new Set(L.map((x) => x.r).filter(Boolean))].join(', ') || '—'}</Td>
                <Td>{fc ? FCS[fc].name : '—'}<br /><small className="text-muted">{HUBS[STATIONS[p.stn].city].name}</small></Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Parcels collected at each point go to the city’s fulfilment centre, which is the origin hub for the rest of the journey.</p>
      </Card>
      <Kpis items={[
        { v: P.filter((p) => p.st === 'Requested').length, l: 'Pickups to assign' },
        { v: P.filter((p) => p.st === 'Assigned').length, l: 'Pickups on the way' },
        { v: P.filter((p) => p.st === 'Picked').length, l: 'Picked today' },
        { v: V.filter((c) => c.st !== 'Received at FC').length, l: 'Vendor collections open' },
      ]} />
      <Card title="Merchant pickups">
        <Table cols={['Request', 'Merchant', 'Station', 'Slot', 'Parcels#', 'Status']}>
          {P.map((p) => (
            <tr key={p.id}>
              <Td className="font-mono">{p.id}</Td><Td>{p.mer}</Td><Td>{STATIONS[p.stn].name}</Td><Td className="font-mono text-[13px]">{p.slot}</Td><Td num>{p.pk}</Td>
              <Td><Badge tone={p.st === 'Picked' ? 'g' : p.st === 'Failed' ? 'r' : p.st === 'Assigned' ? 'b' : 'y'}>{p.st}</Badge></Td>
            </tr>
          ))}
        </Table>
        <p className="mt-2 text-[13.5px]"><Link className="font-semibold text-info" to="/pickup-management/pickup-requests">Assign and close pickups in Pickup Management</Link></p>
      </Card>
      <Card title="Vendor collections">
        <Table cols={['Ref', 'Vendor', 'PO', 'To FC', 'Slot', 'Load', 'Status', '']}>
          {V.map((c) => {
            const nx = VST[VST.indexOf(c.st) + 1]
            return (
              <tr key={c.id}>
                <Td className="font-mono">{c.id}</Td><Td>{c.vendor}</Td><Td className="font-mono">{c.po}</Td><Td>{FCS[c.fc].name}</Td><Td>{c.slot}</Td>
                <Td>{c.ctn} cartons · {c.kg.toLocaleString('en-IN')} kg · {c.vt}</Td>
                <Td><Badge tone={c.st === 'Received at FC' ? 'g' : 'y'}>{c.st}</Badge>{c.grn && <><br /><small className="text-muted">{c.grn}</small></>}</Td>
                <Td>{nx && !readOnly && <Button small onClick={() => vcNext(c)}>{nx}</Button>}</Td>
              </tr>
            )
          })}
        </Table>
        <p className="mt-2 text-[13.5px] text-muted">Inbound stock from suppliers. Receipt at the FC posts a GRN to WMS.</p>
      </Card>
    </>
  )
}
