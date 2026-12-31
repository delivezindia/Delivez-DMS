import { useState } from 'react'
import { useNetwork } from '@/hooks/useNetwork.js'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { hubDist } from '@/data/network.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Field, Kpis, LinkBtn, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { ShipLink } from '@/pages/OrderToDelivery/DeliveryManagement/components/parts.jsx'
import { fD, fT, fmtN } from '@/utils/format.js'
import { HOLIDAYS, fromYmd } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { NETPLAN, kmOf, promise, svc } from './services/networkPlan.js'
import { USE_API } from '@/config/env.js'
import { LivePromise } from './components/LiveNetwork.jsx'

const READY = [[0, 'Ready now'], [2, 'Packed in 2 h'], [6, 'Merchant pickup in 6 h'], [20, 'Merchant pickup tomorrow']]
// Cut-off hour: committed as typed when the field changes (blur or Enter), like a native change event.
function CutIn({ k, max, disabled }) {
  const [txt, setTxt] = useState(null)
  const commit = (v) => {
    setTxt(null)
    if (+v !== NETPLAN.cut[k]) {
      NETPLAN.cut[k] = +v
      bump()
    }
  }
  return <input type="number" min={8} max={max} disabled={disabled} className={inputCls} value={txt ?? NETPLAN.cut[k]} onChange={(e) => setTxt(e.target.value)} onBlur={(e) => commit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commit(e.target.value)} />
}
const Prm = ({ p }) => (p.no ? <span className="text-accent">{p.no}</span> : <><b>{fD(p.d)}</b> · {p.win}</>)

function SampleDeliveryPromise({ readOnly }) {
  const { orders } = useNetwork()
  const toast = useToast()
  const { fc, pin } = NETPLAN
  const setFc = (v) => { NETPLAN.fc = v; bump() }
  const setPin = (v) => { NETPLAN.pin = v; bump() }
  const [rd, setRd] = useState(0)
  const [hol, setHol] = useState({ d: '', n: '' })
  const r = svc(pin)
  const k = r.k
  const del = orders.filter((o) => o.st === 'DEL' && o.pod)
  const kept = del.filter((o) => o.pod.t <= o.sla).length
  const km = k ? (FCS[fc].city === STATIONS[k].city ? Math.round(kmOf(pin, k) + 18) : Math.round(hubDist(FCS[fc].city, STATIONS[k].city) * 7)) : 0

  const addHol = () => {
    if (!hol.d) return toast('Pick a date', true)
    HOLIDAYS.push([hol.d, hol.n || 'Holiday'])
    setHol({ d: '', n: '' })
    bump()
  }

  return (
    <>
      <PageHead title="Delivery promise engine" sub="Calculates an achievable delivery date and time from stock location, cut-offs, transit time, station capacity and slot availability." />
      <Card title="Promise inputs">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Pickup readiness"><select className={inputCls} value={rd} onChange={(e) => setRd(+e.target.value)}>{READY.map(([h, l]) => <option key={h} value={h}>{l}</option>)}</select></Field>
          <Field label="Distance"><input className={inputCls} disabled value={k ? `${fmtN(km)} km` : '—'} /></Field>
          <Field label="Same-day cut-off"><CutIn k="same" max={18} disabled={readOnly} /></Field>
          <Field label="Standard cut-off"><CutIn k="std" max={22} disabled={readOnly} /></Field>
        </div>
        {k && (
          <>
            <h3 className="mb-1.5 mt-3.5 font-display text-lg font-bold">Simulated promise by readiness</h3>
            <Table cols={['Service', ...READY.map((x) => x[1])]}>
              {['Same day', 'Express', 'Standard', 'Scheduled slot', 'Appointment'].map((opt) => (
                <tr key={opt}><Td><b>{opt}</b></Td>{READY.map(([h]) => <Td key={h}><Prm p={promise(fc, k, opt, Date.now() + h * 3600e3)} /></Td>)}</tr>
              ))}
            </Table>
          </>
        )}
        <h3 className="mb-1.5 mt-3.5 font-display text-lg font-bold">Service calendar</h3>
        <Table cols={['Date', 'Holiday', '']} empty>
          {HOLIDAYS.map((h, i) => (
            <tr key={`${h[0]}${i}`}><Td>{fD(fromYmd(h[0]))}</Td><Td>{h[1]}</Td><Td>{!readOnly && <LinkBtn onClick={() => { HOLIDAYS.splice(i, 1); bump() }}>Remove</LinkBtn>}</Td></tr>
          ))}
        </Table>
        {!readOnly && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input type="date" aria-label="Holiday date" className={`${inputCls} !w-[180px]`} value={hol.d} onChange={(e) => setHol((q) => ({ ...q, d: e.target.value }))} />
            <input className={`${inputCls} !w-[220px]`} placeholder="Holiday name" value={hol.n} onChange={(e) => setHol((q) => ({ ...q, n: e.target.value }))} />
            <Button small onClick={addHol}>Add holiday</Button>
          </div>
        )}
        <p className="mt-2 text-[13.5px] text-muted">No deliveries on holidays. B2B appointments and dock deliveries also skip Sundays.</p>
      </Card>
      <Kpis items={[{ v: del.length ? `${Math.round((kept / del.length) * 100)}%` : '—', l: 'Promises kept · period', tone: del.length && kept / del.length >= 0.9 ? 'k' : 'r' }, { v: del.length, l: 'Delivered · period' }, { v: del.length - kept, l: 'Missed promises', tone: 'r' }]} />
      <Card title="Calculate a promise">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-3">
          <Field label="Ships from"><select className={inputCls} value={fc} onChange={(e) => setFc(e.target.value)}>{Object.entries(FCS).map(([x, v]) => <option key={x} value={x}>{v.name}</option>)}</select></Field>
          <Field label="Delivery PIN"><input className={inputCls} maxLength={6} inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.trim())} /></Field>
        </div>
        {k && !NETPLAN.pinBlk[pin] ? (
          <Table cols={['Service', 'Promise', 'How it was worked out']}>
            {['Same day', 'Express', 'Standard', 'Scheduled slot'].map((opt) => {
              const p = promise(fc, k, opt)
              return (
                <tr key={opt}>
                  <Td><b>{opt}</b></Td>
                  <Td><Prm p={p} /></Td>
                  <Td>{p.steps?.map(([a, b, t]) => <small key={a} className="block">{a}: {b}{t ? ` · ${fT(t)}` : ''}</small>)}</Td>
                </tr>
              )
            })}
          </Table>
        ) : (
          <p className="text-accent">{k ? 'This PIN is suspended' : 'PIN not serviceable'}</p>
        )}
      </Card>
      <Card title="Promised versus actual">
        <Table cols={['Shipment', 'Service', 'Promised', 'Delivered', 'Result']} empty>
          {del.slice(-15).reverse().map((o) => (
            <tr key={o.id}>
              <Td><ShipLink o={o} /></Td>
              <Td>{o.opt}</Td>
              <Td>{fT(o.sla)}</Td>
              <Td>{fT(o.pod.t)}</Td>
              <Td>{o.pod.t <= o.sla ? <Badge tone="g">Kept</Badge> : <Badge tone="r">Late {Math.round((o.pod.t - o.sla) / 3600e3)} h</Badge>}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  )
}

// API mode: live data from the DMS backend (Network planning service); otherwise the reference sample.
export default function DeliveryPromise(props) {
  return USE_API ? <LivePromise {...props} /> : <SampleDeliveryPromise {...props} />
}
