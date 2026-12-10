import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { hubDist } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fT } from '@/utils/format.js'
import { HOLIDAYS, day0, fromYmd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { NumIn } from '@/pages/OrderToDelivery/Planning/components/parts.jsx'
import { NETPLAN, fD, kmOf, promise, svc } from './services/networkPlan.js'

const READY = [[0, 'Ready now'], [2, 'Packed in 2 h'], [6, 'Merchant pickup in 6 h'], [20, 'Merchant pickup tomorrow']]
const Prm = ({ p }) => (p.no ? <span className="font-semibold text-accent">{p.no}</span> : <><b>{fD(p.d)}</b> · {p.win}</>)
const lateBy = (ms) => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} min` : `${Math.round(ms / 3600e3)} h`)

export default function DeliveryPromise({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const [fc, setFc] = useState('BLR-FC1')
  const [pin, setPin] = useState('560034')
  const [hol, setHol] = useState({ d: '', n: '' })
  const r = svc(pin)
  const k = r.k
  const del = orders.filter((o) => o.st === 'DEL')
  const kept = del.filter((o) => o.pod.t <= o.sla).length
  const pct = del.length ? Math.round((kept / del.length) * 100) : null
  const km = k ? (FCS[fc].city === STATIONS[k].city ? kmOf(pin, k) + 18 : Math.round(hubDist(FCS[fc].city, STATIONS[k].city) * 7)) : 0

  const addHol = () => {
    if (!hol.d) return toast('Pick a date', true)
    if (fromYmd(hol.d) < day0()) return toast('Pick today or a later date', true)
    if (HOLIDAYS.some((h) => h[0] === hol.d)) return toast(`${fD(fromYmd(hol.d))} is already a holiday`, true)
    HOLIDAYS.push([hol.d, hol.n.trim() || 'Holiday'])
    HOLIDAYS.sort((a, b) => a[0].localeCompare(b[0]))
    setHol({ d: '', n: '' })
    bump()
    toast('Holiday added: planning, capacity and promises skip it')
  }

  return (
    <>
      <PageHead title="Delivery promise engine" sub="Calculates an achievable delivery date and time from stock location, cut-offs, transit time, station capacity, holidays and slot availability." />
      <Kpis items={[{ v: pct == null ? '—' : `${pct}%`, l: 'Promises kept · period', tone: pct == null ? undefined : pct >= 90 ? 'k' : 'r' }, { v: del.length, l: 'Delivered · period' }, { v: del.length - kept, l: 'Missed promises', tone: del.length - kept ? 'r' : undefined }]} />
      <Card title="Promise inputs">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Ships from"><select className={inputCls} value={fc} onChange={(e) => setFc(e.target.value)}>{Object.entries(FCS).map(([x, v]) => <option key={x} value={x}>{v.name}</option>)}</select></Field>
          <Field label="Delivery PIN"><input className={inputCls} maxLength={6} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} /></Field>
          <Field label="Distance"><input className={inputCls} disabled value={k ? `${km} km` : '—'} /></Field>
          <Field label="Same-day cut-off (hour, 8–18)"><NumIn min={8} max={18} disabled={readOnly} className="w-full" value={NETPLAN.cut.same} onCommit={(v) => { NETPLAN.cut.same = v; bump() }} /></Field>
          <Field label="Standard cut-off (hour, 8–22)"><NumIn min={8} max={22} disabled={readOnly} className="w-full" value={NETPLAN.cut.std} onCommit={(v) => { NETPLAN.cut.std = v; bump() }} /></Field>
        </div>
        {!k ? (
          <p className="font-semibold text-accent">PIN not serviceable</p>
        ) : !r.ok ? (
          <p className="font-semibold text-accent">This PIN is suspended: {r.blk}</p>
        ) : (
          <>
            <h3 className="mb-1 mt-2 font-display text-lg font-bold">Simulated promise by readiness</h3>
            <Table cols={['Service', ...READY.map((x) => x[1])]}>
              {['Same day', 'Express', 'Standard', 'Scheduled slot', 'Appointment'].map((opt) => (
                <tr key={opt}><Td><b>{opt}</b></Td>{READY.map(([h]) => <Td key={h}><Prm p={promise(fc, k, opt, Date.now() + h * 3600e3, pin)} /></Td>)}</tr>
              ))}
            </Table>
            <h3 className="mb-1 mt-4 font-display text-lg font-bold">How it was worked out (ready now)</h3>
            <Table cols={['Service', 'Promise', 'How it was worked out']}>
              {['Same day', 'Express', 'Standard', 'Scheduled slot', 'Appointment'].map((opt) => {
                const p = promise(fc, k, opt, Date.now(), pin)
                return (
                  <tr key={opt}>
                    <Td><b>{opt}</b></Td>
                    <Td><Prm p={p} /></Td>
                    <Td>{p.steps?.map(([a, b, t]) => <div key={a} className="text-[13px]">{a}: {b}{t ? ` · ${fT(t)}` : ''}</div>) ?? '—'}</Td>
                  </tr>
                )
              })}
            </Table>
          </>
        )}
        <h3 className="mb-1 mt-4 font-display text-lg font-bold">Service calendar</h3>
        {HOLIDAYS.length ? (
          <Table cols={['Date', 'Holiday', '']}>
            {HOLIDAYS.map((h) => (
              <tr key={h[0]}><Td>{fD(fromYmd(h[0]))}</Td><Td>{h[1]}</Td><Td>{!readOnly && <LinkBtn onClick={() => { HOLIDAYS.splice(HOLIDAYS.indexOf(h), 1); bump() }}>Remove</LinkBtn>}</Td></tr>
            ))}
          </Table>
        ) : (
          <Empty>No holidays set</Empty>
        )}
        {!readOnly && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <input type="date" aria-label="Holiday date" className={`${inputCls} w-auto`} value={hol.d} onChange={(e) => setHol({ ...hol, d: e.target.value })} />
            <input className={`${inputCls} w-56`} placeholder="Holiday name" value={hol.n} onChange={(e) => setHol({ ...hol, n: e.target.value })} />
            <Button onClick={addHol}>Add holiday</Button>
          </div>
        )}
        <p className="mt-2 text-[13.5px] text-muted">No deliveries on holidays. B2B appointments and dock deliveries also skip Sundays.</p>
      </Card>
      <Card title="Promised versus actual">
        {del.length ? (
          <Table cols={['Shipment', 'Service', 'Promised', 'Delivered', 'Result']}>
            {del.slice(-15).reverse().map((o) => (
              <tr key={o.id}>
                <Td><ShipLink o={o} /></Td>
                <Td>{o.opt}</Td>
                <Td className="whitespace-nowrap">{fT(o.sla)}</Td>
                <Td className="whitespace-nowrap">{fT(o.pod.t)}</Td>
                <Td>{o.pod.t <= o.sla ? <Badge tone="g">Kept</Badge> : <Badge tone="r">Late {lateBy(o.pod.t - o.sla)}</Badge>}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No deliveries in this period</Empty>
        )}
      </Card>
    </>
  )
}
