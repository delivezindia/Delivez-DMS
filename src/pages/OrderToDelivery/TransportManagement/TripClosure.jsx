import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { HUBS } from '@/data/network.js'
import { dest } from '@/data/hub.js'
import { Button, Card, Empty, Grid, Kpis, PageHead, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr } from '@/utils/format.js'
import { POU, expEst, planKm, tcForm, tcGo } from './services/transport.js'
import { Frm, HT, KV, useTM } from './components/parts.jsx'
import { USE_API } from '@/config/env.js'
import { LiveTripClosure } from './components/LiveTransportOps.jsx'

// api mode: the live screen (components/LiveTransportOps.jsx); otherwise the reference sample
export default function TripClosure(props) {
  return USE_API ? <LiveTripClosure {...props} /> : <SampleTripClosure {...props} />
}

const hubN = (k) => HUBS[k]?.name ?? k

function SampleTripClosure({ readOnly }) {
  const { trips } = useTM()
  const { user } = useAuth()
  const toast = useToast()
  const [tcl, setTcl] = useState('')
  const [f, setF] = useState(null)
  const A2 = trips.filter((t) => t.st === 'Arrived')
  const open = A2.filter((t) => !t.cls).slice(-20).reverse()
  const done = A2.filter((t) => t.cls).slice(-15).reverse()
  const t = open.find((x) => x.id === tcl) || open[0]
  const c = t ? (f && f.id === t.id ? f : tcForm(t)) : null
  const set = (k) => (e) => setF({ ...c, [k]: Math.max(0, +e.target.value || 0) })
  const setP = (k) => (e) => setF({ ...c, pou: { ...c.pou, [k]: e.target.checked ? 1 : 0 } })
  const go = () => {
    const r = tcGo(t, c, user?.roleLabel ?? user?.name ?? 'Transport desk')
    if (r.err) return toast(r.err, true)
    setF(null)
    toast(`${t.id} closed · expenses sent for approval`)
  }

  let form = null
  if (t) {
    const e = expEst(t)
    const pk = Math.round(planKm(t))
    const okP = POU.every(([k]) => c.pou[k])
    const fld = (k, l) => <label className="flex flex-col gap-1 text-[13.5px] text-muted"><span>{l}</span><input type="number" min="0" className={inputCls} value={c[k]} onChange={set(k)} disabled={readOnly} /></label>
    form = (
      <Card title={`Close ${t.id}`}>
        <KV rows={[['Route', `${hubN(t.from)} → ${dest(t.to)}`], ['Vehicle and driver', `${t.veh} · ${t.vt} · ${t.drv}`], ['Arrived', fT(t.arr)], ['Planned distance', `${pk} km`]]} />
        <Frm>
          {fld('km', 'Actual distance (km)')}
          {fld('fuel', 'Fuel (₹)')}
          {fld('toll', 'Tolls (₹)')}
          {fld('oth', 'Other expenses: parking, allowance, freight (₹)')}
        </Frm>
        <p className="mt-2 text-[13.5px] text-muted">
          Distance {c.km > pk * 1.1 ? <span className="font-semibold text-accent">{Math.round((c.km / pk - 1) * 100)}% over plan, needs a reason in route deviation</span> : 'within 10% of plan'} · total cost {inr(c.fuel + c.toll + c.oth)} against estimate {inr(Math.round(e.tot))}
        </p>
        <h3 className="mb-1.5 mt-3 font-display text-[16px] font-bold">Proof of unloading</h3>
        {POU.map(([k, l]) => (
          <label key={k} className="flex items-center gap-2 py-1 text-[14.5px]">
            <input type="checkbox" className="size-5" checked={!!c.pou[k]} disabled={readOnly || (['seal', 'bags'].includes(k) && !!c.pou[k])} onChange={setP(k)} /> {l}
            {k === 'seal' && t.sealOk === false && <span className="font-semibold text-accent">(seal exception recorded)</span>}
          </label>
        ))}
        {!readOnly && <Button variant="primary" className="mt-2.5" disabled={!(okP && c.km > 0)} onClick={go}>Close trip</Button>}
      </Card>
    )
  }

  return (
    <>
      <PageHead title="Trip closure" sub="Close each arrived trip with actual distance, fuel, tolls and expenses, plus proof of unloading. Closed trips feed expense approval and vehicle costing." />
      <Kpis items={[
        { v: open.length, l: 'Arrived, to close' },
        { v: done.length, l: 'Closed' },
        { v: done.filter((x) => x.cls.km > Math.round(planKm(x)) * 1.1).length, l: 'Over planned distance', tone: 'r' },
      ]} />
      {open.length ? (
        <Grid>
          <Card title="Arrived trips">
            <HT cols={['Trip', 'Route', 'Arrived', '']}>
              {open.map((x) => (
                <tr key={x.id} className={x === t ? '[&>td]:bg-[#fff2bd]' : ''}>
                  <Td className="font-mono">{x.id}</Td>
                  <Td><small>{hubN(x.from).replace(' Gateway', '')} → {dest(x.to).replace(' Gateway', '')}</small></Td>
                  <Td>{fT(x.arr)}</Td>
                  <Td>{!readOnly && <Button small onClick={() => { setTcl(x.id); setF(null) }}>Close</Button>}</Td>
                </tr>
              ))}
            </HT>
          </Card>
          {form}
        </Grid>
      ) : <Empty>Every arrived trip is closed</Empty>}
      <Card title="Closed trips">
        {done.length ? (
          <HT cols={['Trip', 'Distance#', 'Fuel#', 'Tolls#', 'Other#', 'Total#', 'Proof of unloading', 'Closed by']}>
            {done.map((x) => {
              const k = x.cls
              return (
                <tr key={x.id}>
                  <Td className="font-mono">{x.id}</Td><Td num>{k.km} km</Td><Td num>{inr(k.fuel)}</Td><Td num>{inr(k.toll)}</Td><Td num>{inr(k.oth)}</Td>
                  <Td num><b>{inr(k.fuel + k.toll + k.oth)}</b></Td><Td><span className="text-ok">Complete</span></Td>
                  <Td>{k.by}<br /><small className="text-muted">{fT(k.t)}</small></Td>
                </tr>
              )
            })}
          </HT>
        ) : <Empty>No trips closed yet</Empty>}
      </Card>
    </>
  )
}
