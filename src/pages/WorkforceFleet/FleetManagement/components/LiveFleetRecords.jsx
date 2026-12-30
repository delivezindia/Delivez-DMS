// Fleet management on live data (api mode), Group C: accident management, insurance (claims and policies), fuel
// management and tyre management, on the vehicles of the fleet master. Same screens and wording as the reference.
// Rules live on the server (Backend src/dms/services/fleetRecords.js): claim steps, renewal in the last 30 days,
// km per litre against the vehicle type's benchmark, tread from km run against the class's rated tyre life.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { fleetApi } from '@/services/dmsApi.js'
import { useLive, useStep, Waiting } from '@/pages/OrderToDelivery/TransportManagement/components/LiveTransport.jsx'
import { Badge, Button, Card, Field, Kpis, Modal, PageHead, Table, Td, inputCls } from '@/components/ui'
import { fD, fT, fmtN, inr } from '@/utils/format.js'
import { FLEET_UI, daysTo } from '../services/fleet.js'
import { ClassTabs, KV } from './parts.jsx'

const ms = (s) => (s ? new Date(s).getTime() : 0)
const NA = '—'

function useRecords() {
  const live = useLive(fleetApi.records)
  const all = live.d?.vehicles ?? []
  const V = FLEET_UI.cls ? all.filter((v) => v.cls === FLEET_UI.cls) : all
  return { ...live, all, V }
}
const wait = (L, title, sub) => (!L.d ? <Waiting title={title} sub={sub} err={L.err} load={L.load} /> : null)
// a vehicle with no insurance date counts as expired
const insDays = (v) => (v.insTill ? daysTo(v.insTill) : -1)

/* ---------- Accident management ---------- */
export function LiveAccidentManagement({ readOnly }) {
  const L = useRecords()
  const { busy, go } = useStep(L.load)
  const [f, setF] = useState({ v: '', loc: 'Silk Board junction', desc: 'Side swipe by bus while turning', est: 12000 })
  const w = wait(L, 'Accident management', 'Accident records with evidence, injuries, third parties and the insurance claim.')
  if (w) return w
  const { V } = L
  const regs = new Set(L.all.map((v) => v.regNo))
  const A = L.d.accidents.filter((a) => regs.has(a.regNo))
  const vSel = V.some((x) => x.regNo === f.v) ? f.v : V[0]?.regNo ?? ''
  const rec = async () => {
    const r = await go(() => fleetApi.accident({ regNo: vSel, location: f.loc, description: f.desc, estimate: f.est === '' ? '' : Number(f.est) }), (x) => x?.msg || '')
    if (r) setF({ ...f, v: vSel })
  }
  return (
    <>
      <PageHead title="Accident management" sub="Accident records with evidence, injuries, third parties and the insurance claim." />
      <Kpis items={[{ v: A.length, l: 'Accidents' }, { v: A.filter((a) => !['Settled', 'Rejected'].includes(a.st)).length, l: 'Claims in progress' }, { v: inr(A.reduce((s, a) => s + a.est, 0)), l: 'Damage estimated' }]} />
      {A.map((a) => (
        <Card key={a.id} title={`${a.id} · ${a.regNo} · ${fD(ms(a.at))}`}>
          <KV rows={[['Where', a.loc], ['What happened', a.desc], ['Injuries', a.inj], ['Third party', a.tp], ['Police', a.fir || 'Not reported'], ['Evidence', `${a.photos} photos · dashcam clip · driver statement`], ['Damage estimate', inr(a.est)], ['Claim', <span key="c"><span className="font-mono">{a.claim}</span> · {a.st} · <Link to="/fleet-management/insurance-claims" className="font-semibold text-info">Insurance</Link></span>]]} />
        </Card>
      ))}
      {!readOnly && (
        <Card title="Record an accident">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-[13px] text-muted">Vehicle<select className={inputCls} value={vSel} onChange={(e) => setF({ ...f, v: e.target.value })}>{V.slice(0, 80).map((x) => <option key={x.regNo} value={x.regNo}>{x.regNo}</option>)}</select></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Where<input className={inputCls} value={f.loc} onChange={(e) => setF({ ...f, loc: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">What happened<input className={inputCls} value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">Damage estimate (₹)<input type="number" min="0" className={inputCls} value={f.est} onChange={(e) => setF({ ...f, est: e.target.value })} /></label>
          </div>
          <Button variant="primary" className="mt-3" disabled={busy} onClick={rec}>Record and file claim</Button>
        </Card>
      )}
    </>
  )
}

