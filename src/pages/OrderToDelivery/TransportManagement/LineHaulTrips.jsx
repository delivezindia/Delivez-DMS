import { useState } from 'react'
import { FULFILMENT_CENTRES as FCS, STATIONS } from '@/config/scope.js'
import { stnBlocked } from '@/config/permissions.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { loadOk, tripOrders, tripWt } from '@/data/hub.js'
import { arriveTrip, startTrip } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { vehNo } from '@/pages/OrderToDelivery/OutboundDispatch/services/outbound.js'
import { Badge, Button, Card, Empty, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { DRV8, FD_VT, LH_VT, createTrip, newPh, newSeal } from './services/transport.js'
import { DocLink, Frm, MErr, PBar, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveLineHaulTrips } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function LineHaulTrips(props) {
  return USE_API ? <LiveLineHaulTrips {...props} /> : <SampleLineHaulTrips {...props} />
}

// Artifact laneKey: feeder runs by FC and station, line-haul by origin city and destination.
const laneKey = (m) => (m.direct ? `F|${m.fc}|${m.to}` : `L|${FCS[m.fc]?.city ?? m.fc}|${m.to}`)
const pick = (L) => L[Math.floor(Math.random() * L.length)]
const Fld = ({ label, children }) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{label}</span>{children}</label>

function SampleLineHaulTrips({ readOnly }) {
  const { trips, bags } = useTM()
  const { user } = useAuth()
  const toast = useToast()
  const can = (a) => !readOnly && !stnBlocked(user?.role, a) // station-level roles do not plan, depart or arrive line-haul trips
  const [plan, setPlan] = useState(null)
  const [arr, setArr] = useState(null)
  const [err, setErr] = useState('')
  const g = {}
  bags.filter((m) => !m.trip).forEach((m) => (g[laneKey(m)] ??= []).push(m))

  const openPlan = (k) => {
    const [f, a] = k.split('|')
    const h = f === 'F' ? FCS[a].city : a
    setErr('')
    setPlan({ k, f, veh: vehNo(h), vt: (f === 'F' ? FD_VT : LH_VT)[0], drv: pick(DRV8), ph: newPh(), seal: newSeal() })
  }
  const planGo = () => {
    const L = bags.filter((m) => !m.trip && laneKey(m) === plan.k)
    const veh = plan.veh.trim()
    const seal = plan.seal.trim()
    if (!veh || !seal) return setErr('Vehicle number and seal are required')
    if (!L.length) return setPlan(null)
    const t = createTrip(L, { veh, vt: plan.vt, drv: plan.drv, ph: plan.ph, seal })
    setPlan(null)
    toast(`Trip ${t.id} planned`)
  }
  const depart = (t) => {
    if (!t.handover) return toast(`${t.id}: dispatch blocked · finish warehouse handover scans and checks first`, true)
    if (!loadOk(t)) return toast(`${t.id}: dispatch blocked · load ${tripWt(t)} kg exceeds ${t.vt} capacity`, true)
    if (startTrip(t) === false) return
    toast(`${t.id} departed`)
  }
  const arrGo = () => {
    const t = arr.t
    const s = arr.s.trim().toUpperCase()
    if (!s) return setErr('Scan or type the seal number')
    if (s !== t.seal && !arr.w) {
      setArr({ ...arr, w: 1 })
      return setErr('Seal does not match. Press Record arrival again to log a seal exception.')
    }
    arriveTrip(t, s)
    t.sealIn = s
    setArr(null)
    toast(s === t.seal ? `${t.id} arrived, seal intact` : `${t.id} arrived with seal exception`, s !== t.seal)
  }
  const set = (k) => (e) => setPlan({ ...plan, [k]: e.target.value })
  const nPlan = plan ? bags.filter((m) => !m.trip && laneKey(m) === plan.k).length : 0

  return (
    <>
      <PageHead title="Line-haul & feeder trips" sub="Plan vehicles for closed manifests, seal the truck, and track it gateway to gateway. Arrival requires a seal check before shipments move to station inbound." />
      <Card title="Manifests waiting for a vehicle">
        {Object.keys(g).length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2.5">
            {Object.entries(g).map(([k, ms]) => {
              const [f, a, b] = k.split('|')
              return (
                <div key={k} className="rounded-lg border border-line bg-white p-3">
                  <h3 className="font-display text-[15.5px] font-bold">{f === 'F' ? `Feeder · ${a} → ${STATIONS[b]?.name ?? b}` : `${a} → ${b} line-haul`}</h3>
                  <p className="my-1.5 text-[13.5px] text-muted">{plural(ms.length, 'manifest')} · {ms.reduce((x, m) => x + m.ids.length, 0)} shipments · {ms.reduce((x, m) => x + m.wt, 0).toFixed(1)} kg</p>
                  {can('planTrip') && <Button small variant="primary" onClick={() => openPlan(k)}>Plan vehicle</Button>}
                </div>
              )
            })}
          </div>
        ) : <Empty>All manifests have a vehicle.</Empty>}
      </Card>
      <Card title="Trips">
        {/* Artifact linehaul uses a plain table: no 'Nothing to show' row when empty. */}
        <Table cols={['Trip', 'Lane', 'Vehicle', 'Driver', 'Seal', 'Load#', 'Progress', 'Status', '']}>
          {trips.slice().reverse().map((t) => {
            const os = tripOrders(t)
            const pc = t.st === 'Arrived' ? 100 : t.st === 'Planned' ? 0 : Math.min(95, Math.max(3, ((Date.now() - t.dep) / (t.eta - t.dep)) * 100))
            return (
              <tr key={t.id}>
                <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.kind}</small></Td>
                <Td>{t.from} → {STATIONS[t.to] ? STATIONS[t.to].name : t.to}</Td>
                <Td><span className="font-mono">{t.veh}</span><br /><small className="text-muted">{t.vt}</small></Td>
                <Td>{t.drv}<br /><small className="text-muted">{t.ph}</small></Td>
                <Td className="font-mono">{t.seal}{t.sealOk === false && <><br /><Badge tone="r">Seal exception</Badge></>}</Td>
                <Td num>{os.length} shp<br /><small className="text-muted">{(t.mfs || []).length} bags</small></Td>
                <Td className="min-w-[120px]"><PBar p={pc} /><small className="text-muted">{t.st === 'Arrived' ? `Arrived ${fT(t.arr)}` : t.st === 'Departed' ? `ETA ${fT(t.eta)}` : `ETD ${fT(t.etd)}`}</small></Td>
                <Td><Badge tone={t.st === 'Arrived' ? 'g' : t.st === 'Departed' ? 'b' : 'y'}>{t.st}</Badge></Td>
                <Td className="whitespace-nowrap">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {can('dep') && t.st === 'Planned' && <Button small variant="primary" onClick={() => depart(t)}>Depart</Button>}
                    {can('arr') && t.st === 'Departed' && <Button small variant="yellow" onClick={() => { setErr(''); setArr({ t, s: '' }) }}>Arrive</Button>}
                    <DocLink t="trip" id={t.id}>Trip sheet</DocLink>
                  </div>
                </Td>
              </tr>
            )
          })}
        </Table>
      </Card>

      {plan && (
        <Modal title="Plan vehicle" onClose={() => setPlan(null)} footer={<><Button onClick={() => setPlan(null)}>Cancel</Button><Button variant="primary" onClick={planGo}>Create trip</Button></>}>
          <p className="mb-2">{plan.f === 'F' ? 'Same-city feeder run' : 'Line-haul'} for {nPlan} manifests.</p>
          <Frm>
            <Fld label="Vehicle number"><input className={inputCls} value={plan.veh} onChange={set('veh')} /></Fld>
            <Fld label="Vehicle type"><select className={inputCls} value={plan.vt} onChange={set('vt')}>{(plan.f === 'F' ? FD_VT : LH_VT).map((v) => <option key={v}>{v}</option>)}</select></Fld>
            <Fld label="Driver"><input className={inputCls} value={plan.drv} onChange={set('drv')} /></Fld>
            <Fld label="Driver phone"><input className={inputCls} value={plan.ph} onChange={set('ph')} /></Fld>
            <Fld label="Vehicle seal no."><input className={inputCls} value={plan.seal} onChange={set('seal')} /></Fld>
          </Frm>
          <MErr>{err}</MErr>
        </Modal>
      )}
      {arr && (
        <Modal title={`Arrival · ${arr.t.id}`} onClose={() => setArr(null)} footer={<><Button onClick={() => setArr(null)}>Cancel</Button><Button variant="primary" onClick={arrGo}>Record arrival</Button></>}>
          <p className="mb-2">{arr.t.veh} from {arr.t.from} with {plural((arr.t.mfs || []).length, 'bag')}. Scan the vehicle seal before unloading.</p>
          <Fld label={<>Seal scanned <em>expected {arr.t.seal}</em></>}>
            <input className={inputCls} value={arr.s} onChange={(e) => setArr({ ...arr, s: e.target.value })} placeholder={arr.t.seal} autoFocus />
          </Fld>
          <MErr>{err}</MErr>
        </Modal>
      )}
    </>
  )
}
