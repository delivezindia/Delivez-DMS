import { useState } from 'react'
import { useAuth } from '@/context/AuthContext.jsx'
import { Button, Card, Empty, Field, Grid, Kpis, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, fmtN, inr } from '@/utils/format.js'
import { POU, allBagsIn, expEst, planKm, tcForm, tcGo } from './services/transport.js'
import { KV, route, useTM } from './components/parts.jsx'

export default function TripClosure({ readOnly }) {
  const { trips } = useTM()
  const { user } = useAuth()
  const toast = useToast()
  const [f, setF] = useState(null)
  const A = trips.filter((t) => t.st === 'Arrived')
  const open = A.filter((t) => !t.cls)
  const closed = A.filter((t) => t.cls)
  const over = closed.filter((t) => t.cls.km > planKm(t) * 1.1)
  const t = f && trips.find((x) => x.id === f.id)

  const sel = (x) => setF(tcForm(x))
  const go = () => {
    const r = tcGo(t, f, user?.name ?? 'Transport desk')
    if (r.err) return toast(r.err, true)
    toast(`${t.id} closed · expenses sent for approval`)
    setF(null)
  }

  let cap = null
  if (t) {
    const pk = planKm(t)
    const dv = Math.round(((+f.km - pk) / pk) * 100)
    const tot = +f.fuel + +f.toll + +f.oth
    cap = (
      <p className="text-[13.5px]">
        <span className={dv > 10 ? 'font-semibold text-accent' : 'text-muted'}>{dv > 10 ? `Distance ${dv}% over plan, needs a reason in route deviation` : 'within 10% of plan'}</span>
        <span className="text-muted"> · total cost {inr(tot)} against estimate {inr(expEst(t).tot)}</span>
      </p>
    )
  }
  const lockSeal = t && t.sealOk === true
  const lockBags = t && allBagsIn(t)

  return (
    <>
      <PageHead title="Trip closure" sub="Close each arrived trip with actual distance, fuel, tolls and expenses, plus proof of unloading. Closed trips feed expense approval and vehicle costing." />
      <Kpis items={[
        { v: open.length, l: 'Arrived, to close' },
        { v: closed.length, l: 'Closed' },
        { v: over.length, l: 'Over planned distance', tone: 'r' },
      ]} />
      <Grid>
        <Card title="Arrived trips">
          {open.length ? (
            <Table cols={['Trip', 'Route', 'Arrived', '']}>
              {open.slice(-20).reverse().map((x) => (
                <tr key={x.id} className={f?.id === x.id ? '[&>td]:bg-brand/10' : ''}>
                  <Td className="font-mono">{x.id}</Td><Td>{route(x)}</Td><Td className="whitespace-nowrap">{fT(x.arr)}</Td>
                  <Td>{!readOnly && <Button small onClick={() => sel(x)}>Close</Button>}</Td>
                </tr>
              ))}
            </Table>
          ) : <Empty>Every arrived trip is closed</Empty>}
        </Card>
        {t && (
          <Card title={`Close ${t.id}`}>
            <KV rows={[['Route', route(t)], ['Vehicle and driver', `${t.veh} · ${t.vt} · ${t.drv}`], ['Arrived', fT(t.arr)], ['Planned distance', `${fmtN(planKm(t))} km`]]} />
            <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
              {[['km', 'Actual distance (km)'], ['fuel', 'Fuel (₹)'], ['toll', 'Tolls (₹)'], ['oth', 'Other expenses: parking, allowance, freight (₹)']].map(([k, l]) => (
                <Field key={k} label={l}><input type="number" min="0" className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
              ))}
            </div>
            {cap}
            <h3 className="mb-1.5 mt-3 font-display text-lg font-bold">Proof of unloading</h3>
            {POU.map(([k, l]) => {
              const locked = (k === 'seal' && lockSeal) || (k === 'bags' && lockBags)
              return (
                <label key={k} className="flex items-center gap-2 py-0.5 text-[14.5px]">
                  <input type="checkbox" className="size-4" checked={!!f.pou[k]} disabled={locked} onChange={(e) => setF({ ...f, pou: { ...f.pou, [k]: e.target.checked } })} />
                  {l}{k === 'seal' && t.sealOk === false && <small className="text-accent">(seal exception recorded)</small>}
                </label>
              )
            })}
            <Button variant="primary" className="mt-3" disabled={!POU.every(([k]) => f.pou[k]) || !(+f.km > 0)} onClick={go}>Close trip</Button>
          </Card>
        )}
      </Grid>
      <Card title="Closed trips">
        {closed.length ? (
          <Table cols={['Trip', 'Distance#', 'Fuel#', 'Tolls#', 'Other#', 'Total#', 'Proof of unloading', 'Closed by']}>
            {closed.slice(-15).reverse().map((x) => (
              <tr key={x.id}>
                <Td className="font-mono">{x.id}</Td><Td num>{fmtN(x.cls.km)} km</Td><Td num>{inr(x.cls.fuel)}</Td><Td num>{inr(x.cls.toll)}</Td><Td num>{inr(x.cls.oth)}</Td>
                <Td num><b>{inr(x.cls.fuel + x.cls.toll + x.cls.oth)}</b></Td><Td>Complete</Td><Td>{x.cls.by}<br /><small className="text-muted">{fT(x.cls.t)}</small></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No trips closed yet</Empty>}
      </Card>
    </>
  )
}
