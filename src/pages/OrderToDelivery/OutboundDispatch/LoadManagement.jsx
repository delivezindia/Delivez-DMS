import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { NETWORK, VCAP } from '@/data/network.js'
import { bagOf, dest, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { DOCKS, FD_VT, LH_VT, OBX, OB_UI, createTripForBags, laneKey, obBags, obLane, obTrips, obVt } from './services/outbound.js'
import { LoadBar, OriginSelect, Pipeline, bagsOf, useOutbound } from './components/parts.jsx'

const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000

export default function LoadManagement({ readOnly }) {
  const { k, cityOK, orders } = useOutbound()
  const toast = useToast()
  const waiting = obBags(k).filter((m) => !m.trip && !['Open', 'Ready to seal'].includes(m.st))
  const g = {}
  waiting.forEach((m) => (g[laneKey(m)] ??= []).push(m))
  const T = obTrips(k)

  const create = (key, L) => {
    const wt = L.reduce((a, m) => a + m.wt, 0)
    const vt = OB_UI.vt[key] ?? obVt(L[0].to, wt)
    if (wt > VCAP[vt]) return toast('Over vehicle capacity', true)
    const t = createTripForBags(L, vt)
    toast(`${t.id} created: ${plural(L.length, 'bag')} on a ${vt}, leaving ${fT(t.etd)}`)
  }
  const unload = (t, m) => {
    t.mfs = t.mfs.filter((x) => x !== m.id)
    m.trip = ''
    m.st = 'Closed'
    m.ids.forEach((id) => { const o = orders.find((x) => x.id === id); if (o) delete o.trip })
    if (!t.mfs.length) {
      NETWORK.trips.splice(NETWORK.trips.indexOf(t), 1)
      toast(`${t.id} cancelled: no bags left`)
    } else toast(`${bagOf(m)} taken off ${t.id}`)
    bump()
  }
  const addBags = (t) => {
    const L = waiting.filter((m) => m.to === t.to)
    let n = 0
    L.forEach((m) => {
      if (tripWt(t) + m.wt > (VCAP[t.vt] || 5000)) return
      t.mfs.push(m.id)
      m.trip = t.id
      m.ids.forEach((id) => { const o = orders.find((x) => x.id === id); if (o) o.trip = t.id })
      n++
    })
    bump()
    toast(n < L.length ? `${n} added; ${L.length - n} would overload the vehicle` : `${plural(n, 'bag')} added`, n < L.length)
  }

  return (
    <>
      <PageHead title="Load management" sub="Put sealed bags on vehicles. The vehicle size follows the load, loading order follows unloading order, and capacity is a hard limit." actions={<OriginSelect cityOK={cityOK} k={k} />} />
      <Pipeline k={k} orders={orders} cur="load-management" />
      <Card title="Sealed bags waiting for a vehicle">
        {Object.keys(g).length ? (
          <Table cols={['Destination', 'Bags#', 'Weight#', 'Vehicle', 'Fill', '']}>
            {Object.entries(g).map(([key, L]) => {
              const wt = +L.reduce((a, m) => a + m.wt, 0).toFixed(1)
              const vt = OB_UI.vt[key] ?? obVt(L[0].to, wt)
              const over = wt > VCAP[vt]
              return (
                <tr key={key}>
                  <Td><b>{dest(L[0].to)}</b><br /><small className="text-muted">{obLane(L[0].to)}</small></Td><Td num>{L.length}</Td><Td num>{wt} kg</Td>
                  <Td><select className={`${inputCls} !min-h-9 w-auto`} value={vt} onChange={(e) => { OB_UI.vt[key] = e.target.value; bump() }}>{(obLane(L[0].to) === 'Feeder' ? FD_VT : LH_VT).map((v) => <option key={v}>{v}</option>)}</select></Td>
                  <Td><LoadBar w={wt} cap={VCAP[vt]} />{over && <small className="font-semibold text-accent">Over capacity</small>}</Td>
                  <Td>{!readOnly && <Button small variant="primary" disabled={over} onClick={() => create(key, L)}>Create trip and load</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No sealed bags waiting</Empty>}
      </Card>
      {T.map((t) => {
        const bags = bagsOf(t).sort((a, b) => b.wt - a.wt)
        const cap = VCAP[t.vt] || 5000
        const x = OBX(t.id)
        const w = tripWt(t)
        return (
          <Card key={t.id} title={`${t.id} · ${FCS[t.fc].name} → ${dest(t.to)}`}>
            <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">{t.kind} · {plural(bags.length, 'bag')}</p>
            <div className="grid gap-4 md:grid-cols-2">
              <dl className="grid grid-cols-[150px_1fr] items-center gap-y-2 text-sm">
                <dt className="text-muted">Vehicle</dt>
                <dd><span className="font-mono">{t.veh}</span> · <select className="min-h-8 rounded-md border border-line px-1" disabled={readOnly} value={t.vt} onChange={(e) => { t.vt = e.target.value; bump() }}>{(t.kind === 'Feeder' ? FD_VT : LH_VT).map((v) => <option key={v}>{v}</option>)}</select></dd>
                <dt className="text-muted">Load</dt><dd><LoadBar w={w} cap={cap} /></dd>
                <dt className="text-muted">Dock</dt>
                <dd><select className="min-h-8 rounded-md border border-line px-1" disabled={readOnly} value={x.dock ?? `DOCK-${1 + Math.floor(h01(`${t.id}dk`) * 8)}`} onChange={(e) => { x.dock = e.target.value; bump() }}>{DOCKS.map((d) => <option key={d}>{d}</option>)}</select></dd>
                <dt className="text-muted">Scheduled departure</dt><dd>{fT(t.etd)}</dd>
              </dl>
              <div>
                <p className="mb-1 text-[13.5px] text-muted">Loading order (heaviest first, nearest the cab)</p>
                <ol className="mb-2 list-decimal pl-5 text-sm">
                  {bags.map((m) => <li key={m.id}><span className="font-mono">{bagOf(m)}</span> · {m.wt} kg · {plural(m.ids.length, 'shipment')} {!readOnly && <LinkBtn className="ml-1 text-xs" onClick={() => unload(t, m)}>Remove</LinkBtn>}</li>)}
                </ol>
                {!readOnly && <Button small onClick={() => addBags(t)}>Add waiting bags for this lane</Button>}
                <Link to="/transport-management/vehicle-load-simulator" className="ml-3 text-sm font-semibold text-info">Open load simulator</Link>
              </div>
            </div>
            {w > cap && <p className="mt-2 font-semibold text-accent">Over capacity: change to a bigger vehicle or remove bags.</p>}
          </Card>
        )
      })}
    </>
  )
}
