import { useState } from 'react'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Badge, Button, Card, Empty, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import { CC_UI, DISP, ccCsv, ccDisp, ccEsc, ccOf, ccRead, ccSet, ccSim, excursions, jobsOf } from './services/specialized.js'
import { Spark } from './components/ServicePage.jsx'

const pos = (v) => `${(Math.max(0, Math.min(12, v)) / 12) * 100}%`

export default function ColdChainMonitor({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const [rep, setRep] = useState(false)
  const [sim, setSim] = useState(5)
  const J = jobsOf('cold').slice().reverse()
  if (!J.length) return <><PageHead title="Cold chain monitor" sub="Live temperature for each cold-chain shipment." /><Empty>No cold-chain jobs yet. Create one in Specialized Services › Cold Chain.</Empty></>
  const j = J.find((x) => x.id === CC_UI.j) ?? J.find((x) => x.st === 'Active') ?? J[0]
  CC_UI.j = j.id
  const c = ccOf(j)
  const R = ccRead(j)
  const last = R.at(-1)
  const v = last[1]
  const bad = v < c.lo || v > c.hi
  const X = excursions(j)
  const by = user?.name ?? 'Operator'
  const custody = [[j.t, 'Job created', 'Dispatcher'], ...j.log.filter(([, a]) => /step|Pack|deliver|handed|Custody|Quarantine|Escalat|disposition/i.test(a)).map(([t, a]) => [t, a, 'Crew']), ...(j.st === 'Done' ? [[j.log.at(-1)[0], 'Delivered with temperature report', 'Receiver']] : [])]
  const vals = R.map((x) => x[1])

  return (
    <>
      <PageHead
        title="Cold chain monitor"
        sub="Continuous temperature against each shipment’s own range, with sensor status, humidity, excursions, custody events and quality disposition."
        actions={<>
          <label className="flex flex-col gap-1 text-[13.5px] text-muted">Shipment
            <select className="min-h-10 rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={j.id} onChange={(e) => { CC_UI.j = e.target.value; bump() }}>{J.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.cust} · {x.st}</option>)}</select>
          </label>
          <Button className="self-end" onClick={() => setRep(true)}>Monitoring report</Button>
        </>}
      />
      <Grid>
        <section className="rounded-lg bg-[#111316] p-5 text-white">
          <h2 className="font-display text-xl font-bold">Cold Chain Monitor ❄️</h2>
          <p className="text-[13px] text-[#b9b9b2]">{j.id} · {c.prod} · sensor {c.sensor} · {c.sim.length && last === c.sim.at(-1) ? 'simulated reading' : 'logger reading'}</p>
          <b className={`my-2 block font-display text-6xl font-extrabold ${bad ? 'text-[#ff6b6b]' : 'text-[#8ccdf0]'}`}>{v.toFixed(1)}°C</b>
          <p className="text-[14px]">Shipment-specific range: {c.lo}°C–{c.hi}°C</p>
          <div className="relative my-3 h-3 rounded-full bg-[#2a2d33]">
            <i className="absolute inset-y-0 rounded-full bg-[#43d18f]/50" style={{ left: pos(c.lo), width: `calc(${pos(c.hi)} - ${pos(c.lo)})` }} />
            <i className="absolute -top-1 h-5 w-1.5 rounded bg-white" style={{ left: pos(v) }} />
          </div>
          <div className="flex justify-between text-[11px] text-[#b9b9b2]">{[0, 2, 4, 6, 8, 10, 12].map((t) => <span key={t}>{t}°</span>)}</div>
          {!readOnly && (
            <label className="mt-3 flex flex-col gap-1 text-[13px] text-[#b9b9b2]">Simulate a reading: <b className="text-white">{sim} °C</b>
              <div className="flex items-center gap-2">
                <input type="range" min="0" max="12" step="0.1" value={sim} className="flex-1" onChange={(e) => setSim(+e.target.value)} />
                <Button small onClick={() => { if (ccSim(j, sim)) beep(false) }}>Record</Button>
              </div>
            </label>
          )}
          <p className={`mt-3 font-semibold ${bad ? 'text-[#ff6b6b]' : 'text-[#43d18f]'}`}>{bad ? `Outside limits by ${(v > c.hi ? v - c.hi : c.lo - v).toFixed(1)}°C` : 'Within configured temperature limits'}</p>
        </section>
        <div className="flex flex-col gap-4 [&>section]:mb-0">
          <Card title="Range for this shipment">
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-[13px] text-muted">Product<input className={inputCls} disabled={readOnly} defaultValue={c.prod} onBlur={(e) => ccSet(j, 'prod', e.target.value)} /></label>
              {[['lo', 'Lowest °C'], ['hi', 'Highest °C']].map(([k, l]) => (
                <label key={k + j.id + c[k]} className="flex flex-col gap-1 text-[13px] text-muted">{l}<input type="number" step="0.5" className={inputCls} disabled={readOnly} defaultValue={c[k]} onBlur={(e) => { if (+e.target.value === c[k]) return; const r = ccSet(j, k, e.target.value); if (r.err) toast(r.err, true) }} /></label>
              ))}
            </div>
            <p className="mt-2 text-[13.5px] text-muted">Ranges are set per product or shipment; 2–8 °C is only the default. The workflow’s temperature step checks against this range.</p>
          </Card>
          <Card title="Quality disposition">
            <select className={inputCls} disabled={readOnly} value={c.disp} onChange={(e) => ccDisp(j, e.target.value, by)}><option value="">Not decided</option>{DISP.map((x) => <option key={x}>{x}</option>)}</select>
            <p className="mt-2 text-[13.5px] text-muted">{c.disp ? `Set by ${c.dby} · ${fT(c.dt)}` : X.length ? 'Excursions recorded: a quality decision is required before release.' : 'No excursions: can be accepted.'}</p>
          </Card>
        </div>
      </Grid>
      <Card title="Temperature history">
        <Spark j={j} W={640} H={150} />
        <p className="mt-2 text-[13.5px] text-muted">{R.length} readings every 15 minutes since {fT(R[0][0])}</p>
      </Card>
      <Grid>
        <Card title="Excursions">
          {X.length ? (
            <Table cols={['Started', 'Duration#', 'Peak', 'Status']}>
              {X.map((x) => <tr key={x.i}><Td className="whitespace-nowrap">{fT(x.t)}</Td><Td num>{x.n * 15} min</Td><Td className="font-semibold text-accent">{x.mx} °C</Td><Td>{(j.esc || []).includes(x.i) ? <Badge tone="y">Escalated</Badge> : !readOnly && <Button small onClick={() => { ccEsc(j, x.i); toast('Excursion escalated to the quality team') }}>Escalate</Button>}</Td></tr>)}
            </Table>
          ) : <Empty>No excursions</Empty>}
        </Card>
        <Card title="Custody events">
          <Table cols={['Time', 'Event', 'By']}>{custody.map(([t, a, b], i) => <tr key={i}><Td className="whitespace-nowrap">{fT(t)}</Td><Td>{a}</Td><Td>{b}</Td></tr>)}</Table>
        </Card>
      </Grid>
      {rep && (
        <Modal title={`Monitoring report · ${j.id}`} onClose={() => setRep(false)} footer={<>
          <Button onClick={() => setRep(false)}>Close</Button>
          <Button onClick={() => window.print()}>Print</Button>
          <Button variant="primary" onClick={async () => { try { await navigator.clipboard.writeText(ccCsv(j)); toast('Readings copied as CSV') } catch { toast('Copy is blocked here; select the report text instead', true) } }}>Copy readings (CSV)</Button>
        </>}>
          <dl className="grid grid-cols-[130px_1fr] gap-y-1.5 text-[14.5px]">
            {[['Shipment', `${j.id} · ${j.cust} · ${c.prod}`], ['Range', `${c.lo}–${c.hi} °C`], ['Readings', `${R.length} · min ${Math.min(...vals)} °C · max ${Math.max(...vals)} °C`], ['Excursions', X.length ? X.map((x) => `${fT(x.t)} · ${x.n * 15} min · peak ${x.mx} °C`).join('; ') : 'None'], ['Disposition', c.disp || 'Not decided'], ['Sensor', `${c.sensor} · ${c.pack}`]].map(([k, x]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{x}</dd></div>)}
          </dl>
          <p className="mt-3 text-[13px] text-muted">Copy the full reading log as CSV to paste into a spreadsheet, or print this report.</p>
        </Modal>
      )}
    </>
  )
}