/* ---------- Insurance ---------- */
export function LiveInsuranceClaims({ readOnly }) {
  const L = useRecords()
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Insurance management', 'Policy coverage and renewal for every vehicle, and the claims raised from accidents.')
  if (w) return w
  const { V, d } = L
  const CS = d.claimSteps
  const regs = new Set(L.all.map((v) => v.regNo))
  const A = d.accidents.filter((a) => regs.has(a.regNo))
  const P = V.slice().sort((a, b) => insDays(a) - insDays(b)).slice(0, 60)
  return (
    <>
      <PageHead title="Insurance management" sub="Policy coverage and renewal for every vehicle, and the claims raised from accidents." />
      <ClassTabs />
      <Kpis items={[{ v: V.filter((f) => insDays(f) < 0).length, l: 'Expired', tone: 'r' }, { v: V.filter((f) => insDays(f) >= 0 && insDays(f) < d.renewDays).length, l: 'Renew in 30 days' }, { v: inr(V.reduce((a, f) => a + (f.policy.premium || 0), 0)), l: 'Annual premium' }, { v: A.filter((a) => a.st !== 'Settled').length, l: 'Open claims' }]} />
      <Card title="Claims">
          <Table empty cols={['Claim', 'Accident', 'Vehicle', 'Estimate#', 'Status', '']}>
            {A.map((a) => {
              const nx = CS[CS.indexOf(a.st) + 1]
              return <tr key={a.claim}><Td className="font-mono">{a.claim}</Td><Td className="font-mono">{a.id}</Td><Td className="font-mono text-[13px]">{a.regNo}</Td><Td num>{inr(a.est)}</Td><Td><Badge tone={a.st === 'Settled' ? 'g' : 'y'}>{a.st}</Badge></Td><Td>{nx && !readOnly && <Button small disabled={busy} onClick={() => go(() => fleetApi.claimNext(a.claim, a.st))}>{nx}</Button>}</Td></tr>
            })}
          </Table>
      </Card>
      <Card title="Policies">
        <Table cols={['Vehicle', 'Insurer', 'Policy', 'Cover', 'IDV#', 'Premium#', 'Expires', '']} empty>
          {P.map((f) => {
            const p = f.policy
            const dd = insDays(f)
            return (
              <tr key={f.regNo} className={dd < 0 ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td className="font-mono text-[13px]">{f.regNo}<br /><small className="font-sans text-muted">{f.type}</small></Td><Td>{p.insurer || NA}</Td><Td className="font-mono"><small>{p.no || NA}</small></Td><Td>{p.cover || NA}</Td><Td num>{p.idv ? inr(p.idv) : NA}</Td><Td num>{p.premium == null ? NA : inr(p.premium)}</Td>
                <Td className={dd < 0 ? 'font-semibold text-accent' : dd < 30 ? 'font-semibold text-[#b06000]' : ''}>{f.insTill ? <>{fD(f.insTill)}{dd < 0 ? ' · expired' : dd < 30 ? ` · ${dd} d` : ''}</> : NA}</Td>
                <Td>{dd < d.renewDays && !readOnly && <Button small disabled={busy} onClick={() => go(() => fleetApi.renewInsurance(f.regNo), (r) => `Renewed till ${fD(r.till)}`)}>Renew</Button>}</Td>
              </tr>
            )
          })}
        </Table>
      </Card>
    </>
  )
}

/* ---------- Fuel management (artifact fl-fuel) ---------- */
function FuelModal({ V, onClose, onDone }) {
  const F = V.filter((v) => !v.ev)
  const [f, setF] = useState({ v: F[0]?.regNo ?? '', l: '', amt: '', odo: F[0]?.odo ?? '', pump: '', card: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = (reg) => setF({ ...f, v: reg, odo: F.find((x) => x.regNo === reg)?.odo ?? '' })
  const save = async () => {
    if (busy) return
    if (!f.v) return setErr('Choose the vehicle')
    setBusy(true)
    setErr('')
    try {
      const r = await fleetApi.addFuel({ regNo: f.v, litres: f.l === '' ? '' : Number(f.l), amount: f.amt === '' ? '' : Number(f.amt), odometerKm: f.odo === '' ? '' : Number(f.odo), pump: f.pump, cardNo: f.card })
      onDone(r)
    } catch (e) {
      setErr(e.message || 'Could not save')
    } finally {
      setBusy(false)
    }
  }
  const inp = (k, label, extra = {}) => <Field label={label}><input className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} /></Field>
  return (
    <Modal title="Add fuel entry" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>Add fuel entry</Button></>}>
      <Field label="Vehicle"><select className={inputCls} value={f.v} onChange={(e) => pick(e.target.value)}>{F.map((v) => <option key={v.regNo} value={v.regNo}>{v.regNo}</option>)}</select></Field>
      {inp('l', 'Litres', { inputMode: 'decimal' })}
      {inp('amt', 'Amount', { inputMode: 'decimal' })}
      {inp('odo', 'Odometer', { inputMode: 'numeric' })}
      {inp('pump', 'Pump')}
      {inp('card', 'Card', { inputMode: 'numeric', autoComplete: 'off' })}
      {err && <p role="alert" className="mt-2 font-semibold text-accent">{err}</p>}
    </Modal>
  )
}
export function LiveFuelManagement({ readOnly }) {
  const L = useRecords()
  const { toast } = useStep(L.load)
  const [dlg, setDlg] = useState(false)
  const w = wait(L, 'Fuel management', 'Fuel and CNG transactions from fuel cards, consumption per vehicle against benchmark, and anomalies.')
  if (w) return w
  const { V } = L
  const vBy = new Map(V.map((v) => [v.regNo, v]))
  const T = L.d.fuel.filter((x) => vBy.has(x.regNo)).slice().sort((a, b) => ms(b.at) - ms(a.at))
  const by = {}
  T.forEach((x) => (by[x.regNo] ??= []).push(x))
  const bench = (reg) => vBy.get(reg)?.kmpl || 10
  // the first fill of a vehicle has no km since a last fill: it starts the count
  const bad = (x) => x.km > 0 && x.km / x.l < bench(x.regNo) * 0.8
  return (
    <>
      <PageHead title="Fuel management" sub="Fuel and CNG transactions from fuel cards, consumption per vehicle against benchmark, and anomalies." actions={!readOnly && <Button onClick={() => setDlg(true)}>Add fuel entry</Button>} />
      <Kpis items={[{ v: inr(T.reduce((a, x) => a + x.amt, 0)), l: 'Fuel spend' }, { v: `${fmtN(T.reduce((a, x) => a + x.l, 0))} L`, l: 'Litres' }, { v: T.filter(bad).length, l: 'Anomalies', tone: 'r' }]} />
      <Card title="Consumption">
        <Table empty cols={['Vehicle', 'Fills#', 'Km#', 'Litres#', 'Km per litre', 'Benchmark', 'Status']}>
          {Object.entries(by).map(([v, Lx]) => {
            const f = vBy.get(v)
            const run = Lx.filter((x) => x.km > 0)
            const km = run.reduce((a, x) => a + x.km, 0)
            const l = run.reduce((a, x) => a + x.l, 0)
            const e = l ? km / l : null
            const b = bench(v)
            const low = e != null && e < b * 0.8
            return <tr key={v} className={low ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="font-mono text-[13.5px]">{v}<br /><small className="font-sans text-muted">{f?.type}</small></Td><Td num>{Lx.length}</Td><Td num>{fmtN(km)}</Td><Td num>{Lx.reduce((a, x) => a + x.l, 0).toFixed(0)}</Td><Td>{e == null ? NA : e.toFixed(1)}</Td><Td>{b}</Td><Td>{e == null ? NA : <Badge tone={low ? 'r' : 'g'}>{low ? 'Below benchmark · check' : 'Normal'}</Badge>}</Td></tr>
          })}
        </Table>
      </Card>
      <Card title="Transactions">
        <Table empty cols={['Ref', 'Date', 'Vehicle', 'Pump', 'Card', 'Odometer km since last#', 'Litres#', 'Amount#', 'Km/l']}>
          {T.slice(0, 30).map((x) => <tr key={x.id} className={bad(x) ? '[&>td]:bg-[#fde8ea]' : ''}><Td className="font-mono">{x.id}</Td><Td>{fT(ms(x.at))}</Td><Td className="font-mono text-[13px]">{x.regNo}</Td><Td>{x.pump || NA}</Td><Td className="font-mono">{x.card || NA}</Td><Td num>{x.km}</Td><Td num>{x.l}</Td><Td num>{inr(x.amt)}</Td><Td>{x.km > 0 ? (x.km / x.l).toFixed(1) : NA}</Td></tr>)}
        </Table>
      </Card>
      {dlg && <FuelModal V={V} onClose={() => setDlg(false)} onDone={(r) => { setDlg(false); toast(r?.msg || ''); L.load() }} />}
    </>
  )
}

/* ---------- Tyre management ---------- */
export function LiveTyreManagement({ readOnly }) {
  const L = useRecords()
  const { busy, go } = useStep(L.load)
  const w = wait(L, 'Tyre management', 'Every tyre by position with distance run, tread depth and replacement due.')
  if (w) return w
  const Lv = L.V.filter((f) => f.cls !== '2W' || FLEET_UI.cls === '2W')
  const all = Lv.flatMap((x) => x.tyres)
  const show = Lv.filter((x) => x.tyres.some((y) => y.due || y.tread < 4)).slice(0, 15)
  return (
    <>
      <PageHead title="Tyre management" sub="Every tyre by position with distance run, tread depth and replacement due." />
      <ClassTabs />
      <Kpis items={[{ v: all.length, l: 'Tyres tracked' }, { v: all.filter((y) => y.due).length, l: 'Replace now', tone: 'r' }, { v: all.filter((y) => !y.due && y.tread < 4).length, l: 'Below 4 mm' }]} />
      {show.map((f) => (
        <Card key={f.regNo} title={`${f.regNo} · ${f.type} · ${fmtN(f.odo)} km`}>
          <Table cols={['Position', 'Tyre ID', 'Run#', 'Tread', 'Status', '']}>
            {f.tyres.map((y) => (
              <tr key={y.i} className={y.due ? '[&>td]:bg-[#fde8ea]' : ''}>
                <Td>{y.pos}</Td><Td className="font-mono">{y.id || NA}</Td><Td num>{fmtN(y.used)} km</Td><Td>{y.tread} mm</Td>
                <Td><Badge tone={y.due ? 'r' : y.tread < 4 ? 'y' : 'g'}>{y.due ? 'Replace' : y.tread < 4 ? 'Watch' : 'Good'}</Badge></Td>
                <Td>{!readOnly && (y.due || y.tread < 4) && <Button small disabled={busy} onClick={() => go(() => fleetApi.replaceTyre(f.regNo, y.i), (r) => r?.msg || 'Tyre replaced')}>Replace</Button>}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      ))}
      <p className="text-[13.5px] text-muted">Showing vehicles with tyres to replace or watch. Replace at 2.5 mm tread or at rated life.</p>
    </>
  )
}
