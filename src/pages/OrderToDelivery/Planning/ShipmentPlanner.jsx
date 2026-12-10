import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, LinkBtn, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fD, plural } from '@/utils/format.js'
import { SLOTS, cgOf, day0, holidayOf, i2d, lockedInPool, next7, offDay, planShipment, plCap, plDay, poolOf, promisedDay, reservedOn, suggestDay, unplan } from './services/planning.js'
import { Head, NoStations, StationSelect, usePlanning } from './components/parts.jsx'

const cellTone = (n, cap) => (n > cap ? 'bg-[#fde8ea]' : n > cap * 0.85 ? 'bg-brand-soft' : '')
const selCls = 'min-h-9 rounded-md border border-line bg-white px-1.5 text-sm'
const LIMIT = 60

export default function ShipmentPlanner({ readOnly }) {
  const { L, stations } = usePlanning()
  const { user } = useAuth()
  const toast = useToast()
  const [k, setK] = useState('')
  const [pick, setPick] = useState({})
  const who = user?.roleLabel ?? 'Ops user'
  const rows = L.filter((o) => !k || o.stn === k)
  const count = (stn, d) => L.filter((o) => o.stn === stn && plDay(o) === d).length + reservedOn(stn, d)
  // Shipments already at the station are due today; they only need a day when today is full.
  const todayFull = (stn) => count(stn, day0()) > plCap(stn, day0())
  const unplanned = rows.filter((o) => !o.plan && (o.st !== 'DS' || todayFull(o.stn))).sort((a, b) => a.sla - b.sla)
  const planned = rows.filter((o) => o.plan).sort((a, b) => a.plan.d - b.plan.d)
  // Why a day cannot take this shipment ('' when it can). `self`: the shipment already counts there.
  const blocked = (o, d) => {
    const off = offDay(d, o.opt)
    if (off) return off
    const n = count(o.stn, d) - (plDay(o) === d ? 1 : 0)
    return n >= plCap(o.stn, d) ? 'Station full' : ''
  }

  const auto = () => {
    let n = 0
    let late = 0
    let none = 0
    unplanned.forEach((o) => {
      const d = suggestDay(o, count)
      if (d == null) return none++
      o.plan = { d, slot: o.slot || 'Any time', by: `Auto-plan · ${who}`, t: Date.now() }
      n++
      if (d > promisedDay(o)) late++
    })
    bump()
    setPick({})
    toast(`${plural(n, 'shipment')} planned${late ? ` · ${late} after the promised date` : ''}${none ? ` · ${none} left unplanned: no working day with capacity in the next 14 days` : ''}`, late + none > 0)
  }
  const doPlan = (o, p) => {
    if (!p.d) return toast('Choose a day first', true)
    const why = blocked(o, p.d)
    if (why) return toast(`${i2d(p.d)} is not available: ${why}`, true)
    planShipment(o, p.d, p.slot, who)
    toast(`${o.awb || o.id} planned for ${i2d(p.d)}${p.d > promisedDay(o) ? ' (after the promised date)' : ''}`, p.d > promisedDay(o))
  }

  return (
    <>
      <PageHead
        title="Shipment planner"
        sub="Give each shipment a delivery day and slot. Suggestions respect the promised date, station capacity and holidays."
        actions={
          <Head>
            <StationSelect stations={stations} value={k} onChange={setK} all />
            {!readOnly && unplanned.length > 0 && <Button variant="yellow" onClick={auto}>Auto-plan {unplanned.length}</Button>}
          </Head>
        }
      />
      {!stations.length ? (
        <Card><NoStations /></Card>
      ) : (
        <>
          <Card title="Capacity by station and day">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-[13px]">
                <thead>
                  <tr>
                    <th className="border border-line p-1.5 text-left">Station</th>
                    {next7().map((d) => <th key={d} className="border border-line p-1.5 text-left">{i2d(d)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {stations.filter((s) => !k || s === k).map((s) => (
                    <tr key={s}>
                      <td className="border border-line p-1.5"><b>{STATIONS[s].name}</b><br /><small className="text-muted">{plCap(s)} drops today</small></td>
                      {next7().map((d) => {
                        const n = count(s, d)
                        const cap = plCap(s, d)
                        return (
                          <td key={d} className={`border border-line p-1.5 ${cellTone(n, cap)}`}>
                            {holidayOf(d) && <small className="block font-semibold text-[#b58900]">{holidayOf(d)}</small>}
                            {n} / {cap}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[13.5px] text-muted">Red: over capacity · amber: above 85%. Unplanned shipments are counted on their estimated day; reserved capacity is included. Holidays have no capacity.</p>
          </Card>
          <Card title={`Unplanned · ${unplanned.length}`}>
            {unplanned.length ? (
              <>
                <Table cols={['Shipment', 'Station', 'Stage', 'Promised by', 'Estimated day', 'Plan for', 'Slot', '']}>
                  {unplanned.slice(0, LIMIT).map((o) => {
                    const sug = suggestDay(o, count)
                    const p = pick[o.id] ?? { d: sug ?? '', slot: o.slot || 'Any time' }
                    const late = p.d && p.d > promisedDay(o)
                    const set = (x) => setPick({ ...pick, [o.id]: { ...p, ...x } })
                    const slots = ['Any time', ...SLOTS, ...(o.slot && !SLOTS.includes(o.slot) ? [o.slot] : [])]
                    return (
                      <tr key={o.id}>
                        <Td><ShipLink o={o} sub={cgOf(o)} /></Td>
                        <Td>{STATIONS[o.stn].name}</Td>
                        <Td><StatusBadge st={o.st} /></Td>
                        <Td className={late ? 'font-semibold text-accent' : ''}>{fD(o.sla)}</Td>
                        <Td>{i2d(plDay(o))}</Td>
                        <Td>
                          <select className={selCls} value={p.d} disabled={readOnly} onChange={(e) => set({ d: +e.target.value || '' })}>
                            {!p.d && <option value="">No day fits · choose</option>}
                            {next7().map((d) => {
                              const why = blocked(o, d)
                              return <option key={d} value={d} disabled={!!why}>{i2d(d)}{why ? ` (${why.toLowerCase()})` : d > promisedDay(o) ? ' (late)' : ''}</option>
                            })}
                          </select>
                        </Td>
                        <Td>
                          <select className={selCls} value={p.slot} disabled={readOnly} onChange={(e) => set({ slot: e.target.value })}>
                            {slots.map((s) => <option key={s}>{s}</option>)}
                          </select>
                        </Td>
                        <Td>{!readOnly && <Button small variant="primary" disabled={!p.d} onClick={() => doPlan(o, p)}>Plan</Button>}</Td>
                      </tr>
                    )
                  })}
                </Table>
                {unplanned.length > LIMIT && <p className="mt-2 text-[13.5px] text-muted">Showing the {LIMIT} most urgent of {unplanned.length}. Auto-plan covers all of them.</p>}
              </>
            ) : (
              <Empty>Every shipment has a planned day</Empty>
            )}
          </Card>
          <Card title={`Planned · ${planned.length}`}>
            {planned.length ? (
              <Table cols={['Shipment', 'Station', 'Day', 'Slot', 'Planned by', '']}>
                {planned.map((o) => {
                  const lock = lockedInPool(o)
                  return (
                    <tr key={o.id}>
                      <Td><ShipLink o={o} /></Td>
                      <Td>{STATIONS[o.stn].name}</Td>
                      <Td>{i2d(o.plan.d)}{o.plan.d > promisedDay(o) && <><br /><Badge tone="r">After promise</Badge></>}</Td>
                      <Td>{o.plan.slot}</Td>
                      <Td><small>{o.plan.by}</small></Td>
                      <Td>{lock ? <small className="text-muted">In {poolOf(o).id} ({poolOf(o).st.toLowerCase()})</small> : !readOnly && <LinkBtn onClick={() => unplan(o)}>Unplan</LinkBtn>}</Td>
                    </tr>
                  )
                })}
              </Table>
            ) : (
              <Empty>Nothing planned yet</Empty>
            )}
            <p className="mt-2 text-[13.5px] text-muted">{plural(planned.length, 'planned shipment')} in scope. Shipments in an approved or routed load are fixed; remove them from the route first.</p>
          </Card>
        </>
      )}
    </>
  )
}
