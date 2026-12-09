import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { NETWORK } from '@/data/network.js'
import { bagOf, crewId, dest, gm, tripOrders } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { outSess } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { OBLOG, OBX, OB_UI, VALID_DOCS, newVehicleNo, obOk, obReady, obTrips } from './services/outbound.js'
import { OriginSelect, Pipeline, useOutbound } from './components/parts.jsx'

const FIX = { obLoad: 'Open load management', obBag: 'Seal open bags', obScan: 'Scan all bags and seals', obHov: 'Complete warehouse handover', obDrv: 'Record driver custody', obVeh: 'Replace vehicle', obEwb: 'Generate e-way bills', obVs: 'Apply vehicle seal' }

export default function DispatchReadiness({ readOnly }) {
  const { k, cityOK, orders } = useOutbound()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [drv, setDrv] = useState(null)
  const [id, setId] = useState('')
  const who = user?.roleLabel ?? 'Ops user'
  const T = obTrips(k)
  const t = T.find((x) => x.id === OB_UI.obt) ?? T.find((x) => !obOk(x)) ?? T[0]
  const head = (
    <PageHead
      title="Dispatch readiness"
      sub="Nine checks every vehicle must pass before it leaves. Fix each open item here or in its own screen."
      actions={<><OriginSelect cityOK={cityOK} k={k} />{T.length > 0 && <label className="flex flex-col gap-1 text-[13.5px] text-muted">Trip<select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-ink" value={t?.id} onChange={(e) => { OB_UI.obt = e.target.value; bump() }}>{T.map((x) => <option key={x.id} value={x.id}>{x.id} → {dest(x.to)} · {obOk(x) ? 'ready' : 'blocked'}</option>)}</select></label>}</>}
    />
  )
  if (!t) return <>{head}<Pipeline k={k} orders={orders} cur="dispatch-readiness" /><Empty>No trips loading at this hub</Empty></>
  const checks = obReady(t)
  const passed = checks.filter((c) => c[1]).length

  const fix = (f) => {
    if (f === 'obLoad') return navigate('/outbound-dispatch/load-management')
    if (f === 'obBag') return navigate('/outbound-dispatch/bag-management')
    if (f === 'obHov') return navigate('/hub-operations/warehouse-handover')
    if (f === 'obDrv') { setId(''); return setDrv(t) }
    if (f === 'obScan') {
      const x = outSess(t.id)
      const ms = t.mfs.map(gm).filter(Boolean)
      x.bags = ms.map(bagOf)
      x.seals = ms.map((m) => m.seal)
      toast(`${plural(ms.length, 'bag')} and seals scanned`)
    } else if (f === 'obVeh') {
      const old = t.veh
      t.veh = newVehicleNo(t)
      VALID_DOCS[t.veh] = 1
      OBLOG.push({ t: Date.now(), id: t.id, a: `Vehicle ${old} replaced by ${t.veh}: expired documents`, by: who })
      toast(`${t.veh} assigned; documents verified`)
    } else if (f === 'obEwb') {
      let n = 0
      tripOrders(t).filter((o) => o.val > 50000 && !o.ewb).forEach((o) => { o.ewb = `EWB ${181200450 + n}${Math.floor(Math.random() * 900 + 100)}`; n++ })
      toast(`${plural(n, 'e-way bill')} generated`)
    } else if (f === 'obVs') {
      const open = checks.slice(0, -1).find((c) => !c[1])
      if (open) return toast(`Seal the vehicle after the other checks: ${open[0]} is open`, true)
      OBX(t.id).vs = { by: who, t: Date.now() }
      toast(`Seal ${t.seal} applied`)
    }
    bump()
  }

  return (
    <>
      {head}
      <Pipeline k={k} orders={orders} cur="dispatch-readiness" />
      <Kpis items={[{ v: T.filter(obOk).length, l: 'Ready' }, { v: T.filter((x) => !obOk(x)).length, l: 'Blocked', tone: 'r' }, { v: `${passed} / 9`, l: `${t.id} checks passed`, tone: passed === 9 ? 'k' : '' }]} />
      <Card title={`${t.id} · ${FCS[t.fc].name} → ${dest(t.to)}`}>
        <p className="-mt-1.5 mb-3 text-[13.5px] text-muted">Scheduled {fT(t.etd)} · {t.veh} · {t.drv}</p>
        <ul>
          {checks.map(([l, ok, d, f]) => (
            <li key={l} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-sm">
              <span><b className={ok ? 'text-ok' : 'text-accent'}>{ok ? '✓' : '✗'}</b> <b>{l}</b><br /><small className="text-muted">{d}</small></span>
              {!ok && !readOnly && <Button small onClick={() => fix(f)}>{FIX[f]}</Button>}
            </li>
          ))}
        </ul>
        {passed === 9 && <Button className="mt-3" variant="primary" onClick={() => navigate('/outbound-dispatch/dispatch-execution')}>Go to dispatch execution</Button>}
      </Card>
      <Card title="All trips">
        <Table cols={['Trip', 'Destination', 'Checks', 'Scheduled']}>
          {T.map((x) => {
            const open = obReady(x).filter((c) => !c[1]).length
            return <tr key={x.id} className={x.id === t.id ? '[&>td]:bg-brand-soft' : ''}><Td><LinkBtn className="font-mono" onClick={() => { OB_UI.obt = x.id; bump() }}>{x.id}</LinkBtn></Td><Td>{dest(x.to)}</Td><Td>{open ? <Badge tone="r">{open} open</Badge> : <Badge tone="g">Ready</Badge>}</Td><Td className="whitespace-nowrap">{fT(x.etd)}</Td></tr>
          })}
        </Table>
      </Card>
      {drv && (
        <Modal title={`Driver custody · ${drv.id}`} onClose={() => setDrv(null)} footer={<><Button variant="primary" onClick={() => {
          const v = id.trim().toUpperCase()
          if (v !== crewId(drv)) return toast(`That ID does not match ${drv.drv}`, true)
          const x = outSess(drv.id)
          x.cu = Date.now()
          x.drv = v
          setDrv(null)
          bump()
          toast('Custody accepted')
        }}>Confirm custody</Button><Button onClick={() => setDrv(null)}>Cancel</Button></>}>
          <p className="mb-3 text-sm">{drv.drv} accepts custody of {plural(drv.mfs.length, 'bag')} by entering the crew ID shown in their Delivez Crew app.</p>
          <Field label="Crew ID"><input className={`${inputCls} font-mono`} placeholder="DRV-…" value={id} onChange={(e) => setId(e.target.value)} autoFocus /></Field>
          <p className="text-[13px] text-muted">Demo: the Crew app shows {crewId(drv)}.</p>
        </Modal>
      )}
      <p className="text-[13px] text-muted">{NETWORK.trips.length} trips on the network.</p>
    </>
  )
}
