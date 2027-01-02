import { useState } from 'react'
import { USE_API } from '@/config/env.js'
import { Link } from 'react-router-dom'
import { RIDERS } from '@/data/network.js'
import { fo } from '@/data/hub.js'
import { bump } from '@/data/store.js'
import { audit } from '@/data/security.js'
import { useAuth } from '@/context/AuthContext.jsx'
import { nnSeq, oxy } from '@/pages/OrderToDelivery/Planning/services/planning.js'
import { AwbLink } from '@/components/shipment/ShipmentDrawer.jsx'
import { Badge, Button, Card, Empty, Field, Kpis, Modal, PageHead, Table, Td, inputCls, useToast } from '@/components/ui'
import { fT, inr, plural } from '@/utils/format.js'
import { DOVR, DSP, OVRR, RSK, profName, rAct, SKN, SUP_CODE, apprWhy, cands, crewLoc, crewSt, dapNew, dispatchTo, dwQ, needSk, profFor, rLoad, rVeh, shiftOfR, stnVans, supervisors, urg, vUsed, vanUser, weights } from './services/dispatch.js'
import { SlaL, StationSel, UBar, ago, useDsp } from './components/parts.jsx'
import { LiveDispatchWorkspace } from './components/LiveWorkspace.jsx'

const S = 18 // px per km on the map
const P = (xy) => [150 + xy[0] * S, 150 + xy[1] * S]

export default function DispatchWorkspace(props) {
  return USE_API ? <LiveDispatchWorkspace {...props} /> : <SampleDispatchWorkspace {...props} />
}

