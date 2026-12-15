import { useState } from 'react'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { beep } from '@/pages/OrderToDelivery/HubOperations/components/parts.jsx'
import { Badge, Button, Card, Empty, Grid, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT } from '@/utils/format.js'
import CommitInput from './components/CommitInput.jsx'
import { DISP, SJ, UI, ccCsv, ccDisp, ccEsc, ccExc, ccOf, ccRead, ccSet, ccSim, h01, now } from './services/specialized.js'

const pos = (p) => Math.max(0, Math.min(100, (p / 12) * 100))
const fld = 'flex flex-col gap-1 text-[13.5px] text-muted'

// Temperature history chart (artifact ccChart): the last 96 readings, logger and simulated, against the shipment's range.
function Chart({ j }) {
  const c = ccOf(j)
  const T = ccRead(j).slice(-96)
  const W = 640
  const H = 150
  const y = (v) => H - 8 - (Math.max(0, Math.min(12, v)) / 12) * (H - 16)
  const x = (i) => (i / Math.max(1, T.length - 1)) * W
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Temperature history">
      <rect x="0" y={y(c.hi)} width={W} height={y(c.lo) - y(c.hi)} fill="rgba(67,209,143,.18)" />
      <polyline fill="none" stroke="#8ccdf0" strokeWidth="2" points={T.map(([, v], i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />
      {T.map(([, v], i) => (v > c.hi || v < c.lo ? <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="#ff6b6b" /> : null))}
      <text x="4" y={y(c.hi) - 4} fontSize="11" fill="#b9b9b2">{c.hi} °C</text>
      <text x="4" y={y(c.lo) + 12} fontSize="11" fill="#b9b9b2">{c.lo} °C</text>
    </svg>
  )
}

const Commit = ({ v, onCommit, ...rest }) => <CommitInput v={v} className={inputCls} onCommit={(x, el) => x !== String(v) && onCommit(x, el)} {...rest} />

export default function ColdChainMonitor({ readOnly }) {
  const { user } = useAuth()
  const toast = useToast()
  const [rep, setRep] = useState(false)
  const J = SJ.filter((x) => x.svc === 'cold')
  if (!J.length) return <><PageHead title="Cold chain monitor" sub="Live temperature for each cold-chain shipment." /><Empty>No cold-chain jobs yet. Create one in Specialized Services › Cold Chain.</Empty></>
  const j = J.find((x) => x.id === UI.ccj) ?? J.filter((x) => x.st === 'Active').at(-1) ?? J.at(-1)
  UI.ccj = j.id
  const c = ccOf(j)
  const T = ccRead(j)
  const cur = T.at(-1)
  const v = cur[1]
  const ok = v >= c.lo && v <= c.hi
  const X = ccExc(j)
  const last = Math.round((now() - cur[0]) / 6e4)
  const conn = last <= 20 ? 'Connected' : last <= 60 ? 'Weak signal' : 'Offline'
  const hum = c.hum ? Math.round(55 + h01(j.id + Math.floor(now() / 9e5)) * 15) : null
  const by = user?.name ?? 'Operator'
  const custody = [[j.t, 'Job created', 'Dispatcher'], ...j.log.filter(([, a]) => /step|Pack|deliver|handed|Custody|Quarantine|Escalat/i.test(a)).map(([t, a]) => [t, a, 'Crew']), ...(j.st === 'Done' ? [[j.log.at(-1)[0], 'Delivered with temperature report', 'Receiver']] : [])]
  const vals = T.map((x) => x[1])
  const record = (x) => { if (ccSim(j, x)) beep(false) }
  // A refused range is corrected in place (artifact: lowest = highest − 1 or highest = lowest + 1).
  const setCfg = (k, x, el) => { const r = ccSet(j, k, x); if (r.err) toast(r.err, true); el.value = ccOf(j)[k] }
  const tile = (l, x, cls = '') => <div className="rounded-lg bg-white/5 p-2.5"><small className="block text-[12px] text-[#b9b9b2]">{l}</small><b className={cls}>{x}</b></div>

  return (
    <>
      <PageHead
        title="Cold chain monitor"
        sub="Continuous temperature against each shipment’s own range, with sensor status, humidity, excursions, custody events and quality disposition."
        actions={<>
          <select aria-label="Shipment" className="min-h-10 w-auto rounded-lg border-[1.5px] border-line bg-white px-2.5 text-[15px] text-ink" value={j.id} onChange={(e) => { UI.ccj = e.target.value; bump() }}>{J.slice().reverse().map((x) => <option key={x.id} value={x.id}>{x.id} · {x.cust} · {x.st}</option>)}</select>
          <Button onClick={() => setRep(true)}>Monitoring report</Button>
        </>}
      />
      <Grid>
        <section className="rounded-lg bg-[#111316] p-5 text-white">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-xl font-bold">Cold Chain Monitor</h2><span aria-hidden="true">❄️</span></div>
          <div>
            <small className="block text-[13px] text-[#b9b9b2]">Shipment {j.id} · {c.prod} · sensor {c.sim.length && c.sim.at(-1)[0] === cur[0] ? 'simulated reading' : 'logger reading'}</small>
            <b className={`my-2 block font-display text-6xl font-extrabold ${ok ? 'text-[#8ccdf0]' : 'text-[#ff6b6b]'}`}>{v.toFixed(1)}°C</b>
            <small className="block text-[14px]">Shipment-specific range: {c.lo}°C–{c.hi}°C</small>
            <div className="relative my-3 h-3 rounded-full bg-[#2a2d33]">
              <span className="absolute inset-y-0 rounded-full bg-[#43d18f]/50" style={{ left: `${pos(c.lo)}%`, width: `${pos(c.hi) - pos(c.lo)}%` }} />
              <i className="absolute -top-1 h-5 w-1.5 rounded bg-white" style={{ left: `${pos(v)}%` }} />
            </div>
            <div className="flex justify-between text-[11px] text-[#b9b9b2]">{[0, 2, 4, 6, 8, 10, 12].map((n) => <em key={n} className="not-italic">{n}°</em>)}</div>
            {!readOnly && <label className="mt-3 flex flex-col gap-1 text-[13px] text-[#b9b9b2]"><span>Simulate a reading</span><CommitInput v={v.toFixed(1)} key={T.length} type="range" min="0" max="12" step="0.1" className="w-full" onCommit={(x) => record(+x)} /></label>}
            <p className={`mt-3 font-semibold ${ok ? 'text-[#43d18f]' : 'text-[#ff6b6b]'}`}>{ok ? 'Within configured temperature limits' : `Outside limits by ${(v < c.lo ? c.lo - v : v - c.hi).toFixed(1)}°C`}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {tile('Sensor ID', c.sensor, 'font-mono')}
            {tile('Container', c.pack)}
            {tile('Battery', `${c.bat}%`)}
            {tile('Last reading', `${last < 1 ? 'Just now' : `${last} min ago`} · ${conn}`)}
            {hum !== null && tile('Humidity', `${hum}% RH`)}
            {tile('Excursions', X.length, X.length ? 'text-[#ff6b6b]' : '')}
          </div>
        </section>
        <div className="flex flex-col gap-4 [&>section]:mb-0">
          <Card title="Range for this shipment">
            <div className="grid gap-2 sm:grid-cols-3">
              <label className={fld}><span>Product</span><Commit v={c.prod} disabled={readOnly} onCommit={(x, el) => setCfg('prod', x, el)} /></label>
              <label className={fld}><span>Lowest °C</span><Commit v={c.lo} type="number" step="0.5" disabled={readOnly} onCommit={(x, el) => setCfg('lo', x, el)} /></label>
              <label className={fld}><span>Highest °C</span><Commit v={c.hi} type="number" step="0.5" disabled={readOnly} onCommit={(x, el) => setCfg('hi', x, el)} /></label>
            </div>
            <p className="mt-2 text-[13.5px] text-muted">Ranges are set per product or shipment; 2–8 °C is only the default.</p>
          </Card>
          <Card title="Quality disposition">
            <label className={fld}><span>Disposition</span>
              <select className={inputCls} disabled={readOnly} value={c.disp} onChange={(e) => ccDisp(j, e.target.value, by)}><option value="">Not decided</option>{DISP.map((x) => <option key={x}>{x}</option>)}</select>
            </label>
            <p className="mt-2 text-[13.5px] text-muted">{c.disp ? `Set by ${c.dby || ''} · ${c.dt ? fT(c.dt) : ''}` : X.length ? 'Excursions recorded: a quality decision is required before release.' : 'No excursions: can be accepted.'}</p>
          </Card>
        </div>
      </Grid>
      <Card title="Temperature history">
        <p className="-mt-1.5 mb-2.5 text-[13.5px] text-muted">{T.length} readings every 15 minutes since {fT(T[0][0])}</p>
        <div className="rounded-lg bg-[#111316] p-2.5"><Chart j={j} /></div>
      </Card>
      <Grid>
        <Card title="Excursions">
          {X.length ? (
            <Table cols={['Started', 'Duration#', 'Peak', 'Status']}>
              {X.map((x) => <tr key={x.s}><Td>{fT(x.s)}</Td><Td num>{x.n * 15} min</Td><Td className="text-accent">{x.mx.toFixed(1)}°C</Td><Td>{(j.esc || []).includes(x.s) ? <Badge tone="y">Escalated</Badge> : !readOnly && <Button small onClick={() => { ccEsc(j, x.s); toast('Excursion escalated to the quality team') }}>Escalate</Button>}</Td></tr>)}
            </Table>
          ) : <Empty>No excursions</Empty>}
        </Card>
        <Card title="Custody events">
          <Table cols={['Time', 'Event', 'By']} empty>{custody.map(([t, a, b], i) => <tr key={i}><Td>{fT(t)}</Td><Td>{a}</Td><Td>{b}</Td></tr>)}</Table>
        </Card>
      </Grid>
      {rep && (
        <Modal title={`Monitoring report · ${j.id}`} onClose={() => setRep(false)} footer={<>
          <Button onClick={() => setRep(false)}>Close</Button>
          <Button small onClick={() => window.print()}>Print</Button>
          <Button variant="primary" onClick={async () => { try { await navigator.clipboard.writeText(ccCsv(j)); toast('Readings copied as CSV') } catch { toast('Copy is blocked here; select the report text instead', true) } }}>Copy readings (CSV)</Button>
        </>}>
          <dl className="grid grid-cols-[130px_1fr] gap-y-1.5 text-[14.5px]">
            {[['Shipment', `${j.id} · ${j.cust} · ${c.prod}`], ['Range', `${c.lo}–${c.hi} °C`], ['Readings', `${T.length} · min ${Math.min(...vals).toFixed(1)} °C · max ${Math.max(...vals).toFixed(1)} °C`], ['Excursions', X.length ? X.map((x, i) => <span key={i} className="block">{fT(x.s)} · {x.n * 15} min · peak {x.mx.toFixed(1)} °C</span>) : 'None'], ['Disposition', c.disp || 'Not decided'], ['Sensor', `${c.sensor} · ${c.pack}`]].map(([k, x]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{x}</dd></div>)}
          </dl>
          <p className="mt-3 text-[13.5px] text-muted">Copy the full reading log as CSV to paste into a spreadsheet, or print this report.</p>
        </Modal>
      )}
    </>
  )
}
