// Delivery slots per station: capacity, bookings, checkout holds, close/reopen, extra slots and blackouts.
import { USE_API } from '@/config/env.js'
import { LiveSlotManagement } from './components/LiveSchedule.jsx'
import { useEffect, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { UI_STATE, bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Meter, Note, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'
import { day0, ymd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { slotCap, slotClosed, slotHolds, slotUsed, slotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { stnName } from '@/pages/OrderToDelivery/LastMileDispatch/services/dispatch.js'

const NEW_SLOTS = ['07:00–10:00', '21:00–23:00', '12:00–14:00 (lunch)']
const liveHolds = () => UI_STATE.slotRes.filter((r) => r.exp > Date.now())
const isPast = (s, d) => d === day0() && new Date().getHours() + new Date().getMinutes() / 60 > +s.slice(6, 8)

// api mode: live data (same screen and wording); sample mode: the reference screen as it was
export default function SlotManagement(props) {
  return USE_API ? <LiveSlotManagement {...props} /> : <SampleSlotManagement {...props} />
}

function SampleSlotManagement({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [dayIdx, setDayIdx] = useState(0)
  const [form, setForm] = useState({ stn: '', slot: NEW_SLOTS[0], bd: ymd(day0(2)), br: 'City marathon road closures' })
  const [, setTick] = useState(0)
  const d = day0(dayIdx)
  const stn = stations.includes(form.stn) ? form.stn : stations[0] // never act on a station outside the scope
  const change = (fn) => () => {
    fn()
    bump()
  }

  // Checkout holds expire after 15 minutes: refresh while any are live.
  const anyHolds = liveHolds().length > 0
  useEffect(() => {
    if (!anyHolds) return
    const id = setInterval(() => setTick((x) => x + 1), 30e3)
    return () => clearInterval(id)
  }, [anyHolds])

  const head = <PageHead title="Delivery slots" sub="Bookable time windows per station with capacity, bookings and checkout reservations. Close a slot or change its capacity." />
  if (!stations.length) return <>{head}<Empty>No delivery station in the current scope. Choose a city or a delivery station in the header.</Empty></>

  const blackouts = UI_STATE.blackouts.filter((b) => STATIONS[b.k])
  const extra = Object.entries(UI_STATE.slotExtra).filter(([k, L]) => STATIONS[k] && L.length)
  const createSlot = () => {
    const w = form.slot.replace(' (lunch)', '')
    const L = (UI_STATE.slotExtra[stn] ??= [])
    if (!L.includes(w)) L.push(w)
    bump()
    toast(`Slot ${w} created at ${STATIONS[stn].name}`)
  }
  const addBlackout = () => {
    UI_STATE.blackouts.push({ k: stn, d: form.bd, r: form.br })
    bump()
    toast('Blackout added')
  }

  return (
    <>
      {head}
      <Card title="Create, release and black out slots">
        <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">A blackout closes every slot at that station for the day; customers are offered the next open slot.</p>
        {!readOnly && (
          <>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-3">
              <Field label="Station">
                <select className={inputCls} value={stn} onChange={(e) => setForm({ ...form, stn: e.target.value })}>
                  {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
                </select>
              </Field>
              <Field label="New slot">
                <select className={inputCls} value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
                  {NEW_SLOTS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
            </div>
            <div className="mb-2 flex flex-wrap gap-2">
              <Button variant="primary" onClick={createSlot}>Create slot</Button>
              <Button onClick={() => { const n = liveHolds().length; UI_STATE.slotRes = []; bump(); toast(`${n} held reservations released`) }}>Release held reservations</Button>
            </div>
          </>
        )}
        <h3 className="mb-1.5 mt-3.5 font-display text-lg font-bold">Blackout periods</h3>
        <Table cols={['Station', 'Date', 'Reason', '']}>
          {blackouts.length ? (
            blackouts.map((b, i) => (
              <tr key={`${b.k}|${b.d}|${i}`}>
                <Td>{STATIONS[b.k].name}</Td>
                <Td>{fD(new Date(`${b.d}T00:00:00`).getTime())}</Td>
                <Td>{b.r}</Td>
                <Td>{!readOnly && <button className="font-semibold text-info" onClick={change(() => UI_STATE.blackouts.splice(UI_STATE.blackouts.indexOf(b), 1))}>Remove</button>}</Td>
              </tr>
            ))
          ) : (
            <tr><td colSpan={4}><Empty>Nothing to show in this scope</Empty></td></tr>
          )}
        </Table>
        {!readOnly && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input type="date" aria-label="Blackout date" className={`${inputCls} max-w-[180px]`} value={form.bd} onChange={(e) => setForm({ ...form, bd: e.target.value })} />
            <input aria-label="Blackout reason" className={`${inputCls} max-w-[260px]`} value={form.br} onChange={(e) => setForm({ ...form, br: e.target.value })} />
            <Button small onClick={addBlackout}>Add blackout for selected station</Button>
          </div>
        )}
        {extra.length > 0 && <p className="mt-2 text-[13.5px] text-muted">Extra slots: {extra.map(([k, L]) => `${STATIONS[k].name}: ${L.join(', ')}`).join(' · ')}</p>}
      </Card>

      <div className="mb-4 flex gap-1 border-b-[1.5px] border-line">
        {[0, 1, 2].map((i) => (
          <button key={i} onClick={() => setDayIdx(i)} className={`-mb-[1.5px] border-b-[3px] px-3.5 py-2.5 font-semibold ${dayIdx === i ? 'border-brand' : 'border-transparent text-muted'}`}>
            {i === 0 ? 'Today' : fD(day0(i))}
          </button>
        ))}
      </div>

      {stations.map((k) => (
        <Card key={k} title={stnName(k)}>
          <Table cols={['Slot', 'Booked', 'Capacity', 'Reserved at checkout#', 'Status', '']}>
            {slotsOf(k).map((s) => {
              const res = slotHolds(k, s, d)
              const u = slotUsed(k, s, d) + res
              const c = slotCap(k, s, d)
              const past = isPast(s, d)
              const off = slotClosed(k, s, d)
              const full = u >= c
              return (
                <tr key={s}>
                  <Td className="w-[16%]"><b>{s}</b></Td>
                  <Td className="w-[22%] min-w-[150px]"><Meter value={c ? Math.round((u / c) * 100) : 100} warn={full} /><small className="text-muted">{u} of {c}</small></Td>
                  <Td className="w-[18%]">
                    <div className="flex items-center gap-1.5">
                      {!readOnly && <Button small onClick={change(() => (UI_STATE.slotCap[`${k}|${s}`] = Math.max(0, c - 2)))} aria-label="Less">−</Button>}
                      <b className="w-8 text-center">{c}</b>
                      {!readOnly && <Button small onClick={change(() => (UI_STATE.slotCap[`${k}|${s}`] = c + 2))} aria-label="More">+</Button>}
                    </div>
                  </Td>
                  <Td num className="w-[12%]">{res}</Td>
                  <Td className="w-[12%]">{past ? <Badge>Past</Badge> : off ? <Badge tone="r">Closed</Badge> : full ? <Badge tone="r">Full</Badge> : <Badge tone="g">Open</Badge>}</Td>
                  <Td>
                    {!past && !readOnly && (
                      <div className="flex gap-1.5">
                        <Button small disabled={off || full} onClick={() => { UI_STATE.slotRes.push({ k, s, d, exp: Date.now() + 15 * 60e3 }); bump(); toast(`Slot ${s} held for 15 min at checkout`) }}>Reserve</Button>
                        <Button small onClick={change(() => { const key = `${k}|${s}|${d}`; if (UI_STATE.slotOff[key]) delete UI_STATE.slotOff[key]; else UI_STATE.slotOff[key] = 1 })}>{off ? 'Reopen' : 'Close'}</Button>
                      </div>
                    )}
                  </Td>
                </tr>
              )
            })}
          </Table>
        </Card>
      ))}
      <Note>Checkout reservations hold a slot for 15 minutes while the customer pays in OMS.</Note>
    </>
  )
}
