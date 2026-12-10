// Delivery slots per station: capacity, bookings, checkout holds, close/reopen, extra slots and blackouts.
import { useEffect, useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { NETWORK, SLOTS } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Meter, Note, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD, plural } from '@/utils/format.js'
import { day0, ymd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { slotCap as capOf, slotsOf as allSlotsOf } from '@/pages/OrderToDelivery/NetworkPlanning/services/networkPlan.js'
import { slotHours } from './services/lifecycle.js'

const EXTRA = ['07:00–10:00', '21:00–23:00'] // slots that do not overlap the standard ones
const slotsOf = (k) => allSlotsOf(k).slice().sort((a, b) => slotHours(a)[0] - slotHours(b)[0])
const liveHolds = () => UI_STATE.slotRes.filter((r) => r.exp > Date.now())
const prune = () => (UI_STATE.slotRes = liveHolds())
const holdsOf = (k, s, d) => liveHolds().filter((r) => r.k === k && r.s === s && r.d === d).length
const booked = (k, s, d) =>
  NETWORK.orders.filter((o) => o.stn === k && o.slot === s && new Date(o.sla).toDateString() === new Date(d).toDateString() && !['DEL', 'RTO', 'CXL', 'CON', 'SPL'].includes(o.st)).length
const blackoutOf = (k, d) => UI_STATE.blackouts.find((b) => b.k === k && b.d === ymd(d))
const isPast = (s, d) => d === day0() && new Date().getHours() + new Date().getMinutes() / 60 >= slotHours(s)[1]

export default function SlotManagement({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [dayIdx, setDayIdx] = useState(0)
  const [form, setForm] = useState({ stn: '', slot: EXTRA[0], bd: ymd(day0(2)), br: 'City marathon road closures' })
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

  const addBlackout = () => {
    if (!form.bd) return toast('Choose a date', true)
    if (form.bd < ymd(day0())) return toast('The date is in the past', true)
    if (!form.br.trim()) return toast('Give a reason', true)
    if (UI_STATE.blackouts.some((b) => b.k === stn && b.d === form.bd)) return toast(`${STATIONS[stn].name} already has a blackout on that day`, true)
    UI_STATE.blackouts.push({ k: stn, d: form.bd, r: form.br.trim() })
    bump()
    toast(`Blackout added for ${STATIONS[stn].name} on ${fD(new Date(`${form.bd}T00:00`).getTime())}`)
  }

  if (!stations.length)
    return (
      <>
        <PageHead title="Delivery slots" sub="Bookable time windows per station with capacity, bookings and checkout reservations." />
        <Empty>No delivery station in the current scope. Choose a city or a delivery station in the header.</Empty>
      </>
    )

  return (
    <>
      <PageHead title="Delivery slots" sub="Bookable time windows per station with capacity, bookings and checkout reservations. Close a slot or change its capacity." />
      <div className="mb-4 flex gap-1 border-b-[1.5px] border-line">
        {[0, 1, 2].map((i) => (
          <button key={i} onClick={() => setDayIdx(i)} className={`-mb-[1.5px] border-b-[3px] px-3.5 py-2.5 font-semibold ${dayIdx === i ? 'border-brand' : 'border-transparent text-muted'}`}>
            {i === 0 ? 'Today' : fD(day0(i))}
          </button>
        ))}
      </div>

      {stations.map((k) => {
        const bo = blackoutOf(k, d)
        return (
          <Card key={k} title={STATIONS[k].name} action={bo && <Badge tone="r">Blackout · {bo.r}</Badge>}>
            <Table cols={['Slot', 'Booked', 'Daily capacity (every day)', 'Reserved at checkout#', 'Status', '']}>
              {slotsOf(k).map((s) => {
                const res = holdsOf(k, s, d)
                const u = booked(k, s, d) + res
                const cap = capOf(k, s)
                const past = isPast(s, d)
                const off = !!UI_STATE.slotOff[`${k}|${s}|${d}`]
                const closed = off || !!bo || cap === 0
                const full = u >= cap
                return (
                  <tr key={s}>
                    <Td><b>{s}</b>{!SLOTS.includes(s) && <><br /><small className="text-muted">Extra slot</small></>}</Td>
                    <Td className="min-w-[150px]"><Meter value={cap ? Math.round((u / cap) * 100) : 100} warn={full} /><small className="text-muted">{u} of {cap}{u > cap ? ` · ${u - cap} over capacity` : ''}</small></Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        {!readOnly && <Button small disabled={cap === 0} onClick={change(() => (UI_STATE.slotCap[`${k}|${s}`] = Math.max(0, cap - 2)))} aria-label="Decrease capacity">−</Button>}
                        <b className="w-8 text-center">{cap}</b>
                        {!readOnly && <Button small onClick={change(() => (UI_STATE.slotCap[`${k}|${s}`] = cap + 2))} aria-label="Increase capacity">+</Button>}
                      </div>
                    </Td>
                    <Td num>{res}</Td>
                    <Td>
                      {past ? <Badge>Past</Badge> : bo ? <Badge tone="r">Blackout</Badge> : off ? <Badge tone="r">Closed</Badge> : cap === 0 ? <Badge tone="r">No capacity</Badge> : full ? <Badge tone="r">Full</Badge> : <Badge tone="g">Open</Badge>}
                    </Td>
                    <Td>
                      {!past && !readOnly && (
                        <div className="flex gap-1.5">
                          <Button small disabled={closed || full} onClick={() => { prune(); UI_STATE.slotRes.push({ k, s, d, exp: Date.now() + 15 * 60e3 }); bump(); toast(`Slot ${s} held for 15 min at checkout`) }}>Reserve</Button>
                          <Button small disabled={!!bo} title={bo ? 'The whole day is blacked out' : undefined} onClick={change(() => { const key = `${k}|${s}|${d}`; UI_STATE.slotOff[key] = !UI_STATE.slotOff[key] })}>{off ? 'Reopen' : 'Close'}</Button>
                          {!SLOTS.includes(s) && <Button small onClick={change(() => { UI_STATE.slotExtra[k] = (UI_STATE.slotExtra[k] || []).filter((x) => x !== s) })}>Remove</Button>}
                        </div>
                      )}
                    </Td>
                  </tr>
                )
              })}
            </Table>
          </Card>
        )
      })}
      <Note>Capacity applies to every day; close a slot to stop bookings on one day. Checkout reservations hold a slot for 15 minutes while the customer pays in OMS.</Note>

      {!readOnly && (
        <Card title="Create, release and black out slots" className="mt-4">
          <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">A blackout closes every slot at that station for the day; customers are offered the next open slot.</p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-3">
            <Field label="Station">
              <select className={inputCls} value={stn} onChange={(e) => setForm({ ...form, stn: e.target.value })}>
                {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
              </select>
            </Field>
            <Field label="New slot">
              <select className={inputCls} value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
                {EXTRA.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="mb-4 flex flex-wrap gap-2">
            <Button
              onClick={() => {
                const L = (UI_STATE.slotExtra[stn] ??= [])
                if (L.includes(form.slot)) return toast(`${form.slot} already exists at ${STATIONS[stn].name}`, true)
                L.push(form.slot)
                bump()
                toast(`Slot ${form.slot} created at ${STATIONS[stn].name}`)
              }}
            >
              Create slot
            </Button>
            <Button onClick={() => { const n = liveHolds().length; UI_STATE.slotRes = []; bump(); toast(`${plural(n, 'held reservation')} released`) }}>Release held reservations</Button>
          </div>
          <h3 className="mb-1.5 font-display text-lg font-bold">Blackout periods</h3>
          {UI_STATE.blackouts.filter((b) => b.d && STATIONS[b.k]).length ? (
            <Table cols={['Station', 'Date', 'Reason', '']}>
              {UI_STATE.blackouts.filter((b) => b.d && STATIONS[b.k]).map((b) => (
                <tr key={`${b.k}|${b.d}`}>
                  <Td>{STATIONS[b.k].name}</Td>
                  <Td>{fD(new Date(`${b.d}T00:00`).getTime())}</Td>
                  <Td>{b.r}</Td>
                  <Td><button className="font-semibold text-info" onClick={change(() => UI_STATE.blackouts.splice(UI_STATE.blackouts.indexOf(b), 1))}>Remove</button></Td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty>No blackout periods</Empty>
          )}
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-3">
            <Field label="Date"><input type="date" min={ymd(day0())} className={inputCls} value={form.bd} onChange={(e) => setForm({ ...form, bd: e.target.value })} /></Field>
            <Field label="Reason"><input className={inputCls} value={form.br} onChange={(e) => setForm({ ...form, br: e.target.value })} /></Field>
            <div className="mb-2.5"><Button onClick={addBlackout}>Add blackout for selected station</Button></div>
          </div>
        </Card>
      )}
    </>
  )
}
