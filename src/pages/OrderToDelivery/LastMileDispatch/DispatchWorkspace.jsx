import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RIDERS } from '@/data/network.js'
import { FLEET } from '@/data/fleet.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { oxy } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Field, Kpis, LinkBtn, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { DOVR, DSP, OVRR, RSK, profName, rAct, SKN, SUP_CODE, apprWhy, cands, crewLoc, crewSt, dapNew, dispatchTo, dwQ, needSk, profFor, rLoad, rVeh, shiftOfR, stnVans, supervisors, urg, vUsed, vanUser, weights } from './services/dispatch.js'
import { Bar, StationSel, ago, useDsp } from './components/parts.jsx'

const S = 17 // px per km on the map
const P = (xy) => [150 + xy[0] * S, 150 + xy[1] * S]

export default function DispatchWorkspace({ readOnly }) {
  const { orders, stations, k } = useDsp()
  const { user } = useAuth()
  const toast = useToast()
  const [ovr, setOvr] = useState(null)
  const [f, setF] = useState({})
  const [err, setErr] = useState('')
  if (!k) return <><PageHead title="Dispatch workspace" /><Empty>No delivery stations in this scope</Empty></>

  const Q = dwQ(orders, k)
  const un = Q.filter((o) => !o.dapp)
  DSP.sel = DSP.sel.filter((id) => un.some((o) => o.id === id))
  const os = DSP.sel.map(fo)
  const add = +os.reduce((a, o) => a + o.wt, 0).toFixed(1)
  const prof = profFor(os)
  const w = weights(prof)
  const C = os.length ? cands(os, k, w) : []
  const best = C[0] && !C[0].hard.length ? C[0] : null
  const need = apprWhy(os)
  const R = RIDERS[k]
  const chosen = DSP.r && R.includes(DSP.r) ? DSP.r : best?.r
  const set = (p) => { Object.assign(DSP, p); bump() }
  const toggle = (id, on) => set({ sel: on ? [...DSP.sel, id] : DSP.sel.filter((x) => x !== id) })

  const send = (c, mode, extra = {}) => {
    if (c.hard.length) return toast(`Blocked: ${c.hard[0]}`, true) || false
    if (need.length) {
      const id = dapNew(os, c.r, mode === 'Override' ? 'Dispatch override' : 'Dispatch workspace', user?.name ?? 'Dispatcher', { v: c.v })
      toast(`${id} sent for approval`)
    } else {
      const drs = dispatchTo(os, c.r, mode, user?.name ?? 'Dispatcher', { score: c.score, v: c.v, ...extra })
      toast(mode === 'Override' ? `Override recorded · dispatched to ${c.r} on ${drs}` : `${plural(os.length, 'shipment')} dispatched to ${c.r} on ${drs}`)
    }
    set({ sel: [], r: '' })
    return true
  }
  const ovrGo = () => {
    if (!f.why) return setErr('Choose a reason')
    if (f.code !== SUP_CODE) return setErr('Supervisor code is not correct')
    if (ovr.hard.length) return setErr(`Blocked: ${ovr.hard[0]}`)
    DOVR.unshift({ t: Date.now(), ids: [...DSP.sel], stn: k, rec: best?.r ?? '—', r: ovr.r, why: f.why, sup: f.sup, by: user?.name ?? 'Dispatcher' })
    send(ovr, 'Override', { why: f.why, sup: f.sup })
    setOvr(null)
  }

  const disp = R.filter((r) => ['Available', 'On run'].includes(crewSt(r, k)[0])).length
  const vans = stnVans(k).filter((v) => !vanUser(v.id, k))
  const vehRows = [...R.map((r) => [rVeh(r, k), r]).filter(([v]) => v), ...vans.map((v) => [v, ''])]
  const pins = {}
  un.forEach((o) => (pins[o.pin] ??= []).push(o))
  const ov = DOVR.filter((x) => x.stn === k).slice(0, 10)
  const cc = C.find((c) => c.r === chosen)
  const mine = orders.filter((o) => o.st === 'OFD' && o.rider === chosen && o.stn === k)
  const route = cc ? cc.seq : []

  return (
    <>
      <PageHead
        title="Dispatch workspace"
        sub="Unassigned deliveries on the left, crews and vehicles in the middle, recommendations and the route map on the right. Select shipments, review the match, then dispatch."
        actions={<StationSel stations={stations} k={k} onPick={(v) => Object.assign(DSP, { stn: v, sel: [], r: '' })} />}
      />
      <Kpis items={[
        { v: un.length, l: 'Unassigned' },
        { v: un.filter((o) => urg(o)[2] === 0).length, l: 'Critical', tone: un.some((o) => urg(o)[2] === 0) ? 'r' : undefined },
        { v: Q.filter((o) => o.dapp).length, l: 'Awaiting approval', to: '/lastmile-dispatch/dispatch-approval' },
        { v: `${disp} of ${R.length}`, l: 'Crew dispatchable' },
        { v: os.length, l: 'Selected', tone: os.length ? 'k' : undefined },
      ]} />
      <div className="mb-4 grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)] [&>section]:mb-0">
        <Card title="Assignment queue" scroll action={os.length > 0 && <Button small onClick={() => set({ sel: [] })}>Clear {os.length}</Button>}>
          {Q.length ? (
            <Table cols={['', 'Shipment', 'Urgency', 'Cargo', 'SLA']}>
              {Q.map((o) => {
                const [u, tone] = urg(o)
                const sk = needSk(o).map((x) => SKN[x])
                return (
                  <tr key={o.id} className={DSP.sel.includes(o.id) ? '[&>td]:bg-brand/10' : ''}>
                    <Td>{!o.dapp && !readOnly && <input type="checkbox" className="size-4" checked={DSP.sel.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />}</Td>
                    <Td><AwbLink o={o} /><br /><small className="text-muted">{o.pin}{o.slot ? ` · ${o.slot}` : ''} · waiting {ago(o.ev.at(-1).t)}</small></Td>
                    <Td><Badge tone={tone}>{u}</Badge>{o.dapp && <><br /><Badge tone="y">Awaiting approval</Badge></>}</Td>
                    <Td className="text-[13.5px]">{o.wt} kg{o.cod ? ` · COD ${inr(o.cod)}` : ''}{o.val >= 50000 ? ' · high value' : ''}{sk.length ? ` · ${sk.join(', ')}` : ''}</Td>
                    <Td className="whitespace-nowrap text-[13px]">{fT(o.sla)}</Td>
                  </tr>
                )
              })}
            </Table>
          ) : <Empty>Nothing waiting at this station</Empty>}
        </Card>

        <Card title="Crew" scroll>
          <div className="flex flex-col gap-2">
            {R.map((r) => {
              const [st, tone] = crewSt(r, k)
              const sk = Object.entries(RSK(r)).filter(([, v]) => v).map(([x]) => SKN[x])
              return (
                <button key={r} onClick={() => set({ r })} className={`rounded-lg border p-2.5 text-left ${chosen === r ? 'border-ink bg-brand/10' : 'border-line bg-white hover:border-ink'}`}>
                  <div className="flex items-center justify-between gap-2"><b>{r}</b><Badge tone={tone}>{st}</Badge></div>
                  <small className="block text-muted">{shiftOfR(r, k)} · {crewLoc(r, k)}</small>
                  <small className="block">{plural(rLoad(r, k), 'active job')} · {sk.join(', ') || 'No extra skills'}</small>
                </button>
              )
            })}
          </div>
          <h3 className="mb-2 mt-4 font-display text-lg font-bold">Vehicles</h3>
          <div className="flex flex-col gap-2">
            {vehRows.map(([v, r]) => {
              const used = r ? vUsed(r, k) : 0
              return (
                <div key={v.id} className="rounded-lg border border-line p-2.5 text-[13.5px]">
                  <div className="flex items-center justify-between gap-2"><b className="font-mono">{v.id}</b><Badge tone={v.st === 'Active' ? 'g' : 'r'}>{v.st}</Badge></div>
                  <span className="text-muted">{v.t} · {r || 'station pool, free'} · {used} of {v.cap} kg</span>
                  <Bar p={(used / v.cap) * 100} />
                  {os.length > 0 && (v.st !== 'Active' ? <small className="text-muted">Not available</small> : used + add <= v.cap ? <small className="text-ok">Fits the selection</small> : <small className="text-accent">Over by {(used + add - v.cap).toFixed(1)} kg</small>)}
                </div>
              )
            })}
          </div>
        </Card>

        <Card title="Recommendation" sticky>
          {os.length ? (
            <>
              <p className="mb-2 text-[13.5px] text-muted">{plural(os.length, 'shipment')} · {add} kg · scored with <Link to="/routing-engine/routing-rule-studio" className="font-semibold text-info">{profName(prof)}</Link> rules v{rAct(prof).v}</p>
              {need.length > 0 && <div className="mb-2 rounded-lg border border-brand bg-brand/10 p-2.5 text-[13.5px]"><Badge tone="y">Needs dispatch approval</Badge>{need.map((x) => <div key={x}>{x}</div>)}</div>}
              {!best && <p className="mb-2 text-[13.5px] text-accent">No rider meets every rule. A supervisor can override soft rules; hard constraints cannot be overridden.</p>}
              <div className="flex flex-col gap-2">
                {C.map((c) => {
                  const own = FLEET.find((x) => x.who === c.r)
                  return (
                    <div key={c.r} className={`rounded-lg border p-2.5 text-[13.5px] ${c === best ? 'border-ok bg-[#e1f4ea]' : 'border-line'}`}>
                      <div className="flex items-center justify-between gap-2"><b className="text-[15px]">{c.r} {c === best && <Badge tone="g">Recommended</Badge>}</b><b className="font-display text-2xl">{c.hard.length ? '—' : c.score}</b></div>
                      <div>{c.v || 'No vehicle'}{c.fv && own?.id !== c.v ? ` · station ${c.fv.t}` : ''}</div>
                      <div className="text-muted">ETA {fT(c.eta)} · +{c.km.toFixed(1)} km · est. cost {inr(c.cost)}{c.late ? ` · ${c.late} late` : ''}</div>
                      {c.hard.length > 0 && <div className="text-accent">Blocked: {c.hard.join('; ')}</div>}
                      {!c.hard.length && c.soft.length > 0 && <div className="text-[#b06000]">Rule exceeded: {c.soft.join('; ')}</div>}
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {!readOnly && c === best && <Button small variant="primary" onClick={() => send(c, 'Recommended')}>{need.length ? 'Send for approval' : 'Dispatch'}</Button>}
                        {!readOnly && c !== best && !c.hard.length && <Button small onClick={() => { setOvr(c); setF({ why: '', sup: supervisors(k)[0]?.n ?? 'Station supervisor', code: '' }); setErr('') }}>Override and assign</Button>}
                        {!c.hard.length && <LinkBtn className="text-[13px]" onClick={() => set({ r: c.r })}>Show route</LinkBtn>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          ) : <p className="text-[14px] text-muted">Select shipments in the queue, or pick a batch below, to see the best crew match.</p>}
          <h3 className="mb-2 mt-4 font-display text-lg font-bold">Route map</h3>
          <svg viewBox="0 0 300 300" className="w-full rounded-lg border border-line bg-white" role="img" aria-label="Route map">
            {[40, 80, 120].map((r) => <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#e5e2d8" strokeDasharray="4 4" />)}
            {route.length > 0 && <polyline points={[[0, 0], ...route.map(oxy), [0, 0]].map((xy) => P(xy).join(',')).join(' ')} fill="none" stroke="#2f5bea" strokeWidth="2" strokeDasharray="6 4" />}
            {un.filter((o) => !DSP.sel.includes(o.id)).map((o) => { const [x, y] = P(oxy(o)); return <circle key={o.id} cx={x} cy={y} r="4" fill="#b8b5aa" /> })}
            {mine.map((o) => { const [x, y] = P(oxy(o)); return <circle key={o.id} cx={x} cy={y} r="5" fill="#2f5bea" /> })}
            {os.map((o) => { const [x, y] = P(oxy(o)); return <circle key={o.id} cx={x} cy={y} r="6" fill="#FFCC00" stroke="#111" /> })}
            <rect x="143" y="143" width="14" height="14" fill="#111" />
          </svg>
          <div className="mt-2 flex flex-wrap gap-3 text-[12.5px]">
            <span><i className="mr-1 inline-block size-3 rounded-full border border-ink bg-brand" />Selected</span>
            <span><i className="mr-1 inline-block size-3 rounded-full bg-[#2f5bea]" />{chosen ? `${chosen}’s stops` : 'Rider stops'}</span>
            <span><i className="mr-1 inline-block size-3 rounded-full bg-[#b8b5aa]" />Waiting</span>
            <span><i className="mr-1 inline-block size-3 bg-ink" />Station</span>
          </div>
        </Card>
      </div>

      <Card title="Batch planner">
        {Object.keys(pins).length ? (
          <Table cols={['PIN code', 'Shipments#', 'Weight#', 'COD#', 'Urgency', 'Compatible crew', '']}>
            {Object.entries(pins).sort((a, b) => b[1].length - a[1].length).map(([pin, L]) => {
              const cr = cands(L, k, weights(profFor(L))).filter((c) => !c.hard.length)
              const n0 = L.filter((o) => urg(o)[2] === 0).length
              const n1 = L.filter((o) => urg(o)[2] === 1).length
              return (
                <tr key={pin}>
                  <Td className="font-mono">{pin}</Td><Td num>{L.length}</Td><Td num>{L.reduce((a, o) => a + o.wt, 0).toFixed(1)} kg</Td><Td num>{inr(L.reduce((a, o) => a + (o.cod || 0), 0))}</Td>
                  <Td>{[n0 && `${n0} critical`, n1 && `${n1} high`].filter(Boolean).join(', ') || 'Normal'}</Td>
                  <Td>{cr.length ? cr.map((c) => `${c.r}${FLEET.find((x) => x.who === c.r)?.id !== c.v ? ' (van)' : ''}`).join(', ') : <span className="text-accent">None — split the batch</span>}</Td>
                  <Td>{!readOnly && <Button small onClick={() => set({ sel: L.map((o) => o.id), r: '' })}>Select batch</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>Nothing waiting at this station</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Shipments grouped by PIN code. Compatible crew can take the whole batch without breaking a hard constraint.</p>
      </Card>

      <Card title="Manual overrides">
        {ov.length ? (
          <Table cols={['Time', 'Shipments', 'Recommended', 'Assigned to', 'Reason', 'Authorised by']}>
            {ov.map((x) => (
              <tr key={x.t}>
                <Td className="whitespace-nowrap">{fT(x.t)}</Td><Td className="font-mono text-[13px]">{x.ids.map((id) => fo(id)?.awb).join(', ')}</Td><Td>{x.rec}</Td><Td>{x.r}</Td><Td>{x.why}</Td>
                <Td>{x.sup}<br /><small className="text-muted">recorded by {x.by}</small></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No overrides at this station</Empty>}
        <p className="mt-2 text-[13.5px] text-muted">Every override is kept in the audit log with the reason and the supervisor who authorised it.</p>
      </Card>

      {ovr && (
        <Modal title={`Override: assign to ${ovr.r}`} onClose={() => setOvr(null)} footer={<><Button onClick={() => setOvr(null)}>Cancel</Button><Button variant="primary" onClick={ovrGo}>Authorise and assign</Button></>}>
          <p className="mb-3 text-[14px] text-muted">{plural(os.length, 'shipment')} · match score {ovr.score}{ovr.soft.length ? ` · ${ovr.soft.join('; ')}` : ''}</p>
          <Field label="Reason"><select className={inputCls} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })}><option value="">Select</option>{OVRR.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Authorising supervisor"><select className={inputCls} value={f.sup} onChange={(e) => setF({ ...f, sup: e.target.value })}>{(supervisors(k).length ? supervisors(k).map((c) => c.n) : ['Station supervisor']).map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Supervisor code"><input className={inputCls} inputMode="numeric" maxLength={4} placeholder="4 digits" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <p className="text-[13px] text-muted">Demo code: 4321. Hard constraints such as vehicle capacity and skills cannot be overridden.</p>
          {err && <p className="mt-2 text-[14px] font-semibold text-accent">{err}</p>}
        </Modal>
      )}
    </>
  )
}
