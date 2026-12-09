import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { STATIONS } from '@/config/scope.js'
import { bump } from '@/data/store.js'
import { Button, Card, Empty, LinkBtn, PageHead, StatusBadge, Table, Td, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fD, plural } from '@/utils/format.js'
import { SLOTS, cgOf, holidayOf, i2d, next7, planShipment, plCap, plDay, suggestDay, unplan } from './services/planning.js'
import { Head, StationSelect, usePlanning } from './components/parts.jsx'

const cellTone = (n, cap) => (n > cap ? 'bg-[#fde8ea]' : n > cap * 0.85 ? 'bg-brand-soft' : '')
const selCls = 'min-h-9 rounded-md border border-line bg-white px-1.5 text-sm'

export default function ShipmentPlanner({ readOnly }) {
  const { L, stations } = usePlanning()
  const { user } = useAuth()
  const toast = useToast()
  const [k, setK] = useState('')
  const [pick, setPick] = useState({})
  const who = user?.roleLabel ?? 'Ops user'
  const rows = L.filter((o) => !k || o.stn === k)
  const count = (stn, d) => L.filter((o) => o.stn === stn && plDay(o) === d).length
  const unplanned = rows.filter((o) => !o.plan && o.st !== 'DS').sort((a, b) => a.sla - b.sla)
  const planned = rows.filter((o) => o.plan).sort((a, b) => a.plan.d - b.plan.d)
  const promised = (o) => new Date(new Date(o.sla).setHours(0, 0, 0, 0)).getTime()

  const auto = () => {
    let n = 0
    let late = 0
    unplanned.forEach((o) => {
      const d = suggestDay(o, count)
      o.plan = { d, slot: o.slot || 'Any time', by: `Auto-plan · ${who}`, t: Date.now() }
      n++
      if (d > promised(o)) late++
    })
    bump()
    toast(`${n} shipments planned${late ? ` · ${late} after their promised date` : ''}`, late > 0)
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
                  <td className="border border-line p-1.5"><b>{STATIONS[s].name}</b><br /><small className="text-muted">{plCap(s)} drops/day</small></td>
                  {next7().map((d) => {
                    const n = count(s, d)
                    return (
                      <td key={d} className={`border border-line p-1.5 ${cellTone(n, plCap(s))}`}>
                        {holidayOf(d) && <small className="block font-semibold text-[#b58900]">Holiday</small>}
                        {n} / {plCap(s)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Red: over capacity · amber: above 85%. Unplanned shipments are counted on their estimated day.</p>
      </Card>
      <Card title={`Unplanned · ${unplanned.length}`}>
        {unplanned.length ? (
          <Table cols={['Shipment', 'Station', 'Stage', 'Promised by', 'Estimated day', 'Plan for', 'Slot', '']}>
            {unplanned.slice(0, 60).map((o) => {
              const sug = suggestDay(o, count)
              const p = pick[o.id] ?? { d: sug, slot: o.slot || 'Any time' }
              const late = p.d > promised(o)
              const set = (x) => setPick({ ...pick, [o.id]: { ...p, ...x } })
              return (
                <tr key={o.id}>
                  <Td><ShipLink o={o} sub={cgOf(o)} /></Td>
                  <Td>{STATIONS[o.stn].name}</Td>
                  <Td><StatusBadge st={o.st} /></Td>
                  <Td className={late ? 'font-semibold text-accent' : ''}>{fD(o.sla)}</Td>
                  <Td>{i2d(plDay(o))}</Td>
                  <Td>
                    <select className={selCls} value={p.d} disabled={readOnly} onChange={(e) => set({ d: +e.target.value })}>
                      {next7().map((d) => <option key={d} value={d}>{i2d(d)}{d > promised(o) ? ' (late)' : ''}</option>)}
                    </select>
                  </Td>
                  <Td>
                    <select className={selCls} value={p.slot} disabled={readOnly} onChange={(e) => set({ slot: e.target.value })}>
                      {['Any time', ...SLOTS].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </Td>
                  <Td>{!readOnly && <Button small variant="primary" onClick={() => { planShipment(o, p.d, p.slot, who); toast(`${o.awb || o.id} planned for ${i2d(p.d)}`) }}>Plan</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <Empty>Every shipment has a planned day</Empty>
        )}
      </Card>
      <Card title={`Planned · ${planned.length}`}>
        {planned.length ? (
          <Table cols={['Shipment', 'Station', 'Day', 'Slot', 'Planned by', '']}>
            {planned.map((o) => (
              <tr key={o.id}>
                <Td><ShipLink o={o} /></Td>
                <Td>{STATIONS[o.stn].name}</Td>
                <Td>{i2d(o.plan.d)}</Td>
                <Td>{o.plan.slot}</Td>
                <Td><small>{o.plan.by}</small></Td>
                <Td>{!readOnly && <LinkBtn onClick={() => unplan(o)}>Unplan</LinkBtn>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>Nothing planned yet</Empty>
        )}
        <p className="mt-2 text-[13.5px] text-muted">{plural(planned.length, 'planned shipment')} in scope.</p>
      </Card>
    </>
  )
}