function SampleDispatchWorkspace({ readOnly }) {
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
  const best = C.find((c) => !c.hard.length && !c.soft.length) || null
  const need = apprWhy(os)
  const R = RIDERS[k]
  const chosen = DSP.r && R.includes(DSP.r) ? DSP.r : best?.r
  const set = (p) => { Object.assign(DSP, p); bump() }
  const toggle = (id, on) => set({ sel: on ? [...DSP.sel, id] : DSP.sel.filter((x) => x !== id), r: '' })

  const send = (c, mode, extra = {}) => {
    if (c.hard.length) return toast(`Blocked: ${c.hard[0]}`, true) || false
    if (need.length) {
      const id = dapNew(os, c.r, mode === 'Override' ? 'Dispatch workspace (override)' : 'Dispatch workspace', user?.name ?? 'Dispatcher', { v: c.v })
      toast(`${id} sent for approval`)
      set({ sel: [] })
      return true
    }
    const drs = dispatchTo(os, c.r, mode, user?.name ?? 'Dispatcher', mode === 'Override' ? { ...extra, v: c.v } : { score: c.score, v: c.v })
    toast(mode === 'Override' ? `Override recorded · dispatched to ${c.r} on ${drs}` : `${plural(os.length, 'shipment')} dispatched to ${c.r} on ${drs}`)
    set({ sel: [], r: '' })
    return true
  }
  const ovrGo = () => {
    if (!f.why) return setErr('Choose a reason')
    if (f.code !== SUP_CODE) return setErr('Supervisor code is not correct')
    if (ovr.hard.length) return setErr(`Blocked: ${ovr.hard[0]}`)
    DOVR.unshift({ t: Date.now(), ids: [...DSP.sel], stn: k, rec: best?.r ?? '', r: ovr.r, why: f.why, sup: f.sup, by: user?.name ?? 'Dispatcher' })
    audit(user?.name ?? 'Dispatcher', `Dispatch override to ${ovr.r}: ${f.why} (authorised by ${f.sup})`, os.map((o) => o.awb).join(' '), 'Dispatch workspace')
    send(ovr, 'Override', { why: f.why, sup: f.sup })
    setOvr(null)
  }

  const disp = R.filter((r) => ['Available', 'On run'].includes(crewSt(r, k)[0])).length
  const vans = stnVans(k).filter((v) => !vanUser(v.id, k))
  const vehRows = [...R.map((r) => [rVeh(r, k), r]).filter(([v]) => v), ...vans.map((v) => [v, ''])]
  const pins = {}
  un.forEach((o) => (pins[o.pin] ??= []).push(o))
  const ov = DOVR.filter((x) => x.stn === k).slice(0, 10)
  const mine = chosen ? orders.filter((o) => o.st === 'OFD' && o.rider === chosen && o.stn === k) : []
  const route = chosen ? nnSeq([...mine, ...os]) : []

  return (
    <>
      <PageHead
        title="Dispatch workspace"
        sub="Unassigned deliveries on the left, crews and vehicles in the middle, recommendations and the route map on the right. Select shipments, review the match, then dispatch."
        actions={<StationSel bare stations={stations} k={k} onPick={(v) => Object.assign(DSP, { stn: v, sel: [], r: '' })} />}
      />
      <Kpis items={[
        { v: un.length, l: 'Unassigned' },
        { v: un.filter((o) => urg(o)[2] === 0).length, l: 'Critical', tone: un.some((o) => urg(o)[2] === 0) ? 'r' : undefined },
        { v: Q.filter((o) => o.dapp).length, l: 'Awaiting approval', tone: 'y', to: '/lastmile-dispatch/dispatch-approval' },
        { v: `${disp} of ${R.length}`, l: 'Crew dispatchable' },
        { v: os.length, l: 'Selected', tone: 'b' },
      ]} />
      <div className="mb-4 grid items-stretch gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)] [&>section]:mb-0">
        <Card title="Assignment queue" scroll action={os.length > 0 && <Button small onClick={() => set({ sel: [] })}>Clear {os.length}</Button>}>
          {Q.length ? (
            <Table cols={['', 'Shipment', 'Urgency', 'Cargo', 'SLA']}>
              {Q.map((o) => {
                const [u, tone] = urg(o)
                const sk = needSk(o).map((x) => SKN[x])
                return (
                  <tr key={o.id} className={DSP.sel.includes(o.id) ? '[&>td]:bg-[#fff2bd]' : ''}>
                    <Td>{!o.dapp && !readOnly && <input type="checkbox" className="size-4" aria-label={`Select ${o.awb}`} checked={DSP.sel.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />}</Td>
                    <Td><AwbLink o={o} /><br /><small className="text-muted">{o.pin}{o.slot ? ` · ${o.slot}` : ''} · waiting {ago(o.ev.at(-1).t)}</small></Td>
                    <Td><Badge tone={tone}>{u}</Badge>{o.dapp && <><br /><small>Awaiting approval</small></>}</Td>
                    <Td className="text-[13.5px]">{o.wt} kg{o.cod ? ` · COD ${inr(o.cod)}` : ''}{o.val >= 50000 ? ' · high value' : ''}{sk.length ? ` · ${sk.join(', ')}` : ''}</Td>
                    <Td className="whitespace-nowrap"><SlaL o={o} /></Td>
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
              const u = Math.round((used / v.cap) * 100)
              return (
                <div key={v.id} className="rounded-lg border border-line p-2.5 text-[13.5px]">
                  <div className="flex items-center justify-between gap-2"><b className="font-mono">{v.id}</b><Badge tone={v.st === 'Active' ? 'g' : 'r'}>{v.st}</Badge></div>
                  <span className="text-muted">{v.t} · {r || 'station pool, free'} · {used.toFixed(1)} of {v.cap} kg</span>
                  <UBar u={u} />
                  {os.length > 0 && (v.st !== 'Active' ? <small className="text-muted">Not available</small> : used + add <= v.cap ? <small className="text-ok">Fits the selection</small> : <small className="text-accent">Over by {(used + add - v.cap).toFixed(1)} kg</small>)}
                </div>
              )
            })}
          </div>
        </Card>

        <Card title="Recommendation" sticky>
          {os.length ? (
            <>
              <p className="mb-2 text-[13.5px] text-muted">{plural(os.length, 'shipment')} · {add.toFixed(1)} kg · scored with <Link to="/routing-engine/routing-rule-studio" className="font-semibold text-info">{profName(prof)}</Link> rules v{rAct(prof).v}</p>
              {need.length > 0 && <p className="mb-2 text-[13.5px] text-muted"><Badge tone="y">Needs dispatch approval</Badge> {need.join(' · ')}</p>}
              <div className="flex flex-col gap-2">
                {C.map((c) => (
                  <div key={c.r} className={`rounded-lg border p-2.5 text-[13.5px] ${c === best ? 'border-ok bg-[#e1f4ea]' : c.hard.length ? 'border-line opacity-70' : 'border-line'}`}>
                    <div className="flex items-center justify-between gap-2"><span><b className="text-[15px]">{c.r}</b>{c === best && <> <Badge tone="g">Recommended</Badge></>}</span><b className="font-display text-2xl">{c.hard.length ? '—' : c.score}</b></div>
                    <small className="block"><span className="font-mono">{c.v}</span>{c.fv && !c.fv.who ? ` · station ${c.fv.t.toLowerCase()}` : ''}</small>
                    <small className="block text-muted">{`ETA ${fT(c.eta).split(', ').pop()} · +${c.km.toFixed(1)} km · est. cost ${inr(c.cost)}`}{c.late ? <> · <span className="text-accent">{c.late} late</span></> : ''}</small>
                    {c.hard.length > 0 ? <small className="block text-accent">Blocked: {c.hard.join('; ')}</small> : c.soft.length > 0 && <small className="block text-[#b06000]">Rule exceeded: {c.soft.join('; ')}</small>}
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {!readOnly && !c.hard.length && (c === best
                        ? <Button small variant="primary" onClick={() => send(c, 'Recommended')}>{need.length ? 'Send for approval' : 'Dispatch'}</Button>
                        : <Button small onClick={() => { setOvr(c); setF({ why: '', sup: supervisors(k)[0]?.n ?? 'Station supervisor', code: '' }); setErr('') }}>Override and assign</Button>)}
                      <Button small onClick={() => set({ r: c.r })}>Show route</Button>
                    </div>
                  </div>
                ))}
              </div>
              {!best && <p className="mt-2 text-[13.5px] text-accent">No rider meets every rule. A supervisor can override soft rules; hard constraints cannot be overridden.</p>}
            </>
          ) : <p className="text-[14px] text-muted">Select shipments in the queue, or pick a batch below, to see the best crew match.</p>}
          <h3 className="mb-2 mt-4 font-display text-lg font-bold">Route map</h3>
          <svg viewBox="0 0 300 300" className="w-full rounded-lg border border-line bg-panel" role="img" aria-label="Dispatch map">
            {[40, 80, 120].map((r) => <circle key={r} cx="150" cy="150" r={r} fill="none" stroke="#e5e2d8" strokeDasharray="2 4" />)}
            {route.length > 0 && <polyline points={[[0, 0], ...route.map(oxy), [0, 0]].map((xy) => P(xy).join(',')).join(' ')} fill="none" stroke="#1f4fd1" strokeWidth="2.5" strokeDasharray="6 4" />}
            {Q.filter((o) => !DSP.sel.includes(o.id)).map((o) => { const [x, y] = P(oxy(o)); return <circle key={o.id} cx={x} cy={y} r="5" fill="#9aa3b2"><title>{`${o.awb} waiting`}</title></circle> })}
            {mine.map((o) => { const [x, y] = P(oxy(o)); return <circle key={o.id} cx={x} cy={y} r="7" fill="#1f4fd1"><title>{`${o.awb} on ${chosen}'s run`}</title></circle> })}
            {os.map((o) => { const [x, y] = P(oxy(o)); return <circle key={o.id} cx={x} cy={y} r="9" fill="#FFCC00" stroke="#111" strokeWidth="2"><title>{`${o.awb} selected`}</title></circle> })}
            <rect x="141" y="141" width="18" height="18" rx="4" fill="#111" stroke="#FFCC00" strokeWidth="2.5" />
          </svg>
          <p className="mt-2 text-[12.5px] text-muted">
            <i className="mr-1 inline-block size-3 rounded-full bg-brand align-middle" />Selected{' '}
            <i className="mr-1 inline-block size-3 rounded-full bg-[#1f4fd1] align-middle" />{chosen ? `${chosen}’s stops` : 'Rider stops'}{' '}
            <i className="mr-1 inline-block size-3 rounded-full bg-[#9aa3b2] align-middle" />Waiting{' '}
            <i className="mr-1 inline-block size-3 bg-ink align-middle" />Station
          </p>
        </Card>
      </div>

      <Card title="Batch planner">
        <p className="mb-2 text-[13.5px] text-muted">Shipments grouped by PIN code. Compatible crew can take the whole batch without breaking a hard constraint.</p>
        {Object.keys(pins).length ? (
          <Table cols={['PIN code', 'Shipments#', 'Weight#', 'COD#', 'Urgency', 'Compatible crew', '']}>
            {Object.entries(pins).sort((a, b) => b[1].length - a[1].length).map(([pin, L]) => {
              const cr = cands(L, k, weights(profFor(L))).filter((c) => !c.hard.length)
              return (
                <tr key={pin}>
                  <Td className="font-mono">{pin}</Td><Td num>{L.length}</Td><Td num>{L.reduce((a, o) => a + o.wt, 0).toFixed(1)} kg</Td><Td num>{inr(L.reduce((a, o) => a + (o.cod || 0), 0))}</Td>
                  <Td>{['Critical', 'High', 'Normal'].map((u) => { const n = L.filter((o) => urg(o)[0] === u).length; return n ? `${n} ${u.toLowerCase()}` : '' }).filter(Boolean).join(', ')}</Td>
                  <Td>{cr.length ? cr.map((c) => `${c.r}${c.fv && !c.fv.who ? ' (van)' : ''}`).join(', ') : <span className="text-accent">None — split the batch</span>}</Td>
                  <Td>{!readOnly && <Button small onClick={() => set({ sel: L.map((o) => o.id), r: '' })}>Select batch</Button>}</Td>
                </tr>
              )
            })}
          </Table>
        ) : <Empty>No unassigned shipments</Empty>}
      </Card>

      <Card title="Manual overrides">
        <p className="mb-2 text-[13.5px] text-muted">Every override is kept in the audit log with the reason and the supervisor who authorised it.</p>
        {ov.length ? (
          <Table cols={['Time', 'Shipments', 'Recommended', 'Assigned to', 'Reason', 'Authorised by']}>
            {ov.map((x) => (
              <tr key={x.t}>
                <Td className="whitespace-nowrap">{fT(x.t)}</Td><Td num>{x.ids.length}</Td><Td>{x.rec || 'None'}</Td><Td><b>{x.r}</b></Td><Td>{x.why}</Td>
                <Td>{x.sup}<br /><small className="text-muted">{x.by}</small></Td>
              </tr>
            ))}
          </Table>
        ) : <Empty>No overrides at this station</Empty>}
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
