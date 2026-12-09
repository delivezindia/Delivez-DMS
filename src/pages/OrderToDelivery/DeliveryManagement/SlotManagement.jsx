// Delivery slots per station: capacity, bookings, checkout holds, close/reopen, extra slots and blackouts.
import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { STATIONS } from '@/config/scope.js'
import { NETWORK, RIDERS, SLOTS } from '@/data/network.js'
import { UI_STATE, bump } from '@/data/store.js'
import { Badge, Button, Card, Field, Meter, Note, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fD } from '@/utils/format.js'

const day0 = (offset = 0) => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime() + offset * 864e5
}
const ymd = (t) => new Date(t).toISOString().slice(0, 10)
const slotsOf = (k) => SLOTS.concat(UI_STATE.slotExtra[k] || [])
const capOf = (k, s) => UI_STATE.slotCap[`${k}|${s}`] ?? RIDERS[k].length * 5
const holds = () => (UI_STATE.slotRes = UI_STATE.slotRes.filter((r) => r.exp > Date.now()))
const used = (k, s, d) =>
  NETWORK.orders.filter((o) => o.stn === k && o.slot === s && new Date(o.sla).toDateString() === new Date(d).toDateString() && !['DEL', 'RTO', 'CXL'].includes(o.st)).length +
  holds().filter((r) => r.k === k && r.s === s && r.d === d).length
const isClosed = (k, s, d) => !!UI_STATE.slotOff[`${k}|${s}|${d}`] || UI_STATE.blackouts.some((b) => b.k === k && b.d === ymd(d))
const isPast = (s, d) => d === day0() && new Date().getHours() >= parseInt(s.split('–')[1], 10)

export default function SlotManagement({ readOnly }) {
  const { stations } = useNetwork()
  const toast = useToast()
  const [dayIdx, setDayIdx] = useState(0)
  const [form, setForm] = useState({ stn: stations[0] ?? 'BLR-KRM', slot: '07:00–10:00', bd: ymd(day0(2)), br: 'City marathon road closures' })
  const d = day0(dayIdx)
  const change = (fn) => () => {
    fn()
    bump()
  }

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

      {stations.map((k) => (
        <Card key={k} title={STATIONS[k].name}>
          <Table cols={['Slot', 'Booked', 'Capacity', 'Reserved at checkout#', 'Status', '']}>
            {slotsOf(k).map((s) => {
              const u = used(k, s, d)
              const cap = capOf(k, s)
              const past = isPast(s, d)
              const closed = isClosed(k, s, d)
              const full = u >= cap
              const res = holds().filter((r) => r.k === k && r.s === s && r.d === d).length
              return (
                <tr key={s}>
                  <Td><b>{s}</b></Td>
                  <Td className="min-w-[150px]"><Meter value={cap ? Math.round((u / cap) * 100) : 100} warn={full} /><small className="text-muted">{u} of {cap}</small></Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      {!readOnly && <Button small onClick={change(() => (UI_STATE.slotCap[`${k}|${s}`] = Math.max(0, cap - 2)))} aria-label="Decrease capacity">−</Button>}
                      <b className="w-8 text-center">{cap}</b>
                      {!readOnly && <Button small onClick={change(() => (UI_STATE.slotCap[`${k}|${s}`] = cap + 2))} aria-label="Increase capacity">+</Button>}
                    </div>
                  </Td>
                  <Td num>{res}</Td>
                  <Td>{past ? <Badge>Past</Badge> : closed ? <Badge tone="r">Closed</Badge> : full ? <Badge tone="r">Full</Badge> : <Badge tone="g">Open</Badge>}</Td>
                  <Td>
                    {!past && !readOnly && (
                      <div className="flex gap-1.5">
                        <Button small disabled={closed || full} onClick={() => { UI_STATE.slotRes.push({ k, s, d, exp: Date.now() + 15 * 60e3 }); bump(); toast(`Slot ${s} held for 15 min at checkout`) }}>Reserve</Button>
                        <Button small onClick={change(() => { const key = `${k}|${s}|${d}`; UI_STATE.slotOff[key] = !UI_STATE.slotOff[key] })}>{UI_STATE.slotOff[`${k}|${s}|${d}`] ? 'Reopen' : 'Close'}</Button>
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

      {!readOnly && (
        <Card title="Create, release and black out slots" className="mt-4">
          <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">A blackout closes every slot at that station for the day; customers are offered the next open slot.</p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-3">
            <Field label="Station">
              <select className={inputCls} value={form.stn} onChange={(e) => setForm({ ...form, stn: e.target.value })}>
                {stations.map((k) => <option key={k} value={k}>{STATIONS[k].name}</option>)}
              </select>
            </Field>
            <Field label="New slot">
              <select className={inputCls} value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
                {['07:00–10:00', '21:00–23:00', '12:00–14:00 (lunch)'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="mb-4 flex flex-wrap gap-2">
            <Button onClick={() => { const L = (UI_STATE.slotExtra[form.stn] ??= []); if (!L.includes(form.slot)) L.push(form.slot); bump(); toast(`Slot ${form.slot} created at ${STATIONS[form.stn].name}`) }}>Create slot</Button>
            <Button onClick={() => { const n = holds().length; UI_STATE.slotRes = []; bump(); toast(`${n} held reservations released`) }}>Release held reservations</Button>
          </div>
          {Object.keys(UI_STATE.slotExtra).length > 0 && (
            <p className="mb-3 text-[13.5px] text-muted">Extra slots: {Object.entries(UI_STATE.slotExtra).map(([k, L]) => `${STATIONS[k].name}: ${L.join(', ')}`).join(' · ')}</p>
          )}
          <h3 className="mb-1.5 font-display text-lg font-bold">Blackout periods</h3>
          <Table cols={['Station', 'Date', 'Reason', '']}>
            {UI_STATE.blackouts.filter((b) => b.d).map((b, i) => (
              <tr key={i}>
                <Td>{STATIONS[b.k].name}</Td>
                <Td>{fD(new Date(b.d).getTime())}</Td>
                <Td>{b.r}</Td>
                <Td><button className="font-semibold text-info" onClick={change(() => UI_STATE.blackouts.splice(UI_STATE.blackouts.indexOf(b), 1))}>Remove</button></Td>
              </tr>
            ))}
          </Table>
          <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-end gap-x-3">
            <Field label="Date"><input type="date" className={inputCls} value={form.bd} onChange={(e) => setForm({ ...form, bd: e.target.value })} /></Field>
            <Field label="Reason"><input className={inputCls} value={form.br} onChange={(e) => setForm({ ...form, br: e.target.value })} /></Field>
            <div className="mb-2.5"><Button onClick={() => { UI_STATE.blackouts.push({ k: form.stn, d: form.bd, r: form.br }); bump(); toast('Blackout added') }}>Add blackout for selected station</Button></div>
          </div>
        </Card>
      )}
    </>
  )
}
