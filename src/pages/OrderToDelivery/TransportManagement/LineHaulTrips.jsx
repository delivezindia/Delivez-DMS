import { useState } from 'react'
import { Link } from 'react-router-dom'
import { VCAP } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { arriveTrip, startTrip } from '@/pages/OrderToDelivery/DeliveryManagement/services/lifecycle.js'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, fmtN } from '@/utils/format.js'
import { FD_VT, LH_VT, TM_UI, hubLabel, tripWt } from './services/transport.js'
import { HUB_FLEET } from '@/pages/OrderToDelivery/ResourceAssignment/services/resource.js'
import { Segment } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Bar, TripSheet, TripSt, useTM } from './components/parts.jsx'

export default function LineHaulTrips({ readOnly }) {
  const { trips } = useTM()
  const toast = useToast()
  // header search can ask for a tab (the found trip's status); used once
  const [tab, setTab] = useState(() => {
    const t = TM_UI.lhTab || 'Planned'
    TM_UI.lhTab = ''
    return t
  })
  const [plan, setPlan] = useState(null)
  const [arr, setArr] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [f, setF] = useState({})
  const L = trips.filter((t) => t.st === tab).sort((a, b) => (a.etd || 0) - (b.etd || 0))

  const openPlan = (t) => { setPlan(t); setF({ vt: t.vt, veh: '' }) }
  const savePlan = () => {
    const v = HUB_FLEET.find((x) => x.id === f.veh)
    plan.vt = v ? v.t : f.vt
    if (v) plan.veh = v.id
    bump()
    toast(`${plan.id} planned on a ${plan.vt}${v ? ` · ${v.id}` : ''}`)
    setPlan(null)
  }
  const depart = (t) => {
    if (!startTrip(t)) return toast('Warehouse handover pending · confirm it in Hub operations', true)
    toast(`${t.id} departed · seal ${t.seal}`)
  }
  const arrive = () => {
    const ok = (f.seal || '').trim().toUpperCase() === String(arr.seal).toUpperCase()
    arriveTrip(arr)
    arr.sealOk = ok
    arr.sealIn = f.seal
    bump()
    toast(ok ? `${arr.id} arrived · seal intact` : `${arr.id} arrived · seal exception recorded`, !ok)
    setArr(null)
  }
  const vts = plan ? (plan.kind === 'Feeder' ? FD_VT : LH_VT) : []

  return (
    <>
      <PageHead title="Line-haul & feeder trips" sub="Plan the vehicle, depart after warehouse handover, and record arrival with the seal check. Every trip has a printable trip sheet." />
      <Kpis items={[
        { v: trips.filter((t) => t.st === 'Planned').length, l: 'Planned' },
        { v: trips.filter((t) => t.st === 'Departed').length, l: 'In transit' },
        { v: trips.filter((t) => t.st === 'Arrived').length, l: 'Arrived' },
        { v: trips.filter((t) => t.sealOk === false).length, l: 'Seal exceptions', tone: 'r' },
      ]} />
      <Segment value={tab} onChange={setTab} items={[['Planned', 'Planned'], ['Departed', 'Departed'], ['Arrived', 'Arrived']]} />
      <Card title={`${tab} trips`}>
        {L.length ? (
          <Table cols={['Trip', 'Lane', 'Vehicle', 'Load', 'Times', 'Status', '']}>
            {L.map((t) => {
              const w = tripWt(t) || t.wt || 0
              const cap = VCAP[t.vt] || 5000
              return (
                <tr key={t.id}>
                  <Td className="font-mono">{t.id}<br /><small className="font-sans text-muted">{t.kind}</small></Td>
                  <Td>{hubLabel(t.fc || t.from)} → {dest(t.to)}</Td>
                  <Td>{t.veh}<br /><small className="text-muted">{t.vt} · {t.drv}</small></Td>
                  <Td><Bar p={(w / cap) * 100} label={`${fmtN(w)} of ${fmtN(cap)} kg`} /></Td>
                  <Td className="whitespace-nowrap text-[13.5px]">
                    {t.st === 'Planned' ? `ETD ${fT(t.etd)}` : `Left ${fT(t.dep)}`}<br />
                    {t.st === 'Arrived' ? `Arrived ${fT(t.arr)}` : `ETA ${fT(t.eta || t.etd + t.hrs * 36e5)}`}
                  </Td>
                  <Td>
                    <TripSt t={t} />
                    {t.st === 'Arrived' && <><br /><Badge tone={t.sealOk === false ? 'r' : 'g'}>{t.sealOk === false ? 'Seal exception' : 'Seal intact'}</Badge></>}
                    {t.st === 'Planned' && !t.handover && <><br /><Link to="/hub-operations/warehouse-handover" className="text-[13px] font-semibold text-info">Handover pending</Link></>}
                  </Td>
                  <Td className="whitespace-nowrap">
                    <div className="flex flex-wrap gap-1.5">
                      {!readOnly && t.st === 'Planned' && <><Button small onClick={() => openPlan(t)}>Plan vehicle</Button><Button small variant="primary" onClick={() => depart(t)}>Depart</Button></>}
                      {!readOnly && t.st === 'Departed' && <Button small variant="primary" onClick={() => { setArr(t); setF({ seal: '' }) }}>Arrive</Button>}
                      <LinkBtn onClick={() => setSheet(t)}>Trip sheet</LinkBtn>
                    </div>
                  </Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No {tab.toLowerCase()} trips in this scope</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">A trip departs only after the warehouse releases it and the driver accepts custody.</p>
      </Card>

      {plan && (
        <Modal title={`Plan vehicle · ${plan.id}`} onClose={() => setPlan(null)} footer={<><Button onClick={() => setPlan(null)}>Cancel</Button><Button variant="primary" onClick={savePlan}>Save</Button></>}>
          <p className="mb-3 text-[14px] text-muted">Load {fmtN(tripWt(plan) || plan.wt)} kg</p>
          <Field label="Vehicle type">
            <select className={inputCls} value={f.vt} onChange={(e) => setF({ ...f, vt: e.target.value, veh: '' })}>
              {vts.map((v) => <option key={v} value={v}>{v} · {fmtN(VCAP[v])} kg</option>)}
            </select>
          </Field>
          <Field label="Vehicle">
            <select className={inputCls} value={f.veh} onChange={(e) => setF({ ...f, veh: e.target.value })}>
              <option value="">Keep {plan.veh}</option>
              {HUB_FLEET.filter((v) => v.t === f.vt && v.st === 'Active').map((v) => <option key={v.id} value={v.id}>{v.id} · {v.base}</option>)}
            </select>
          </Field>
        </Modal>
      )}
      {arr && (
        <Modal title={`Arrive · ${arr.id}`} onClose={() => setArr(null)} footer={<><Button onClick={() => setArr(null)}>Cancel</Button><Button variant="primary" onClick={arrive}>Record arrival</Button></>}>
          <p className="mb-3 text-[14px] text-muted">Scan or type the seal number on the vehicle door. Expected seal: <b className="font-mono">{arr.seal}</b></p>
          <Field label="Seal number on arrival">
            <input className={inputCls} value={f.seal} onChange={(e) => setF({ seal: e.target.value })} placeholder={arr.seal} autoFocus />
          </Field>
        </Modal>
      )}
      {sheet && <TripSheet t={sheet} onClose={() => setSheet(null)} />}
    </>
  )
}
