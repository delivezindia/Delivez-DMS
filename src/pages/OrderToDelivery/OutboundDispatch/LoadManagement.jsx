import { Link } from 'react-router-dom'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { VCAP } from '@/data/network.js'
import { bagOf, dest, tripWt } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, LinkBtn, PageHead, Table, Td, useToast } from '@/components/ui'
import { fT, fmtN, plural } from '@/utils/format.js'
import { Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { DOCKS, FD_VT, LH_VT, OBX, OB_UI, addWaitingBags, createTripForBags, laneKey, obBags, obLane, obTrips, obVt, unloadBag } from './services/outbound.js'
import { KV, OriginSelect, Pipeline, UBar, bagsOf, useOutbound } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveLoadManagement } from './components/LiveOutbound.jsx'

const h01 = (s) => ([...String(s)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261) % 10000) / 10000
const selCls = 'min-h-9 rounded-lg border-[1.5px] border-line bg-white px-2'

function SampleLoadManagement({ readOnly }) {
  const { k, cityOK } = useOutbound()
  const toast = useToast()
  const B = obBags(k).filter((m) => !m.trip && !['Open', 'Ready to seal'].includes(m.st))
  const G = {}
  B.forEach((m) => (G[laneKey(m)] ??= []).push(m))
  const T = obTrips(k)

  const create = (g, ms) => {
    const wt = ms.reduce((a, m) => a + m.wt, 0)
    const vt = OB_UI.vt[g] || obVt(ms[0].to, wt)
    if (wt > VCAP[vt]) return toast('Over vehicle capacity', true)
    const t = createTripForBags(ms, vt)
    toast(`${t.id} created: ${plural(ms.length, 'bag')} on a ${vt}, leaving ${fT(t.etd)}`)
  }
  const unload = (t, m) => (unloadBag(m) ? toast(`${t.id} cancelled: no bags left`) : toast(`${bagOf(m)} taken off ${t.id}`))
  const add = (t) => {
    const [n, of] = addWaitingBags(t)
    toast(n < of ? `${n} added; ${of - n} would overload the vehicle` : `${plural(n, 'bag')} added`, n < of)
  }

  return (
    <>
      <PageHead title="Load management" sub="Put sealed bags on vehicles. The vehicle size follows the load, loading order follows unloading order, and capacity is a hard limit." actions={<OriginSelect cityOK={cityOK} k={k} />} />
      <Pipeline k={k} cur="load-management" />
      <Card title="Sealed bags waiting for a vehicle">
        {Object.keys(G).length ? (
          <Table cols={['Destination', 'Bags#', 'Weight#', 'Vehicle', 'Fill', '']}>
            {Object.entries(G).map(([g, ms]) => {
              const wt = +ms.reduce((a, m) => a + m.wt, 0).toFixed(1)
              const to = ms[0].to
              const vt = OB_UI.vt[g] || obVt(to, wt)
              const over = wt > VCAP[vt]
              return (
                <tr key={g}>
                  <Td><b>{dest(to)}</b><br /><small>{obLane(to)}</small></Td><Td num>{ms.length}</Td><Td num>{fmtN(wt)} kg</Td>
                  <Td><select aria-label="Vehicle" className={selCls} value={vt} onChange={(e) => { OB_UI.vt[g] = e.target.value; bump() }}>{(STATIONS[to] ? FD_VT : LH_VT).map((v) => <option key={v}>{v}</option>)}</select></Td>
                  <Td className="min-w-[90px]"><UBar u={Math.round((wt / VCAP[vt]) * 100)} />{over && <small className="text-accent">Over capacity</small>}</Td>
                  <Td>{!readOnly && <Button small variant="primary" disabled={over} onClick={() => create(g, ms)}>Create trip and load</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No sealed bags waiting</Empty>}
      </Card>
      {T.map((t) => {
        const ms = bagsOf(t).sort((a, b) => b.wt - a.wt)
        const w = tripWt(t)
        const c = VCAP[t.vt] || 5000
        const x = OBX(t.id)
        const lk = laneKey(ms[0] || { direct: t.kind === 'Feeder', fc: t.fc, to: t.to })
        return (
          <Card key={t.id} title={`${t.id} · ${FCS[t.fc].name} → ${dest(t.to)}`}>
            <Sub>{t.kind} · {plural(ms.length, 'bag')}</Sub>
            <div className="grid gap-4 md:grid-cols-2">
              <KV rows={[
                ['Vehicle', <>{t.veh} · <select aria-label="Vehicle type" className={selCls} disabled={readOnly} value={t.vt} onChange={(e) => { t.vt = e.target.value; bump() }}>{(t.kind === 'Feeder' ? FD_VT : LH_VT).map((v) => <option key={v}>{v}</option>)}</select></>],
                ['Load', <>{fmtN(w)} of {fmtN(c)} kg <UBar u={Math.round((w / c) * 100)} /></>],
                ['Dock', <select aria-label="Dock" className={selCls} disabled={readOnly} value={x.dock || `DOCK-${1 + Math.floor(h01(`${t.id}dk`) * 8)}`} onChange={(e) => { x.dock = e.target.value; bump() }}>{DOCKS.map((d) => <option key={d}>{d}</option>)}</select>],
                ['Scheduled departure', fT(t.etd)],
              ]} />
              <div>
                <p className="text-[13.5px] text-muted">Loading order (heaviest first, nearest the cab)</p>
                <ol className="mb-2 ml-[18px] mt-1 list-decimal">
                  {ms.map((m) => <li key={m.id}><span className="font-mono">{bagOf(m)}</span> · {m.wt} kg · {m.ids.length} shipments {!readOnly && <LinkBtn onClick={() => unload(t, m)}>Remove</LinkBtn>}</li>)}
                </ol>
                {!readOnly && B.some((m) => laneKey(m) === lk) && <Button small onClick={() => add(t)}>Add waiting bags for this lane</Button>}{' '}
                <Link to="/transport-management/vehicle-load-simulator" className="font-semibold text-info hover:underline">Open load simulator</Link>
              </div>
            </div>
            {w > c && <p className="mt-2 text-[13.5px] text-accent">Over capacity: change to a bigger vehicle or remove bags.</p>}
          </Card>
        )
      })}
    </>
  )
}

export default function LoadManagement(props) {
  return USE_API ? <LiveLoadManagement {...props} /> : <SampleLoadManagement {...props} />
}
