import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext.jsx'
import { FULFILMENT_CENTRES as FCS } from '@/config/scope.js'
import { bagOf, crewId, dest, gm, tripOrders } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { Badge, Button, Card, Empty, Field, Grid, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, plural } from '@/utils/format.js'
import { outSess } from '@/pages/OrderToDelivery/HubOperations/services/hubOps.js'
import { Sub } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { OBLOG, OBX, OB_UI, VALID_DOCS, nextEwb, obOk, obReady, obTrips, vehNo } from './services/outbound.js'
import { Err, OriginSelect, Pipeline, Sel, useOutbound } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveDispatchReadiness } from './components/LiveOutbound.jsx'

const FIX = { obScan: 'Scan all bags and seals', obHov: 'Complete warehouse handover', obDrv: 'Record driver custody', obVeh: 'Replace vehicle', obEwb: 'Generate e-way bills', obVs: 'Apply vehicle seal', obBag: 'Seal open bags', obLoad: 'Open load management' }

function SampleDispatchReadiness({ readOnly }) {
  const { k, cityOK } = useOutbound()
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [drv, setDrv] = useState(null)
  const [id, setId] = useState('')
  const [err, setErr] = useState('')
  const who = user?.roleLabel ?? 'Ops user'
  const T = obTrips(k).sort((a, b) => a.etd - b.etd)
  const t = T.find((x) => x.id === OB_UI.obt) ?? T.find((x) => !obOk(x)) ?? T[0]
  const head = (
    <>
      <PageHead
        title="Dispatch readiness"
        sub="Nine checks every vehicle must pass before it leaves. Fix each open item here or in its own screen."
        actions={<><OriginSelect cityOK={cityOK} k={k} />{T.length > 0 && <Sel label="Trip" value={t.id} onChange={(v) => { OB_UI.obt = v; bump() }} options={T.map((x) => [x.id, `${x.id} → ${dest(x.to)} · ${obOk(x) ? 'ready' : 'blocked'}`])} />}</>}
      />
      <Pipeline k={k} cur="dispatch-readiness" />
    </>
  )
  if (!t) return <>{head}<Empty>No trips loading at this hub</Empty></>
  OB_UI.obt = t.id
  const C = obReady(t)

  const fix = (f) => {
    if (f === 'obLoad') return navigate('/outbound-dispatch/load-management')
    if (f === 'obBag') return navigate('/outbound-dispatch/bag-management')
    if (f === 'obHov') return navigate(`/hub-operations/warehouse-handover?trip=${t.id}`)
    if (f === 'obDrv') { setId(''); setErr(''); return setDrv(t) }
    if (f === 'obScan') {
      const x = outSess(t.id)
      const ms = t.mfs.map(gm)
      x.bags = ms.map(bagOf)
      x.seals = ms.map((m) => m.seal)
      toast(`${plural(ms.length, 'bag')} and seals scanned`)
    } else if (f === 'obVeh') {
      const old = t.veh
      t.veh = vehNo(t.from)
      VALID_DOCS[t.veh] = 1
      OBLOG.push({ t: Date.now(), id: t.id, a: `Vehicle ${old} replaced by ${t.veh}: expired documents`, by: who })
      toast(`${t.veh} assigned; documents verified`)
    } else if (f === 'obEwb') {
      let n = 0
      tripOrders(t).filter((o) => o.val > 50000 && !o.ewb).forEach((o) => { o.ewb = nextEwb(); n++ })
      toast(`${plural(n, 'e-way bill')} generated`)
    } else if (f === 'obVs') {
      const open = C.slice(0, -1).filter((c) => !c[1])
      if (open.length) return toast(`Seal the vehicle after the other checks: ${open[0][0]} is open`, true)
      OBX(t.id).vs = { by: who, t: Date.now() }
      toast(`Seal ${t.seal} applied`)
    }
    bump()
  }
  const custody = () => {
    const v = id.trim().toUpperCase()
    if (v !== crewId(drv)) return setErr(`That ID does not match ${drv.drv}`)
    const x = outSess(drv.id)
    x.cu = 1
    x.drv = v
    setDrv(null)
    bump()
    toast('Custody accepted')
  }

  return (
    <>
      {head}
      <Kpis items={[{ v: T.filter(obOk).length, l: 'Ready' }, { v: T.filter((x) => !obOk(x)).length, l: 'Blocked', tone: 'r' }, { v: `${C.filter((c) => c[1]).length} / ${C.length}`, l: `${t.id} checks passed` }]} />
      <Grid cols="g21">
        <Card title={`${t.id} · ${FCS[t.fc].name} → ${dest(t.to)}`}>
          <Sub>Scheduled {fT(t.etd)} · {t.veh} · {t.drv}</Sub>
          <ul className="grid list-none gap-1">
            {C.map(([n, ok, d, a]) => (
              <li key={n} className={ok ? 'text-ok' : ''}>
                <b>{ok ? '✓' : '✗'} {n}</b> <small>{d}</small>
                {!ok && !readOnly && <> <Button small onClick={() => fix(a)}>{FIX[a]}</Button></>}
              </li>
            ))}
          </ul>
          {obOk(t) && <div className="mt-3 flex flex-wrap gap-2"><Button variant="primary" onClick={() => navigate('/outbound-dispatch/dispatch-execution')}>Go to dispatch execution</Button></div>}
        </Card>
        <Card title="All trips">
          <Table cols={['Trip', 'Destination', 'Checks', 'Scheduled']}>
            {T.map((x) => (
              <tr key={x.id} className={x.id === t.id ? '[&>td]:bg-[#fff2bd]' : ''}>
                <Td><LinkBtn className="font-mono" onClick={() => { OB_UI.obt = x.id; bump() }}>{x.id}</LinkBtn></Td><Td>{dest(x.to)}</Td>
                <Td>{obOk(x) ? <Badge tone="g">Ready</Badge> : <Badge tone="r">{obReady(x).filter((c) => !c[1]).length} open</Badge>}</Td><Td>{fT(x.etd)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      </Grid>
      {drv && (
        <Modal title={`Driver custody · ${drv.id}`} onClose={() => setDrv(null)} footer={<><Button variant="primary" onClick={custody}>Confirm custody</Button><Button onClick={() => setDrv(null)}>Cancel</Button></>}>
          <p className="mb-3">{drv.drv} accepts custody of {plural(drv.mfs.length, 'bag')} by entering the crew ID shown in their Delivez Crew app.</p>
          <Field label="Crew ID"><input className={inputCls} placeholder="DRV-…" value={id} onChange={(e) => setId(e.target.value)} autoFocus /></Field>
          <Err>{err}</Err>
        </Modal>
      )}
    </>
  )
}

export default function DispatchReadiness(props) {
  return USE_API ? <LiveDispatchReadiness {...props} /> : <SampleDispatchReadiness {...props} />
}
